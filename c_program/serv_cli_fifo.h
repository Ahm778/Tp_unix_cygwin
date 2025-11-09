#ifndef SERV_CLI_FIFO_H
#define SERV_CLI_FIFO_H

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <errno.h>
#include <time.h>
#include <unistd.h>
#include <sys/types.h>
#include <sys/stat.h>
#include <fcntl.h>
#include <signal.h>

#define NMAX 100
#define FIFO1 "fifo1"
#define FIFO2 "fifo2"
#define MAX_QUESTIONS 100

typedef struct {
    pid_t pid_client;
    pid_t pid_serveur;
    int valeur;
    int numero_demande;
    int nb_total_demandes;
} Requete;

typedef struct {
    pid_t pid_client;
    pid_t pid_serveur;
    int nombres[NMAX];
    int numero_demande;
    int nb_total_demandes;
} Resultat;

static inline void cacher_signaux(void) {
    signal(SIGINT, SIG_IGN);
    signal(SIGQUIT, SIG_IGN);
}

static inline void restaurer_signaux(void) {
    signal(SIGINT, SIG_DFL);
    signal(SIGQUIT, SIG_DFL);
}

#endif