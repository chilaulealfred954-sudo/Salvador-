import fs from 'fs';
import path from 'path';

const serverDir = process.argv[2] || process.cwd();
const serverName = process.argv[3] || 'server';
const serverPort = Number(process.argv[4] || process.env.SERVER_PORT || process.env.PORT || 1003);
const authSessionPath = path.join(serverDir, 'auth', 'session.json');

const startedAt = Date.now();

function getSessionStatus() {
  try {
    if (!fs.existsSync(authSessionPath)) return { exists: false, connected: false };
    const data = JSON.parse(fs.readFileSync(authSessionPath, 'utf8'));
    return { exists: true, connected: Boolean(data.connected), sessionId: data.sessionId || null };
  } catch {
    return { exists: false, connected: false };
  }
}

process.on('message', (msg) => {
  if (!msg || typeof msg !== 'object') return;
  const recvTs = Date.now();

  if (msg.type === 'ping') {
    process.send?.({
      type: 'pong',
      reqId: msg.reqId,
      pid: process.pid,
      uptimeSeconds: Math.floor((recvTs - startedAt) / 1000),
      memoryMb: Number((process.memoryUsage().rss / (1024 * 1024)).toFixed(1)),
      ts: recvTs,
    });
    return;
  }

  if (msg.type === 'command') {
    const cmd = String(msg.command || '').trim();
    const lower = cmd.toLowerCase();
    const sess = getSessionStatus();

    if (lower === 'crash') {
      process.send?.({
        type: 'log',
        line: '[ERRO] Processo terminou inesperadamente. A reiniciar em 3s...',
        kind: 'error',
      });
      process.exit(1);
      return;
    }

    let reply = `Resposta imediata do bot "${serverName}": ${cmd}`;
    let kind = 'info';

    if (lower === 'help') {
      reply = 'Comandos: help, status, ping, ls, node -v, auth, restart, stop, crash, clear';
    } else if (lower === 'ping') {
      const delta = Math.max(1, Date.now() - (msg.clientTs || recvTs));
      reply = `pong! Ping real: ${delta}ms (PID ${process.pid})`;
      kind = 'success';
    } else if (lower === 'status') {
      const mem = (process.memoryUsage().rss / (1024 * 1024)).toFixed(1);
      reply = `Estado=Ligado | PID=${process.pid} | RAM=${mem} MiB | Porta=${serverPort} | Auth=${sess.connected ? 'Ligada' : 'Pronta'}`;
      kind = 'success';
    } else if (lower === 'auth') {
      reply = sess.exists
        ? `Sessão persistente ativa (auth/session.json · id=${sess.sessionId || 'ok'}).`
        : 'Sem sessão auth/ ainda.';
      kind = 'success';
    } else if (lower === 'node -v') {
      reply = process.version;
      kind = 'success';
    } else if (lower === 'ls') {
      try {
        const list = fs
          .readdirSync(serverDir)
          .filter((n) => n !== 'node_modules')
          .sort();
        reply = list.join('  ') || '(vazio)';
      } catch {
        reply = '(erro ao listar ficheiros)';
      }
    }

    process.send?.({
      type: 'command_reply',
      reqId: msg.reqId,
      line: reply,
      kind,
      elapsedMs: Date.now() - recvTs,
    });
  }
});

// Signal parent immediately — zero artificial delay!
process.send?.({
  type: 'ready',
  pid: process.pid,
  port: serverPort,
  memoryMb: Number((process.memoryUsage().rss / (1024 * 1024)).toFixed(1)),
  session: getSessionStatus(),
  ts: Date.now(),
});
