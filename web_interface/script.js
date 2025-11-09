class FIFOInterface {
    constructor() {
        this.ws = null;
        this.isConnected = false;
        this.activeClients = new Map(); // Map pour suivre les clients actifs
        this.globalStats = {
            sentCount: 0,
            receivedCount: 0
        };
        
        this.initializeEventListeners();
        this.connectWebSocket();
    }

    initializeEventListeners() {
        document.getElementById('startServer').addEventListener('click', () => this.startServer());
        document.getElementById('stopServer').addEventListener('click', () => this.stopServer());
        document.getElementById('sendRequest').addEventListener('click', () => this.sendRequest());
        document.getElementById('clearLog').addEventListener('click', () => this.clearLog());
        document.getElementById('toggleLog').addEventListener('click', () => this.toggleLog());
        document.getElementById('stopAllClients').addEventListener('click', () => this.stopAllClients());
    }

    connectWebSocket() {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}`;
        
        this.ws = new WebSocket(wsUrl);
        
        this.ws.onopen = () => {
            this.isConnected = true;
            this.log('🔗 Connecté au serveur WebSocket', 'success');
            this.updateUI();
        };
        
        this.ws.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                this.handleMessage(data);
            } catch (error) {
                console.error('Erreur parsing message:', error);
            }
        };
        
        this.ws.onclose = () => {
            this.isConnected = false;
            this.log('🔌 Déconnecté du serveur WebSocket', 'error');
            this.updateUI();
            
            setTimeout(() => this.connectWebSocket(), 3000);
        };
        
        this.ws.onerror = (error) => {
            this.log('❌ Erreur WebSocket', 'error');
        };
    }

    handleMessage(data) {
        switch(data.type) {
            case 'server_status':
                this.updateServerStatus(data.status);
                break;
            case 'clients_status':
                this.updateClientsStatus(data);
                break;
            case 'log':
                this.log(data.message, data.level);
                break;
            case 'client_start':
                this.handleClientStart(data);
                break;
            case 'client_response':
                this.handleClientResponse(data);
                break;
            case 'client_summary':
                this.handleClientSummary(data);
                break;
        }
    }

    updateServerStatus(status) {
        const statusElement = document.getElementById('server-status');
        const lastActivityElement = document.getElementById('last-activity');
        
        if (status === 'online') {
            statusElement.textContent = '🟢 En ligne';
            statusElement.className = 'status online';
            document.getElementById('sendRequest').disabled = false;
            document.getElementById('stopServer').disabled = false;
            document.getElementById('startServer').disabled = true;
        } else {
            statusElement.textContent = '🔴 Hors ligne';
            statusElement.className = 'status offline';
            document.getElementById('sendRequest').disabled = true;
            document.getElementById('stopServer').disabled = true;
            document.getElementById('startServer').disabled = false;
            
            // Si le serveur s'arrête, effacer les clients
            this.activeClients.clear();
            this.updateClientsPanel();
        }
        
        lastActivityElement.textContent = new Date().toLocaleTimeString();
    }

    updateClientsStatus(data) {
        this.updateClientsPanel();
        
        // Mettre à jour le compteur de clients actifs
        const activeClientsElement = document.getElementById('active-clients-count');
        if (activeClientsElement) {
            activeClientsElement.textContent = data.activeClients;
        }
    }

    updateClientsPanel() {
        const clientsPanel = document.getElementById('clients-panel');
        if (!clientsPanel) return;

        clientsPanel.innerHTML = '';

        if (this.activeClients.size === 0) {
            clientsPanel.innerHTML = '<p class="no-clients">Aucun client actif</p>';
            return;
        }

        this.activeClients.forEach((clientData, clientId) => {
            const clientElement = document.createElement('div');
            clientElement.className = 'client-item';
            clientElement.innerHTML = `
                <div class="client-header">
                    <strong>🖥️ Client ${clientId}</strong>
                    <button class="btn btn-small btn-danger stop-client-btn" data-client-id="${clientId}">
                        🛑 Arrêter
                    </button>
                </div>
                <div class="client-details">
                    <div>PID: ${clientData.pid || 'N/A'}</div>
                    <div>Requêtes: ${clientData.requestCount || 'N/A'}</div>
                    <div>Démarrage: ${clientData.startTime || 'N/A'}</div>
                    <div>Réponses reçues: ${clientData.receivedCount || 0}</div>
                </div>
            `;
            clientsPanel.appendChild(clientElement);
        });

        // Ajouter les écouteurs d'événements pour les boutons d'arrêt
        document.querySelectorAll('.stop-client-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const clientId = e.target.getAttribute('data-client-id');
                this.stopClient(clientId);
            });
        });
    }

    async startServer() {
        this.log('🚀 Démarrage du serveur C...', 'info');
        
        try {
            const response = await fetch('/api/start-server', { method: 'POST' });
            const result = await response.json();
            
            if (result.success) {
                this.log('✅ Commande de démarrage envoyée', 'success');
            } else {
                this.log('❌ Erreur: ' + result.error, 'error');
            }
        } catch (error) {
            this.log('❌ Erreur réseau: ' + error.message, 'error');
        }
    }

    async stopServer() {
        this.log('🛑 Arrêt du serveur C...', 'warning');
        
        try {
            const response = await fetch('/api/stop-server', { method: 'POST' });
            const result = await response.json();
            
            if (result.success) {
                this.log('✅ Commande d\'arrêt envoyée', 'success');
            } else {
                this.log('❌ Erreur: ' + result.error, 'error');
            }
        } catch (error) {
            this.log('❌ Erreur réseau: ' + error.message, 'error');
        }
    }

    async sendRequest() {
        const requestCount = document.getElementById('requestCount').value;
        
        if (!requestCount || requestCount < 1 || requestCount > 100) {
            this.log('❌ Nombre de requêtes invalide (1-100)', 'error');
            return;
        }
        
        this.log(`📤 Lancement d'un nouveau client avec ${requestCount} requête(s)...`, 'info');
        
        try {
            const response = await fetch('/api/send-request', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ count: parseInt(requestCount) })
            });
            
            const result = await response.json();
            
            if (result.success) {
                this.globalStats.sentCount += parseInt(requestCount);
                this.updateStats();
                this.log(`✅ Nouveau client lancé (ID: ${result.clientId})`, 'success');
            } else {
                this.log('❌ Erreur: ' + result.error, 'error');
            }
        } catch (error) {
            this.log('❌ Erreur réseau: ' + error.message, 'error');
        }
    }

    async stopClient(clientId) {
        try {
            const response = await fetch(`/api/stop-client/${clientId}`, { method: 'POST' });
            const result = await response.json();
            
            if (result.success) {
                this.log(`✅ Client ${clientId} arrêté`, 'success');
            } else {
                this.log(`❌ Erreur arrêt client ${clientId}: ` + result.error, 'error');
            }
        } catch (error) {
            this.log('❌ Erreur réseau: ' + error.message, 'error');
        }
    }

    async stopAllClients() {
        try {
            const response = await fetch('/api/stop-all-clients', { method: 'POST' });
            const result = await response.json();
            
            if (result.success) {
                this.log('✅ Tous les clients arrêtés', 'success');
            } else {
                this.log('❌ Erreur arrêt clients: ' + result.error, 'error');
            }
        } catch (error) {
            this.log('❌ Erreur réseau: ' + error.message, 'error');
        }
    }

    handleClientStart(data) {
        // Stocker les informations du client
        this.activeClients.set(data.clientId, {
            pid: data.pid,
            requestCount: data.requestCount,
            startTime: new Date().toLocaleTimeString(),
            receivedCount: 0
        });

        this.updateClientsPanel();
        this.log(data.message, 'info');
    }

    handleClientResponse(data) {
        // Mettre à jour les statistiques du client
        const clientData = this.activeClients.get(data.clientId);
        if (clientData) {
            clientData.receivedCount = (clientData.receivedCount || 0) + 1;
        }

        this.globalStats.receivedCount++;
        this.updateStats();
        
        // Afficher la réponse
        const responseElement = document.createElement('div');
        responseElement.className = 'response-item';
        responseElement.innerHTML = `
            <strong>📥 ${data.message}</strong><br>
            <small>Client: ${data.clientId}</small><br>
            <code>Nombres: ${data.numbers.join(', ')}</code>
        `;
        
        document.getElementById('responseDetails').prepend(responseElement);
        
        this.log(`${data.message}: [${data.numbers.join(', ')}]`, 'success');
    }

    handleClientSummary(data) {
        this.log(data.message, 'info');
        
        // Retirer le client de la liste des actifs
        this.activeClients.delete(data.clientId);
        this.updateClientsPanel();
    }

 updateStats() {
    document.getElementById('sent-count').textContent = this.globalStats.sentCount;
    document.getElementById('received-count').textContent = this.globalStats.receivedCount;
    
    // Correction du calcul du taux de succès
    const successRate = this.globalStats.sentCount > 0 ? 
        Math.min(100, Math.round((this.globalStats.receivedCount / this.globalStats.sentCount) * 100)) : 0;
    
    document.getElementById('success-rate').textContent = successRate + '%';
}

    log(message, level = 'info') {
        const logContent = document.getElementById('logContent');
        const logEntry = document.createElement('div');
        logEntry.className = `log-entry ${level}`;
        logEntry.textContent = `[${new Date().toLocaleTimeString()}] ${message}`;
        
        logContent.appendChild(logEntry);
        logContent.scrollTop = logContent.scrollHeight;
    }

    clearLog() {
        document.getElementById('logContent').innerHTML = '';
        document.getElementById('responseDetails').innerHTML = '';
        this.log('🗑️ Logs effacés', 'info');
    }

    toggleLog() {
        const logContent = document.getElementById('logContent');
        const toggleButton = document.getElementById('toggleLog');
        
        if (logContent.style.display === 'none') {
            logContent.style.display = 'block';
            toggleButton.textContent = '🔽 Réduire';
        } else {
            logContent.style.display = 'none';
            toggleButton.textContent = '🔼 Étendre';
        }
    }

    updateUI() {
        // Met à jour l'interface en fonction de l'état de connexion
    }
}

// Initialisation lorsque la page est chargée
document.addEventListener('DOMContentLoaded', () => {
    window.fifoInterface = new FIFOInterface();
});