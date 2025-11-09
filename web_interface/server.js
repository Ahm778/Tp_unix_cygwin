const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

class FIFOWebServer {
    constructor() {
        this.app = express();
        this.server = http.createServer(this.app);
        this.wss = new WebSocket.Server({ server: this.server });
        this.clients = new Set();
        this.cServerProcess = null;
        this.cClientProcesses = new Map();
        this.clientCounter = 0;
        
        this.setupExpress();
        this.setupWebSocket();
        this.setupRoutes();
    }

    setupExpress() {
        this.app.use(express.static(__dirname));
        this.app.use(express.json());
    }

    setupWebSocket() {
        this.wss.on('connection', (ws) => {
            console.log('🔗 Nouveau client WebSocket connecté');
            this.clients.add(ws);
            
            // Envoyer immédiatement l'état actuel
            this.sendServerStatus(ws);
            this.sendClientsStatus(ws);
            
            ws.on('message', (message) => {
                try {
                    const data = JSON.parse(message);
                    if (data.type === 'get_status') {
                        this.sendServerStatus(ws);
                        this.sendClientsStatus(ws);
                    }
                } catch (error) {
                    console.error('Erreur parsing message client:', error);
                }
            });
            
            ws.on('close', () => {
                console.log('🔌 Client WebSocket déconnecté');
                this.clients.delete(ws);
            });
            
            ws.on('error', (error) => {
                console.error('❌ Erreur WebSocket:', error);
            });
        });
    }

    setupRoutes() {
        this.app.get('/', (req, res) => {
            res.sendFile(path.join(__dirname, 'index.html'));
        });

        this.app.post('/api/start-server', (req, res) => {
            this.startCServer()
                .then(() => res.json({ success: true }))
                .catch(error => res.json({ success: false, error: error.message }));
        });

        this.app.post('/api/stop-server', (req, res) => {
            this.stopCServer()
                .then(() => res.json({ success: true }))
                .catch(error => res.json({ success: false, error: error.message }));
        });

        this.app.post('/api/send-request', (req, res) => {
            const requestCount = req.body.count;
            this.startCClient(requestCount)
                .then(clientId => res.json({ success: true, clientId }))
                .catch(error => res.json({ success: false, error: error.message }));
        });

        this.app.post('/api/stop-client/:clientId', (req, res) => {
            const clientId = req.params.clientId;
            this.stopCClient(clientId)
                .then(() => res.json({ success: true }))
                .catch(error => res.json({ success: false, error: error.message }));
        });

        this.app.post('/api/stop-all-clients', (req, res) => {
            this.stopAllCClients()
                .then(() => res.json({ success: true }))
                .catch(error => res.json({ success: false, error: error.message }));
        });

        this.app.get('/api/status', (req, res) => {
            res.json({
                server: this.isServerOnline(),
                activeClients: this.cClientProcesses.size
            });
        });
    }

    sendServerStatus(ws) {
        const status = this.isServerOnline() ? 'online' : 'offline';
        this.sendToClient(ws, { type: 'server_status', status });
    }

    sendClientsStatus(ws) {
        this.sendToClient(ws, {
            type: 'clients_status',
            activeClients: this.cClientProcesses.size,
            clients: Array.from(this.cClientProcesses.entries()).map(([id, data]) => ({
                id,
                startTime: data.startTime.toLocaleTimeString(),
                requestCount: data.requestCount
            }))
        });
    }

    sendToClient(ws, message) {
        if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify(message));
        }
    }

    broadcast(message) {
        const messageStr = JSON.stringify(message);
        this.clients.forEach(client => {
            if (client.readyState === WebSocket.OPEN) {
                client.send(messageStr);
            }
        });
    }

    isServerOnline() {
        return this.cServerProcess && !this.cServerProcess.killed;
    }

    log(message, level = 'info') {
        const timestamp = new Date().toLocaleTimeString();
        console.log(`[${timestamp}] ${message}`);
        this.broadcast({ type: 'log', message: `[${timestamp}] ${message}`, level });
    }

    async startCServer() {
        return new Promise((resolve, reject) => {
            if (this.isServerOnline()) {
                reject(new Error('Le serveur est déjà en cours d\'exécution'));
                return;
            }

            const cProgramPath = path.join(__dirname, '../c_program');
            const serveurPath = path.join(cProgramPath, 'serveur.exe');
            
            if (!fs.existsSync(serveurPath)) {
                reject(new Error('serveur.exe introuvable'));
                return;
            }

            this.log('🚀 Lancement du serveur C...', 'info');
            
            this.cServerProcess = spawn(serveurPath, [], { 
                cwd: cProgramPath,
                stdio: ['pipe', 'pipe', 'pipe']
            });

            let serverReady = false;

            this.cServerProcess.stdout.on('data', (data) => {
                const output = data.toString().trim();
                console.log('[Serveur C]', output);
                this.log(`[Serveur] ${output}`, 'info');
                
                // Détection robuste de l'état
                if (output.includes('SERVEUR EN ÉCOUTE') || output.includes('EN ÉCOUTE')) {
                    serverReady = true;
                    this.broadcast({ type: 'server_status', status: 'online' });
                    this.log('✅ Serveur C prêt et en écoute', 'success');
                }
            });

            this.cServerProcess.stderr.on('data', (data) => {
                console.error('[Serveur C - Erreur]', data.toString().trim());
                this.log(`[Serveur-Erreur] ${data.toString().trim()}`, 'error');
            });

            this.cServerProcess.on('close', (code) => {
                console.log('[Serveur C] Fermeture avec code:', code);
                this.log(`Serveur C arrêté (code: ${code})`, 'warning');
                this.broadcast({ type: 'server_status', status: 'offline' });
                this.cServerProcess = null;
                this.stopAllCClients();
            });

            this.cServerProcess.on('error', (error) => {
                console.error('[Serveur C] Erreur:', error);
                this.log(`Erreur du serveur C: ${error.message}`, 'error');
                reject(error);
            });

            // Timeout avec détection de succès
            setTimeout(() => {
                if (serverReady) {
                    resolve();
                } else if (this.isServerOnline()) {
                    this.log('⚠️ Serveur démarré mais état incertain', 'warning');
                    this.broadcast({ type: 'server_status', status: 'online' });
                    resolve();
                } else {
                    reject(new Error('Le serveur C n\'a pas pu démarrer'));
                }
            }, 3000);
        });
    }

    async stopCServer() {
        return new Promise((resolve, reject) => {
            if (!this.isServerOnline()) {
                reject(new Error('Le serveur n\'est pas en cours d\'exécution'));
                return;
            }

            this.log('🛑 Arrêt du serveur C...', 'warning');
            this.cServerProcess.kill('SIGTERM');
            
            setTimeout(() => {
                if (this.isServerOnline()) {
                    this.cServerProcess.kill('SIGKILL');
                }
                this.log('✅ Serveur C arrêté', 'success');
                resolve();
            }, 2000);
        });
    }

    async startCClient(requestCount) {
        return new Promise((resolve, reject) => {
            if (!this.isServerOnline()) {
                reject(new Error('Le serveur C doit être démarré d\'abord'));
                return;
            }

            const cProgramPath = path.join(__dirname, '../c_program');
            const clientPath = path.join(cProgramPath, 'client.exe');
            
            if (!fs.existsSync(clientPath)) {
                reject(new Error('client.exe introuvable'));
                return;
            }

            const clientId = `client-${++this.clientCounter}`;
            
            this.log(`🎲 Démarrage du client ${clientId} avec ${requestCount} requête(s)...`, 'info');
            
            const clientProcess = spawn(clientPath, [], { 
                cwd: cProgramPath,
                stdio: ['pipe', 'pipe', 'pipe']
            });

            this.cClientProcesses.set(clientId, {
                process: clientProcess,
                startTime: new Date(),
                requestCount: requestCount
            });

            this.broadcastClientsStatus();

            let outputBuffer = '';
            
            clientProcess.stdout.on('data', (data) => {
                const output = data.toString();
                outputBuffer += output;
                this.parseClientOutput(output, clientId);
                this.log(`[Client ${clientId}] ${output.trim()}`, 'info');
            });

            clientProcess.stderr.on('data', (data) => {
                this.log(`[Client ${clientId}-Erreur] ${data.toString().trim()}`, 'error');
            });

            clientProcess.on('close', (code) => {
                this.log(`Client ${clientId} terminé (code: ${code})`, 'info');
                this.parseFinalOutput(outputBuffer, clientId);
                this.cClientProcesses.delete(clientId);
                this.broadcastClientsStatus();
                resolve(clientId);
            });

            clientProcess.on('error', (error) => {
                this.log(`Erreur du client ${clientId}: ${error.message}`, 'error');
                this.cClientProcesses.delete(clientId);
                this.broadcastClientsStatus();
                reject(error);
            });
        });
    }

    broadcastClientsStatus() {
        this.broadcast({
            type: 'clients_status',
            activeClients: this.cClientProcesses.size,
            clients: Array.from(this.cClientProcesses.entries()).map(([id, data]) => ({
                id,
                startTime: data.startTime.toLocaleTimeString(),
                requestCount: data.requestCount
            }))
        });
    }

    async stopCClient(clientId) {
        return new Promise((resolve) => {
            const clientData = this.cClientProcesses.get(clientId);
            if (!clientData) {
                resolve();
                return;
            }

            this.log(`🛑 Arrêt du client ${clientId}...`, 'warning');
            clientData.process.kill('SIGTERM');
            
            setTimeout(() => {
                if (this.cClientProcesses.has(clientId)) {
                    clientData.process.kill('SIGKILL');
                }
                this.cClientProcesses.delete(clientId);
                this.broadcastClientsStatus();
                resolve();
            }, 1000);
        });
    }

    async stopAllCClients() {
        const promises = Array.from(this.cClientProcesses.keys()).map(clientId => 
            this.stopCClient(clientId)
        );
        await Promise.all(promises);
    }

    parseClientOutput(output, clientId) {
        const lines = output.split('\n');
        
        lines.forEach(line => {
            line = line.trim();
            if (!line) return;
            
            if (line.includes('CLIENT PID:')) {
                const pidMatch = line.match(/CLIENT PID:\s*(\d+)/);
                if (pidMatch) {
                    this.broadcast({
                        type: 'client_start',
                        clientId: clientId,
                        pid: parseInt(pidMatch[1]),
                        message: `Client ${clientId} démarré`
                    });
                }
            }
            
            if (line.includes('Réponse') && line.includes(':')) {
                this.parseResponseLine(line, clientId);
            }
        });
    }

    parseResponseLine(line, clientId) {
        const responseMatch = line.match(/R[ée]ponse\s+(\d+)\/(\d+):\s*(.+)/);
        if (responseMatch) {
            const requestNumber = parseInt(responseMatch[1]);
            const totalRequests = parseInt(responseMatch[2]);
            const numbersStr = responseMatch[3].trim();
            
            const numbers = numbersStr.split(/\s+/).map(num => parseInt(num)).filter(num => !isNaN(num));
            
            this.broadcast({
                type: 'client_response',
                clientId: clientId,
                requestNumber,
                totalRequests,
                numbers,
                message: `Client ${clientId}: Réponse ${requestNumber}/${totalRequests}`
            });
        }
    }

    parseFinalOutput(output, clientId) {
        // Logique existante pour le résumé final
        this.broadcast({
            type: 'client_summary',
            clientId: clientId,
            message: `Client ${clientId} terminé`
        });
    }

    start(port = 3000) {
        this.server.listen(port, () => {
            console.log(`🚀 Serveur web démarré sur http://localhost:${port}`);
            console.log(`📁 Interface disponible: http://localhost:${port}/`);
            console.log(`🔗 WebSocket disponible sur le port ${port}`);
        });
    }
}

// Démarrage du serveur
const server = new FIFOWebServer();
server.start(process.env.PORT || 3001);

// Gestion propre de l'arrêt
process.on('SIGINT', () => {
    console.log('\n🛑 Arrêt du serveur web...');
    server.stopAllCClients();
    process.exit(0);
});