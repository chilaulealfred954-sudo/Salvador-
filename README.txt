================================================================
                    LUNES HOST - README.txt
         Hospedagem fiável de jogos e bots em português.
================================================================

PERSISTÊNCIA REAL (NUNCA APAGA)
- Utilizadores guardados em: utilizadores.json
- Servidores guardados em:   servidores.json
- Cada servidor tem pasta própria: servidores/NOME_DO_SERVIDOR/
  Dentro dessa pasta ficam:
    - index.js (ou main.py / server.properties)
    - package.json
    - README.txt
    - auth/session.json (sessão do bot — nunca apagada)
- Reiniciar, parar, sair da conta ou fechar o site NÃO apaga nada.
- Só apaga se carregares em "Apagar Servidor" nas Definições e
  confirmares.

----------------------------------------------------------------
COMO CORRER O SITE / SERVIDOR
----------------------------------------------------------------
1. npm install
2. npm run build
3. npm start   (corre: node index.js)

Porta automática:
   process.env.SERVER_PORT || process.env.PORT || 1003
Escuta em: 0.0.0.0

Keep-alive:
   GET /ping  (ping automático a cada 30s para nunca dormir)
Consola em tempo real:
   WebSocket /ws/console

----------------------------------------------------------------
ARRANQUE RÁPIDO DOS BOTS
----------------------------------------------------------------
Comando de arranque:
   npm install && node index.js

Quando as dependências já estão instaladas, o Lunes Host salta
o "npm install" e liga direto "node index.js".
Se um processo cair (podes testar com o comando "crash" na
consola), reinicia sozinho em 3 segundos com a mesma sessão auth/.

----------------------------------------------------------------
ABAS DO PAINEL (EM PORTUGUÊS)
----------------------------------------------------------------
1. Consola
2. Ficheiros
3. Bases de Dados
4. Horários
5. Utilizadores
6. Cópias
7. Rede
8. Arranque
9. Definições
10. Atividade
================================================================
