#define _POSIX_C_SOURCE 200809L
#include "serv_cli_fifo.h"
#include "Handlers_Cli.h"

int main() {
    int fd_tube1, fd_tube2;
    Requete requete;
    Resultat resultat;
    int nb_demandes;
    pid_t pid_serveur = 0;
    
    printf("      CLIENT PID: %d          \n", getpid());
 
    
    cacher_signaux();
    signal(SIGTERM, terminer_client);
    signal(SIGUSR1, handler_reveil);
    
    // Génération automatique du nombre de demandes
    srand((unsigned int)time(NULL) ^ (unsigned int)getpid());
    nb_demandes = (rand() % MAX_QUESTIONS) + 1;
    
    printf("🎲 Nombre de requete généré: %d\n\n", nb_demandes);
    
    printf("🔗 Connexion au serveur...\n");
    
    fd_tube1 = open(FIFO1, O_WRONLY);
    if (fd_tube1 == -1) {
        perror("❌ Erreur connexion FIFO1");
        printf("💡 Vérifiez que le serveur est démarré: ./serveur\n");
        return 1;
    }
    
    fd_tube2 = open(FIFO2, O_RDONLY | O_NONBLOCK);
    if (fd_tube2 == -1) {
        perror("❌ Erreur connexion FIFO2");
        close(fd_tube1);
        return 1;
    }
    
    printf("🟢 Connecté! Envoi de %d demandes...\n\n", nb_demandes);
    
    requete.pid_client = getpid();
    requete.nb_total_demandes = nb_demandes;
    
    int compteur_succes = 0;
    
    for(int i = 1; i <= nb_demandes; i++) {
        requete.numero_demande = i;
        requete.valeur = (rand() % 10) + 1;
        
        printf("📤 requete %d/%d \n message demande: %d\n", i, nb_demandes, requete.valeur);
        
        write(fd_tube1, &requete, sizeof(Requete));
        
        reponse_recue = 0;
        int compteur_timeout = 0;
        
        while (!reponse_recue && compteur_timeout < 15) {
            sleep(1);
            compteur_timeout++;
            
            int octeus_lus = read(fd_tube2, &resultat, sizeof(Resultat));
            if (octeus_lus == sizeof(Resultat) && resultat.pid_client == getpid()) {
                reponse_recue = 1;
                pid_serveur = resultat.pid_serveur;
            }
        }
        
        if (reponse_recue) {
            printf(" ✅ Réponse %d/%d: ", i, nb_demandes);
            for(int j = 0; j < requete.valeur; j++) {
                printf("%d ", resultat.nombres[j]);
            }
            printf("\n");
            compteur_succes++;
            
            if (pid_serveur > 0) {
                kill(pid_serveur, SIGUSR1);
            }
            
        } else {
            printf("   ❌ Timeout sur la demande %d\n", i);
        }
        
        printf("\n");
    }
    
    printf("\n📊 RÉCAPITULATIF CLIENT %d\n", getpid());
    printf("   ├─ Demandes envoyées: %d\n", nb_demandes);
    printf("   ├─ Réponses reçues: %d\n", compteur_succes);
    printf("   └─ Taux de succès: %.1f%%\n", (compteur_succes * 100.0) / nb_demandes);
    
    close(fd_tube1);
    close(fd_tube2);
    restaurer_signaux();
    return 0;
}