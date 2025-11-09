# Makefile - Communication Client/Serveur par Tubes Nommés

CC = gcc
CFLAGS = -Wall -Wextra -std=c99 -g
LDFLAGS = 

# Fichiers sources
SERVER_SRC = serveur.c
CLIENT_SRC = client.c
COMMON_HEADERS = serv_cli_fifo.h Handlers_Serv.h Handlers_Cli.h

# Exécutables
SERVER_EXE = serveur
CLIENT_EXE = client

# Cible par défaut
all: $(SERVER_EXE) $(CLIENT_EXE)

# Compilation du serveur
$(SERVER_EXE): $(SERVER_SRC) $(COMMON_HEADERS)
	$(CC) $(CFLAGS) -o $(SERVER_EXE) $(SERVER_SRC) $(LDFLAGS)
	@echo "Serveur compilé: ./$(SERVER_EXE)"

# Compilation du client
$(CLIENT_EXE): $(CLIENT_SRC) $(COMMON_HEADERS)
	$(CC) $(CFLAGS) -o $(CLIENT_EXE) $(CLIENT_SRC) $(LDFLAGS)
	@echo "Client compilé: ./$(CLIENT_EXE)"

# Démarrer le serveur
run-server: $(SERVER_EXE)
	./$(SERVER_EXE)

# Démarrer le client
run-client: $(CLIENT_EXE)
	./$(CLIENT_EXE)

# Nettoyage
clean:
	rm -f $(SERVER_EXE) $(CLIENT_EXE) fifo1 fifo2 *.o
	@echo "Nettoyage terminé"

# Aide
help:
	@echo "Commandes disponibles:"
	@echo "  make              - Compiler serveur et client"
	@echo "  make run-server   - Démarrer le serveur"
	@echo "  make run-client   - Démarrer le client"
	@echo "  make clean        - Supprimer exécutables et fichiers temporaires"
	@echo "  make help         - Afficher cette aide"

.PHONY: all run-server run-client clean help