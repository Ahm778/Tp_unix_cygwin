#define _POSIX_C_SOURCE 200809L
#include "serv_cli_fifo.h"
#include "Handlers_Serv.h"
#include <sys/wait.h>

int main() {
    int fd_tube1, fd_tube2;
    Requete requete;
   
    printf("    SERVEUR \n PID: %d   \n", getpid());
 
    
    cacher_signaux();
    signal(SIGTERM, terminer_serveur);
    signal(SIGUSR1, handler_reveil);
    
    unlink(FIFO1);
    unlink(FIFO2);
    
    printf("🔧 Création des canaux de communication...\n");
    if (mkfifo(FIFO1, 0666) == -1) {
        perror("❌ Erreur création FIFO1");
        exit(1);
    }
    if (mkfifo(FIFO2, 0666) == -1) {
        perror("❌ Erreur création FIFO2");
        unlink(FIFO1);
        exit(1);
    }
    
    printf("🔓 Ouverture des canaux...\n");
    
    fd_tube1 = open(FIFO1, O_RDONLY);
    if (fd_tube1 == -1) {
        perror("❌ Erreur ouverture FIFO1");
        exit(1);
    }
    
    fd_tube2 = open(FIFO2, O_WRONLY);
    if (fd_tube2 == -1) {
        perror("❌ Erreur ouverture FIFO2");
        close(fd_tube1);
        exit(1);
    }
    
    printf("\n");
    printf("   🟢 SERVEUR EN ÉCOUTE (PID: %d)   \n", getpid());
    
    srand((unsigned int)time(NULL) ^ (unsigned int)getpid());
    
    while(1) {
        printf("⏳ Attente d'une demande client...\n");
        int octeus_lus = read(fd_tube1, &requete, sizeof(Requete));
        
        if(octeus_lus == sizeof(Requete)) {
            Resultat resultat;
            
            printf("\n📩 NOUVELLE Requete REÇUE\n");
            printf("   ├─ Client: %d\n", requete.pid_client);
            printf("   ├─ Requete: %d/%d\n", requete.numero_demande, requete.nb_total_demandes);
            printf("   └─ nb demande: %d nombres\n", requete.valeur);
            
            // Préparation du résultat
            resultat.pid_client = requete.pid_client;
            resultat.pid_serveur = getpid();
            resultat.numero_demande = requete.numero_demande;
            resultat.nb_total_demandes = requete.nb_total_demandes;
            
            // Génération des nombres aléatoires
            for(int i = 0; i < requete.valeur; i++) {
                resultat.nombres[i] = rand() % NMAX + 1;
            }
            
            // Simulation du traitement
            printf("   ⚙️  Traitement en cours...\n");
            sleep(1);
            
            // Envoi du résultat
            printf("   📤 Envoi de la réponse...\n");
            write(fd_tube2, &resultat, sizeof(Resultat));
            
            printf("   ✅ Réponse %d/%d envoyée\n", requete.numero_demande, requete.nb_total_demandes);
            
            // Réveil du client
            kill(requete.pid_client, SIGUSR1);
            printf("   🔔 Signal envoyé au client %d\n", requete.pid_client);
           
        } else if (octeus_lus == -1) {
            perror("❌ Erreur de lecture FIFO1");
            sleep(1);
        } else if (octeus_lus == 0) {
            printf("🔄 FIFO1 fermé, tentative de réouverture...\n");
            close(fd_tube1);
            close(fd_tube2);
            
            // Réouverture
            fd_tube1 = open(FIFO1, O_RDONLY);
            fd_tube2 = open(FIFO2, O_WRONLY);
            if (fd_tube1 == -1 || fd_tube2 == -1) {
                perror("❌ Erreur réouverture FIFOs");
                break;
            }
        }
    }
    
    close(fd_tube1);
    close(fd_tube2);
    unlink(FIFO1);
    unlink(FIFO2);
    return 0;
}