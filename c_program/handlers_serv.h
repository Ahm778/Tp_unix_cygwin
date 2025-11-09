#ifndef HANDLERS_SERV_H
#define HANDLERS_SERV_H

#include "serv_cli_fifo.h"

void terminer_serveur(int sig) {
    (void)sig;
    printf("\n❌ Serveur %d: Arrêt forcé\n", getpid());
    unlink(FIFO1);
    unlink(FIFO2);
    exit(1);
}

void handler_reveil(int sig) {
    (void)sig;
    printf("Serveur: Signal SIGUSR1 reçu\n");
}

#endif