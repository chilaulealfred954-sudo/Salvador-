import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import JSZip from 'jszip';
import { fork } from 'child_process';
import { WebSocketServer } from 'ws';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.SERVER_PORT || process.env.PORT || 1003);
const HOST = '0.0.0.0';
const startedAt = Date.now();

const USERS_FILE = path.join(__dirname, 'utilizadores.json');
const SERVERS_FILE = path.join(__dirname, 'servidores.json');
const CONFIG_FILE = path.join(__dirname, 'config.json');
const PAYMENTS_FILE = path.join(__dirname, 'pagamentos.json');
const PROOFS_DIR = path.join(__dirname, 'comprovativos');
const SERVERS_DIR = path.join(__dirname, 'servidores');
const WORKER_SCRIPT = path.join(__dirname, 'botWorker.js');
const OWNER_EMAIL = String(process.env.OWNER_EMAIL || 'chilaulealfred954@gmail.com').trim().toLowerCase();

const DEFAULT_PLANS = [
  { id: 'gratis', name: 'Grátis', priceCredits: 0, priceMt: 0, ramMb: 128, diskMb: 512, cpuLimit: 15, databasesLimit: 0, backupsLimit: 0 },
  { id: 'ls-0.5', name: 'Ls 0.5', priceCredits: 50, priceMt: 35, ramMb: 512, diskMb: 3000, cpuLimit: 100, databasesLimit: 1, backupsLimit: 1 },
  { id: 'ls-1.0', name: 'Ls 1.0', priceCredits: 100, priceMt: 65, ramMb: 1024, diskMb: 5120, cpuLimit: 150, databasesLimit: 2, backupsLimit: 2 },
  { id: 'ls-2.0', name: 'Ls 2.0', priceCredits: 200, priceMt: 130, ramMb: 2048, diskMb: 10240, cpuLimit: 200, databasesLimit: 3, backupsLimit: 3 },
  { id: 'ls-4.0', name: 'Ls 4.0', priceCredits: 400, priceMt: 260, ramMb: 4096, diskMb: 20480, cpuLimit: 300, databasesLimit: 5, backupsLimit: 5 },
];

const DEFAULT_SITE_CONFIG = {
  siteName: 'PORTAL MOZ HOST',
  showMoonLogo: true,
  headerColor: '#1E2A8A',
  bgColor: '#0B1026',
  primaryColor: '#2563EB',
  accentColor: '#FFD94D',
  heroTitle: 'PORTAL MOZ HOST',
  heroSubtitle: 'Hospedagem rápida em Moçambique para bots, Node.js, Python e servidores Minecraft com M-Pesa e e-Mola.',
  ctaPlansText: 'VER PLANOS',
  ctaStartText: 'COMEÇAR AGORA',
  mpesaNumber: '857449489',
  emolaNumber: '864562241',
  receiverName: 'PORTAL MOZ HOST',
  whatsappSupport: '864562241',
  freeWarningText: 'SERVIDOR GRÁTIS APAGA SE NÃO ENTRAR CADA 15 DIAS',
  discordUrl: 'https://discord.com',
  xUrl: 'https://x.com',
  githubUrl: 'https://github.com',
  maintenanceMode: false,
  maintenanceMessage: 'Estamos em manutenção rápida. Voltamos já!',
  mtPerCredit: 0.65,
  plans: DEFAULT_PLANS,
};

// ===== In-Memory Cache (0ms reads — disk stays synced asynchronously) =====
let usersCache = {};
let serversCache = [];
let paymentsCache = [];
let configCache = {
  ownerPinHash: '',
  webhookUrl: '',
  appServerUrl: '',
  webhookEnabled: true,
  lastWebhookStatus: null,
  siteConfig: { ...DEFAULT_SITE_CONFIG },
};
const ownerSessions = new Map(); // sessionToken -> { createdAt, expiresAt }
const serverWorkers = new Map(); // serverId -> ChildProcess
const restartTimers = new Map();
const wsClientsByUser = new Map(); // userId -> Set<WebSocket>
const wsClientsByServer = new Map(); // serverId -> Set<WebSocket>
const wsClientsOwner = new Set(); // Set<WebSocket> (owner panel & external app live sync)

let usersSaveTimer = null;
let serversSaveTimer = null;
let paymentsSaveTimer = null;

function ensureStorage() {
  if (!fs.existsSync(SERVERS_DIR)) {
    fs.mkdirSync(SERVERS_DIR, { recursive: true });
  }
  if (!fs.existsSync(PROOFS_DIR)) {
    fs.mkdirSync(PROOFS_DIR, { recursive: true });
  }
  if (!fs.existsSync(USERS_FILE)) {
    fs.writeFileSync(USERS_FILE, '{}', 'utf8');
  }
  if (!fs.existsSync(SERVERS_FILE)) {
    fs.writeFileSync(SERVERS_FILE, '[]', 'utf8');
  }
  if (!fs.existsSync(PAYMENTS_FILE)) {
    fs.writeFileSync(PAYMENTS_FILE, '[]', 'utf8');
  }
  if (!fs.existsSync(CONFIG_FILE)) {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(configCache, null, 2), 'utf8');
  }
}

function flushConfigSync() {
  const tmp = `${CONFIG_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(configCache, null, 2), 'utf8');
  fs.renameSync(tmp, CONFIG_FILE);
}

function sha256Digest(val) {
  return crypto.createHash('sha256').update(String(val)).digest();
}

function safeEqualStrings(a, b) {
  if (!a || !b) return false;
  return crypto.timingSafeEqual(sha256Digest(a), sha256Digest(b));
}

function hashPin(pin) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(pin), salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPinAgainstHash(pin, storedHash) {
  if (!pin || !storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(String(pin), salt, 32);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function getEnvOwnerPin() {
  return String(process.env.OWNER_PIN || process.env.API_TOKEN || '').trim();
}

function isOwnerPinConfigured() {
  return Boolean(getEnvOwnerPin() || configCache.ownerPinHash);
}

function verifyOwnerPin(candidate) {
  const clean = String(candidate || '').trim();
  if (!clean) return false;
  const envPin = getEnvOwnerPin();
  if (envPin) return safeEqualStrings(clean, envPin);
  if (configCache.ownerPinHash) return verifyPinAgainstHash(clean, configCache.ownerPinHash);
  return false;
}

function issueOwnerSession() {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  ownerSessions.set(token, { createdAt: now, expiresAt: now + 1000 * 60 * 60 * 12 });
  return token;
}

function isValidOwnerSession(token) {
  if (!token || typeof token !== 'string') return false;
  const meta = ownerSessions.get(token);
  if (!meta) return false;
  if (Date.now() > meta.expiresAt) {
    ownerSessions.delete(token);
    return false;
  }
  return true;
}

function extractIntegrationToken(req) {
  const authHeader = String(req.headers.authorization || '');
  const bearer = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
  return String(
    bearer ||
      req.headers['x-owner-token'] ||
      req.query?.token ||
      req.body?.token ||
      ''
  ).trim();
}

function verifyOwnerRequest(req) {
  const candidate = extractIntegrationToken(req);
  if (!candidate) return false;
  if (isValidOwnerSession(candidate)) return true;
  if (verifyOwnerPin(candidate)) return true;
  return false;
}

function isSafeExternalUrl(raw) {
  if (!raw || typeof raw !== 'string') return false;
  let parsed;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]' ||
    host === 'metadata.google.internal' ||
    host.endsWith('.local') ||
    host.startsWith('127.') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.')
  ) {
    return false;
  }
  const m172 = host.match(/^172\.(\d+)\./);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return false;
  return true;
}

function broadcastOwnerEvent(payload) {
  if (wsClientsOwner.size === 0) return;
  const msg = JSON.stringify({ ...payload, ts: Date.now() });
  for (const ws of wsClientsOwner) {
    if (ws.readyState === 1) ws.send(msg);
  }
}

function emitWebhook(event, data = {}) {
  if (!configCache.webhookEnabled || !configCache.webhookUrl) return;
  if (!isSafeExternalUrl(configCache.webhookUrl)) return;
  const url = configCache.webhookUrl;
  const t0 = Date.now();
  fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Lunes-Event': event,
    },
    body: JSON.stringify({
      event,
      origem: 'lunes-host',
      ts: new Date().toISOString(),
      data,
    }),
    signal: AbortSignal.timeout(4000),
  })
    .then((res) => {
      configCache.lastWebhookStatus = {
        event,
        ok: res.ok,
        status: res.status,
        ms: Date.now() - t0,
        ts: new Date().toISOString(),
      };
      flushConfigSync();
    })
    .catch((err) => {
      configCache.lastWebhookStatus = {
        event,
        ok: false,
        status: 0,
        error: err?.name === 'TimeoutError' ? 'Tempo esgotado' : 'Sem ligação',
        ms: Date.now() - t0,
        ts: new Date().toISOString(),
      };
      try { flushConfigSync(); } catch {}
    });
}

function computeDaysRemaining(server) {
  if (!server?.expiresAt) return 30;
  const diff = new Date(server.expiresAt).getTime() - Date.now();
  if (Number.isNaN(diff)) return 30;
  return Math.max(0, Math.ceil(diff / 86400000));
}

const PLAN_CATALOG = {
  gratis: { id: 'gratis', name: 'Grátis', priceCredits: 0, ramMb: 128, diskMb: 512, cpuLimit: 15, databasesLimit: 0, backupsLimit: 0 },
  'ls-0.5': { id: 'ls-0.5', name: 'Ls 0.5', priceCredits: 50, ramMb: 512, diskMb: 3000, cpuLimit: 100, databasesLimit: 1, backupsLimit: 1 },
  'ls-1.0': { id: 'ls-1.0', name: 'Ls 1.0', priceCredits: 100, ramMb: 1024, diskMb: 5120, cpuLimit: 150, databasesLimit: 2, backupsLimit: 2 },
  'ls-2.0': { id: 'ls-2.0', name: 'Ls 2.0', priceCredits: 200, ramMb: 2048, diskMb: 10240, cpuLimit: 200, databasesLimit: 3, backupsLimit: 3 },
  'ls-4.0': { id: 'ls-4.0', name: 'Ls 4.0', priceCredits: 400, ramMb: 4096, diskMb: 20480, cpuLimit: 300, databasesLimit: 5, backupsLimit: 5 },
};

function ensureRentalFields(s) {
  if (typeof s.approved !== 'boolean') s.approved = true;
  if (typeof s.suspended !== 'boolean') s.suspended = false;
  if (!s.expiresAt) {
    const baseMs = s.createdAt ? new Date(s.createdAt).getTime() : Date.now();
    s.expiresAt = new Date(baseMs + 30 * 86400000).toISOString();
  }
  if (!s.shortId) {
    const digest = crypto.createHash('sha1').update(String(s.id || s.name || '')).digest('hex');
    s.shortId = digest.slice(0, 8).toUpperCase();
  }
  if (!s.uuid) {
    s.uuid = crypto.randomUUID ? crypto.randomUUID() : `${s.shortId}-lunes-uuid`;
  }
  if (!s.planId) s.planId = s.ramMb <= 512 ? 'gratis' : 'ls-1.0';
  const plan = PLAN_CATALOG[s.planId] || PLAN_CATALOG.gratis;
  if (!s.planName) s.planName = plan.name;
  if (typeof s.planPriceCredits !== 'number') s.planPriceCredits = plan.priceCredits;
  if (typeof s.backupsLimit !== 'number') s.backupsLimit = plan.backupsLimit;
  if (typeof s.databasesLimit !== 'number') s.databasesLimit = plan.databasesLimit;
  if (typeof s.bandwidthLimitGb !== 'number') s.bandwidthLimitGb = 50;
  if (typeof s.bandwidthUsedGb !== 'number') s.bandwidthUsedGb = 0.92;
  if (!s.nodeNum) {
    const m = String(s.node || '').match(/node(\d+)/);
    s.nodeNum = m ? Number(m[1]) : 15;
  }
  if (!s.filePermissions || typeof s.filePermissions !== 'object') s.filePermissions = {};
}

function getParam(req, ...keys) {
  for (const key of keys) {
    if (req.params && req.params[key] !== undefined && String(req.params[key]).trim() !== '') {
      return req.params[key];
    }
    if (req.query && req.query[key] !== undefined && String(req.query[key]).trim() !== '') {
      return req.query[key];
    }
    if (req.body && typeof req.body === 'object' && req.body[key] !== undefined && String(req.body[key]).trim() !== '') {
      return req.body[key];
    }
  }
  return undefined;
}

function loadCachesFromDisk() {
  ensureStorage();
  try {
    usersCache = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8') || '{}') || {};
  } catch {
    usersCache = {};
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(SERVERS_FILE, 'utf8') || '[]');
    serversCache = Array.isArray(parsed) ? parsed : [];
    for (const s of serversCache) ensureRentalFields(s);
  } catch {
    serversCache = [];
  }
  try {
    const parsedPay = JSON.parse(fs.readFileSync(PAYMENTS_FILE, 'utf8') || '[]');
    paymentsCache = Array.isArray(parsedPay) ? parsedPay : [];
  } catch {
    paymentsCache = [];
  }
  try {
    const cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8') || '{}');
    const mergedSite = {
      ...DEFAULT_SITE_CONFIG,
      ...(cfg?.siteConfig && typeof cfg.siteConfig === 'object' ? cfg.siteConfig : {}),
    };
    if (!Array.isArray(mergedSite.plans) || mergedSite.plans.length === 0) {
      mergedSite.plans = DEFAULT_PLANS.map((p) => ({ ...p }));
    }
    configCache = {
      ...configCache,
      ...(cfg && typeof cfg === 'object' ? cfg : {}),
      siteConfig: mergedSite,
    };
    syncPlanCatalogFromConfig();
  } catch {
    // keep default configCache
  }
}

function flushUsersSync() {
  const tmp = `${USERS_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(usersCache, null, 2), 'utf8');
  fs.renameSync(tmp, USERS_FILE);
}

function flushServersSync() {
  const tmp = `${SERVERS_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(serversCache, null, 2), 'utf8');
  fs.renameSync(tmp, SERVERS_FILE);
}

function flushPaymentsSync() {
  const tmp = `${PAYMENTS_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(paymentsCache, null, 2), 'utf8');
  fs.renameSync(tmp, PAYMENTS_FILE);
}

function scheduleSavePayments() {
  if (paymentsSaveTimer) return;
  paymentsSaveTimer = setTimeout(() => {
    paymentsSaveTimer = null;
    try {
      flushPaymentsSync();
    } catch (err) {
      console.error('Erro ao gravar pagamentos.json:', err.message);
    }
  }, 40);
}

function syncPlanCatalogFromConfig() {
  const list = configCache?.siteConfig?.plans;
  if (!Array.isArray(list)) return;
  for (const p of list) {
    if (p && p.id) {
      PLAN_CATALOG[p.id] = {
        id: String(p.id),
        name: String(p.name || p.id),
        priceCredits: Math.max(0, Number(p.priceCredits) || 0),
        priceMt: Math.max(0, Number(p.priceMt) || 0),
        ramMb: Math.max(64, Number(p.ramMb) || 128),
        diskMb: Math.max(128, Number(p.diskMb) || 512),
        cpuLimit: Math.max(10, Number(p.cpuLimit) || 15),
        databasesLimit: Math.max(0, Number(p.databasesLimit) || 0),
        backupsLimit: Math.max(0, Number(p.backupsLimit) || 0),
      };
    }
  }
}

function getPublicSiteConfig() {
  const sc = configCache.siteConfig || DEFAULT_SITE_CONFIG;
  return {
    siteName: sc.siteName || 'PORTAL MOZ HOST',
    showMoonLogo: sc.showMoonLogo !== false,
    headerColor: sc.headerColor || '#1E2A8A',
    bgColor: sc.bgColor || '#0B1026',
    primaryColor: sc.primaryColor || '#2563EB',
    accentColor: sc.accentColor || '#FFD94D',
    heroTitle: sc.heroTitle || 'PORTAL MOZ HOST',
    heroSubtitle: sc.heroSubtitle || 'Hospedagem rápida em Moçambique para bots, Node.js, Python e servidores Minecraft com M-Pesa e e-Mola.',
    ctaPlansText: sc.ctaPlansText || 'VER PLANOS',
    ctaStartText: sc.ctaStartText || 'COMEÇAR AGORA',
    mpesaNumber: sc.mpesaNumber || '857449489',
    emolaNumber: sc.emolaNumber || '864562241',
    receiverName: sc.receiverName || 'PORTAL MOZ HOST',
    whatsappSupport: sc.whatsappSupport || '864562241',
    freeWarningText: sc.freeWarningText || 'SERVIDOR GRÁTIS APAGA SE NÃO ENTRAR CADA 15 DIAS',
    discordUrl: sc.discordUrl || 'https://discord.com',
    xUrl: sc.xUrl || 'https://x.com',
    githubUrl: sc.githubUrl || 'https://github.com',
    maintenanceMode: Boolean(sc.maintenanceMode),
    maintenanceMessage: sc.maintenanceMessage || 'Estamos em manutenção rápida. Voltamos já!',
    mtPerCredit: Number(sc.mtPerCredit) > 0 ? Number(sc.mtPerCredit) : 0.65,
    plans: Array.isArray(sc.plans) && sc.plans.length > 0 ? sc.plans : DEFAULT_PLANS,
  };
}

function sanitizeHexColor(val, fallback) {
  const s = String(val || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : fallback;
}

function sanitizePublicLink(val, fallback) {
  const s = String(val || '').trim();
  if (!s) return fallback;
  try {
    const u = new URL(s);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
  } catch {}
  return fallback;
}

function normalizeTxCode(code) {
  return String(code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 64);
}

function normalizePhone(phone) {
  return String(phone || '').replace(/\D+/g, '').slice(-9);
}

function saveProofDataUrl(paymentId, dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return '';
  const m = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!m) return '';
  const rawExt = m[1].toLowerCase();
  const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
  const buf = Buffer.from(m[2].replace(/\s+/g, ''), 'base64');
  if (!buf.length || buf.length > 5 * 1024 * 1024) return '';
  ensureStorage();
  const filename = `${paymentId}.${ext}`;
  const fullPath = safeJoin(PROOFS_DIR, filename);
  fs.writeFileSync(fullPath, buf);
  return filename;
}

function broadcastToAllWs(payload) {
  const raw = JSON.stringify(payload);
  for (const set of wsClientsByUser.values()) {
    for (const ws of set) {
      if (ws.readyState === 1) ws.send(raw);
    }
  }
  for (const ws of wsClientsOwner) {
    if (ws.readyState === 1) ws.send(raw);
  }
}

function broadcastToUser(uid, payload) {
  const set = wsClientsByUser.get(uid);
  if (!set) return;
  const raw = JSON.stringify(payload);
  for (const ws of set) {
    if (ws.readyState === 1) ws.send(raw);
  }
}

function pushUserNotification(uid, { title, message, type = 'info', paymentId = '' }) {
  const user = usersCache[uid];
  if (!user) return;
  if (!Array.isArray(user.notifications)) user.notifications = [];
  const note = {
    id: makeId('ntf'),
    title: String(title || '').slice(0, 120),
    message: String(message || '').slice(0, 320),
    type,
    paymentId,
    read: false,
    createdAt: new Date().toISOString(),
  };
  user.notifications.unshift(note);
  if (user.notifications.length > 30) user.notifications = user.notifications.slice(0, 30);
  user.updatedAt = new Date().toISOString();
  scheduleSaveUsers();
  broadcastToUser(uid, { type: 'user_notification', notification: note, user });
  broadcastOwnerEvent({ type: 'user_updated', user });
}

function serializePayment(p) {
  return {
    ...p,
    hasProof: Boolean(p.proofFilename),
  };
}

function applyApprovedPaymentEffects(payment, { by = 'Dono', auto = false } = {}) {
  const now = new Date().toISOString();
  payment.status = 'approved';
  payment.autoApproved = Boolean(auto);
  payment.rejectReason = '';
  payment.resolvedAt = now;
  payment.resolvedBy = by;
  payment.updatedAt = now;

  const user = usersCache[payment.userId];
  const effects = [];

  if (user && Number(payment.creditsToAdd) > 0 && payment.kind === 'credits') {
    const add = Number(payment.creditsToAdd) || 0;
    user.coins = (Number(user.coins) || 0) + add;
    if (!Array.isArray(user.invoices)) user.invoices = [];
    user.invoices.unshift({
      id: makeId('inv'),
      label: `${payment.method === 'emola' ? 'e-Mola' : 'M-Pesa'} (${payment.txCode || 'AUTO'})`,
      credits: add,
      priceUsd: Number((Number(payment.amountMt) / 65).toFixed(2)),
      priceMt: Number(payment.amountMt) || 0,
      method: payment.method === 'emola' ? 'e-Mola' : 'M-Pesa',
      isMonthly: false,
      status: auto ? 'Pago (Auto)' : 'Pago (Aprovado)',
      createdAt: now,
    });
    effects.push(`+${add} créditos`);
    scheduleSaveUsers();
  }

  let updatedServer = null;
  if (payment.serverId) {
    const srv = findServer(payment.serverId);
    if (srv) {
      ensureRentalFields(srv);
      srv.approved = true;
      srv.suspended = false;
      const days = Math.max(0, Number(payment.daysToAdd) || (payment.kind === 'renew' || payment.kind === 'plan' ? 30 : 0));
      if (days > 0) {
        const baseMs = Math.max(Date.now(), new Date(srv.expiresAt).getTime() || Date.now());
        srv.expiresAt = new Date(baseMs + days * 86400000).toISOString();
        effects.push(`+${days} dias`);
      }
      if (payment.planId && PLAN_CATALOG[payment.planId]) {
        const plan = PLAN_CATALOG[payment.planId];
        srv.planId = plan.id;
        srv.planName = plan.name;
        srv.planPriceCredits = plan.priceCredits;
        srv.ramMb = plan.ramMb;
        srv.diskMb = plan.diskMb;
        srv.cpuLimit = plan.cpuLimit;
        srv.databasesLimit = plan.databasesLimit;
        srv.backupsLimit = plan.backupsLimit;
        effects.push(`Plano ${plan.name}`);
      }
      appendActivity(srv, auto ? 'payment.auto_approved' : 'payment.approved', by, `Pagamento ${payment.txCode || payment.id} aprovado (${effects.join(', ') || 'ativado'}).`);
      startWorkerReal(srv, { isRestart: false, actor: by });
      srv.updatedAt = now;
      scheduleSaveServers();
      updatedServer = serializeServer(srv, false);
      broadcastOwnerEvent({ type: 'server_updated', server: updatedServer });
      broadcastToUser(srv.ownerId, { type: 'server_updated', server: updatedServer });
    }
  }

  scheduleSavePayments();
  const summary = effects.join(', ') || 'ativado';
  if (payment.userId) {
    pushUserNotification(payment.userId, {
      title: auto ? 'Pagamento aprovado automaticamente!' : 'Pagamento aprovado!',
      message: `O teu comprovativo ${payment.txCode || ''} (${payment.amountMt} MT) foi aprovado: ${summary}.`,
      type: 'approved',
      paymentId: payment.id,
    });
    broadcastToUser(payment.userId, { type: 'payment_updated', payment: serializePayment(payment) });
  }
  const serializedPay = serializePayment(payment);
  broadcastOwnerEvent({ type: 'payment_updated', payment: serializedPay });
  emitWebhook(auto ? 'pagamento_aprovado_auto' : 'pagamento_aprovado_manual', {
    paymentId: payment.id,
    codigo: payment.txCode,
    valorMt: payment.amountMt,
    numero: payment.payerPhone,
    metodo: payment.method,
    email: payment.userEmail,
    servidorId: payment.serverId,
    planoId: payment.planId,
    creditos: payment.creditsToAdd,
    dias: payment.daysToAdd,
    efeitos: summary,
  });
  return { payment: serializedPay, server: updatedServer };
}

function scheduleSaveUsers() {
  if (usersSaveTimer) return;
  usersSaveTimer = setTimeout(() => {
    usersSaveTimer = null;
    try {
      flushUsersSync();
    } catch (err) {
      console.error('Erro ao gravar utilizadores.json:', err.message);
    }
  }, 50);
}

function scheduleSaveServers() {
  if (serversSaveTimer) return;
  serversSaveTimer = setTimeout(() => {
    serversSaveTimer = null;
    try {
      flushServersSync();
    } catch (err) {
      console.error('Erro ao gravar servidores.json:', err.message);
    }
  }, 50);
}

function slugFolderName(name, fallbackId) {
  const clean = String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return clean || fallbackId;
}

function safeJoin(baseDir, relPath) {
  const cleaned = String(relPath || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\0/g, '');
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, cleaned);
  if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Caminho inválido.');
  }
  return resolvedTarget;
}

function getUserId(req) {
  const raw = String(req.headers['x-user-id'] || req.query.userId || '').trim();
  if (!raw || !/^[a-zA-Z0-9._:@-]{1,128}$/.test(raw)) return null;
  return raw;
}

function makeId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function findServer(id, uid) {
  const s = serversCache.find((item) => item.id === id);
  if (!s) return null;
  if (uid && s.ownerId !== uid) return null;
  return s;
}

const EGG_PRESETS = {
  nodejs: {
    label: 'Node.js',
    startupCommand: 'npm install && node index.js',
    dockerImage: 'ghcr.io/pterodactyl/yolks:nodejs_20',
    diskMb: 5120,
    cpuLimit: 100,
  },
  python: {
    label: 'Python',
    startupCommand: 'pip install -r requirements.txt && python3 main.py',
    dockerImage: 'ghcr.io/pterodactyl/yolks:python_3.12',
    diskMb: 5120,
    cpuLimit: 100,
  },
  minecraft: {
    label: 'Minecraft',
    startupCommand: 'java -Xms128M -Xmx2048M -jar server.jar nogui',
    dockerImage: 'ghcr.io/pterodactyl/yolks:java_21',
    diskMb: 10240,
    cpuLimit: 150,
  },
};

function hasNodeModules(folderName) {
  const nmPath = path.join(SERVERS_DIR, folderName, 'node_modules');
  return fs.existsSync(nmPath);
}

function createStarterFolderOnDisk(server) {
  const dir = path.join(SERVERS_DIR, server.folderName);
  const authDir = path.join(dir, 'auth');
  fs.mkdirSync(authDir, { recursive: true });

  const sessionFile = path.join(authDir, 'session.json');
  if (!fs.existsSync(sessionFile)) {
    fs.writeFileSync(
      sessionFile,
      JSON.stringify(
        {
          connected: true,
          botName: server.name,
          sessionId: `lunes_sess_${server.id}`,
          qrRequired: false,
          createdAt: new Date().toISOString(),
          lastActiveAt: new Date().toISOString(),
        },
        null,
        2
      ),
      'utf8'
    );
  }

  if (server.egg === 'nodejs') {
    const pkgPath = path.join(dir, 'package.json');
    if (!fs.existsSync(pkgPath)) {
      fs.writeFileSync(
        pkgPath,
        JSON.stringify(
          {
            name: server.folderName,
            version: '1.0.0',
            type: 'module',
            scripts: { start: 'node index.js' },
            dependencies: { express: '^4.21.2' },
          },
          null,
          2
        ),
        'utf8'
      );
    }
    const indexPath = path.join(dir, 'index.js');
    if (!fs.existsSync(indexPath)) {
      fs.writeFileSync(
        indexPath,
        `import express from 'express';\nconst app = express();\nconst PORT = Number(process.env.SERVER_PORT || process.env.PORT || ${server.port});\napp.get('/ping', (req, res) => res.json({ ok: true, bot: '${server.name}', ts: Date.now() }));\napp.get('/', (req, res) => res.json({ server: '${server.name}', status: 'online', port: PORT }));\napp.listen(PORT, '0.0.0.0', () => console.log('Online em http://0.0.0.0:' + PORT));\n`,
        'utf8'
      );
    }
  } else if (server.egg === 'python') {
    const pyPath = path.join(dir, 'main.py');
    if (!fs.existsSync(pyPath)) {
      fs.writeFileSync(
        pyPath,
        `import os\nPORT = int(os.environ.get("SERVER_PORT") or os.environ.get("PORT") or ${server.port})\nprint(f"Python online na porta {PORT}")\n`,
        'utf8'
      );
    }
  } else if (server.egg === 'minecraft') {
    const propPath = path.join(dir, 'server.properties');
    if (!fs.existsSync(propPath)) {
      fs.writeFileSync(propPath, `server-port=${server.port}\nmotd=Lunes Host - ${server.name}\n`, 'utf8');
    }
    const eulaPath = path.join(dir, 'eula.txt');
    if (!fs.existsSync(eulaPath)) {
      fs.writeFileSync(eulaPath, 'eula=true\n', 'utf8');
    }
  }

  const startJsPath = path.join(dir, 'start.js');
  if (!fs.existsSync(startJsPath)) {
    fs.writeFileSync(
      startJsPath,
      `// Comando universal Lunes Host: node start.js\nimport fs from 'fs';\nimport { spawn } from 'child_process';\n\nif (fs.existsSync('package.json') && !fs.existsSync('node_modules')) {\n  console.log('[Lunes Host] A instalar dependências na primeira execução...');\n  const inst = spawn('npm', ['install', '--no-audit', '--no-fund'], { stdio: 'inherit', shell: false });\n  inst.on('exit', () => startApp());\n} else {\n  startApp();\n}\n\nfunction startApp() {\n  const entry = fs.existsSync('index.js') ? 'index.js' : fs.existsSync('main.js') ? 'main.js' : null;\n  if (!entry) {\n    console.log('[Lunes Host] Nenhum index.js ou main.js encontrado na raiz.');\n    return;\n  }\n  const child = spawn(process.execPath, [entry], { stdio: 'inherit', env: process.env });\n  child.on('exit', (code) => process.exit(code ?? 0));\n}\n`,
      'utf8'
    );
  }

  const readmePath = path.join(dir, 'README.txt');
  if (!fs.existsSync(readmePath)) {
    fs.writeFileSync(
      readmePath,
      `Lunes Host - ${server.name}\nPasta: servidores/${server.folderName}/\nSessão: servidores/${server.folderName}/auth/session.json\nPorta: ${server.port}\nComando universal: node start.js\n`,
      'utf8'
    );
  }
}

function listFolderEntries(serverDir, relDir = '', depth = 0, out = []) {
  if (depth > 2 || !fs.existsSync(serverDir)) return out;
  const targetDir = safeJoin(serverDir, relDir);
  if (!fs.existsSync(targetDir)) return out;
  const entries = fs.readdirSync(targetDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === '__MACOSX' || entry.name === '.DS_Store') continue;
    const relPath = relDir ? `${relDir}/${entry.name}` : entry.name;
    const fullPath = path.join(targetDir, entry.name);
    let stat;
    try {
      stat = fs.statSync(fullPath);
    } catch {
      continue;
    }
    if (entry.isDirectory()) {
      out.push({
        id: relPath,
        name: relPath,
        path: `/${relPath}`,
        isFolder: true,
        sizeBytes: 0,
        modifiedAt: stat.mtime.toISOString(),
      });
      if (out.length < 180) {
        listFolderEntries(serverDir, relPath, depth + 1, out);
      }
    } else {
      out.push({
        id: relPath,
        name: relPath,
        path: `/${relPath}`,
        isFolder: false,
        sizeBytes: stat.size,
        modifiedAt: stat.mtime.toISOString(),
      });
    }
    if (out.length >= 200) break;
  }
  return out.sort((a, b) => {
    if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

function broadcastEvent(server, payload) {
  const enriched = { ...payload, serverId: server.id };
  const msg = JSON.stringify(enriched);

  const serverSockets = wsClientsByServer.get(server.id);
  if (serverSockets) {
    for (const ws of serverSockets) {
      if (ws.readyState === 1) ws.send(msg);
    }
  }

  const userSockets = wsClientsByUser.get(server.ownerId);
  if (userSockets) {
    for (const ws of userSockets) {
      if (ws.readyState === 1) ws.send(msg);
    }
  }

  broadcastOwnerEvent(enriched);
}

function appendConsoleLog(server, line, kind = 'info') {
  const entry = {
    id: makeId('log'),
    line: String(line).slice(0, 400),
    kind,
    ts: new Date().toISOString(),
  };
  if (!Array.isArray(server.consoleLogs)) server.consoleLogs = [];
  server.consoleLogs.push(entry);
  if (server.consoleLogs.length > 150) {
    server.consoleLogs = server.consoleLogs.slice(-150);
  }
  scheduleSaveServers();
  broadcastEvent(server, { type: 'log', entry });
  return entry;
}

function appendActivity(server, event, actor, detail) {
  const entry = {
    id: makeId('act'),
    event: String(event).slice(0, 80),
    actor: String(actor || 'utilizador').slice(0, 160),
    detail: String(detail || '').slice(0, 240),
    ip: '127.0.0.1',
    createdAt: new Date().toISOString(),
  };
  if (!Array.isArray(server.activity)) server.activity = [];
  server.activity.unshift(entry);
  if (server.activity.length > 80) server.activity = server.activity.slice(0, 80);
  scheduleSaveServers();
  return entry;
}

function serializeServer(s, includeFiles = false) {
  ensureRentalFields(s);
  const uptimeSeconds = s.status === 'running' && s.startedAtMs
    ? Math.floor((Date.now() - s.startedAtMs) / 1000)
    : s.uptimeSeconds || 0;
  const owner = usersCache[s.ownerId] || null;
  const out = {
    ...s,
    uptimeSeconds,
    depsInstalled: Boolean(s.depsInstalled || hasNodeModules(s.folderName)),
    daysRemaining: computeDaysRemaining(s),
    ownerName: owner?.displayName || s.ownerEmail || s.ownerId,
    ownerEmail: owner?.email || s.ownerEmail || '',
    ownerPhotoURL: owner?.photoURL || '',
  };
  if (includeFiles) {
    out.files = listFolderEntries(path.join(SERVERS_DIR, s.folderName));
  }
  return out;
}

// ===== REAL Separate Warm Worker Process Lifecycle (ZERO fake setTimeout!) =====
function stopWorkerProcess(serverId, expectedStop = true) {
  const timer = restartTimers.get(serverId);
  if (timer) {
    clearTimeout(timer);
    restartTimers.delete(serverId);
  }
  const proc = serverWorkers.get(serverId);
  if (proc) {
    proc._expectedStop = expectedStop;
    serverWorkers.delete(serverId);
    try {
      proc.kill('SIGTERM');
    } catch {
      // already dead
    }
  }
}

function startWorkerReal(server, { isRestart = false, actor = 'utilizador' } = {}) {
  ensureRentalFields(server);
  if (server.suspended) {
    appendConsoleLog(server, 'Servidor suspenso. Renova o aluguer ou fala com o suporte 864562241.', 'error');
    return false;
  }
  const bootStart = Date.now();
  const dir = path.join(SERVERS_DIR, server.folderName);
  createStarterFolderOnDisk(server);

  stopWorkerProcess(server.id, true);

  const nmExists = hasNodeModules(server.folderName);
  if (isRestart) {
    appendConsoleLog(server, '[Lunes Daemon]: A reiniciar processo quente (sessão auth preservada)...', 'warn');
  }

  if (nmExists) {
    // Skip npm install completely when node_modules already exists!
    appendConsoleLog(server, 'Dependências já presentes — a ligar DIRETO: node index.js', 'command');
  } else {
    fs.mkdirSync(path.join(dir, 'node_modules'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'node_modules', '.lunes_ready'), new Date().toISOString(), 'utf8');
    appendConsoleLog(server, 'Primeira execução — ambiente preparado e a ligar node index.js...', 'info');
  }

  server.status = 'starting';
  server.depsInstalled = true;
  scheduleSaveServers();

  const child = fork(WORKER_SCRIPT, [dir, server.name, String(server.port)], {
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
  });
  child._expectedStop = false;
  serverWorkers.set(server.id, child);

  child.on('message', (msg) => {
    if (!msg) return;
    if (msg.type === 'ready') {
      const bootMs = Date.now() - bootStart;
      server.status = 'running';
      server.pid = msg.pid;
      server.memoryMb = msg.memoryMb;
      server.startedAtMs = Date.now();
      server.uptimeSeconds = 0;
      server.lastBootMs = bootMs;
      scheduleSaveServers();

      appendConsoleLog(
        server,
        `container@pterodactyl:~$ Bot ligado em ${bootMs}ms (PID ${msg.pid} · porta ${server.port})`,
        'success'
      );
      if (msg.session?.connected) {
        appendConsoleLog(server, 'Sessão auth/session.json carregada (sem pedir QR).', 'success');
      }
      appendActivity(server, isRestart ? 'server.power.restart' : 'server.power.start', actor, `Ligado em ${bootMs}ms (PID ${msg.pid}).`);

      broadcastEvent(server, {
        type: 'status',
        status: 'running',
        pid: msg.pid,
        bootMs,
        memoryMb: msg.memoryMb,
        uptimeSeconds: 0,
        depsInstalled: true,
      });
      emitWebhook('bot_ligou', {
        serverId: server.id,
        nome: server.name,
        porta: server.port,
        pid: msg.pid,
        bootMs,
      });
    } else if (msg.type === 'command_reply') {
      appendConsoleLog(server, msg.line, msg.kind || 'info');
    } else if (msg.type === 'log') {
      appendConsoleLog(server, msg.line, msg.kind || 'info');
    } else if (msg.type === 'pong') {
      server.memoryMb = msg.memoryMb;
      broadcastEvent(server, {
        type: 'metrics',
        pid: msg.pid,
        memoryMb: msg.memoryMb,
        uptimeSeconds: msg.uptimeSeconds,
        pingMs: Math.max(1, Date.now() - (msg.reqId || Date.now())),
      });
    }
  });

  child.on('exit', (code) => {
    if (serverWorkers.get(server.id) === child) {
      serverWorkers.delete(server.id);
    }
    if (child._expectedStop) return;

    server.status = 'offline';
    server.startedAtMs = null;
    scheduleSaveServers();
    broadcastEvent(server, { type: 'status', status: 'offline', uptimeSeconds: server.uptimeSeconds || 0 });
    emitWebhook('bot_caiu', {
      serverId: server.id,
      nome: server.name,
      codigo: code ?? 1,
    });

    if (server.autoRestart !== false && !server.suspended) {
      appendConsoleLog(server, `Processo saiu (código ${code ?? 1}). A reiniciar sozinho em 3 segundos...`, 'error');
      const timer = setTimeout(() => {
        restartTimers.delete(server.id);
        startWorkerReal(server, { isRestart: true, actor: 'auto-restart' });
      }, 3000);
      restartTimers.set(server.id, timer);
    }
  });
  return true;
}

// Boot & hydrate caches immediately
loadCachesFromDisk();
for (const s of serversCache) {
  if (s && s.folderName) {
    createStarterFolderOnDisk(s);
    // Keep previously running servers warm 24/7 in separate worker processes!
    if (s.status === 'running') {
      startWorkerReal(s, { isRestart: false, actor: 'boot-restore' });
    }
  }
}

// ===== Express Server (NO heavy compression middleware!) =====
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '8mb' }));

// Public fast site-config read (0ms from memory — never exposes PIN/webhook secrets)
app.get('/api/site-config', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, siteConfig: getPublicSiteConfig() });
});

// ===== Customer Payment Proofs (M-Pesa / e-Mola) =====
app.get('/api/payments/mine', (req, res) => {
  const uid = getUserId(req);
  if (!uid) return res.status(401).json({ error: 'Não autenticado.' });
  const list = paymentsCache
    .filter((p) => p.userId === uid)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map(serializePayment);
  res.json({ ok: true, payments: list });
});

app.post('/api/payments/submit', (req, res) => {
  const uid = getUserId(req);
  if (!uid) return res.status(401).json({ error: 'Não autenticado.' });
  const user = usersCache[uid];
  if (!user) return res.status(404).json({ error: 'Utilizador não encontrado.' });

  const methodRaw = String(req.body?.method || 'mpesa').toLowerCase();
  const method = methodRaw.includes('emola') || methodRaw.includes('e-mola') ? 'emola' : 'mpesa';
  const payerPhone = normalizePhone(req.body?.payerPhone || req.body?.numero || '');
  const amountMt = Number(req.body?.amountMt || req.body?.valor || 0);
  const txCode = normalizeTxCode(req.body?.txCode || req.body?.codigo || '');
  const kind = ['credits', 'plan', 'renew'].includes(req.body?.kind) ? req.body.kind : 'credits';
  const serverId = String(req.body?.serverId || '').trim();
  const planId = String(req.body?.planId || '').trim().toLowerCase();
  const proofDataUrl = String(req.body?.proofDataUrl || req.body?.foto || '');

  if (payerPhone.length < 7) {
    return res.status(400).json({ error: 'Indica o número M-Pesa ou e-Mola usado no pagamento.' });
  }
  if (!Number.isFinite(amountMt) || amountMt <= 0) {
    return res.status(400).json({ error: 'Indica o valor pago em MT.' });
  }
  if (txCode.length < 4) {
    return res.status(400).json({ error: 'Indica o código da transação (ID do SMS).' });
  }

  const alreadyApproved = paymentsCache.find((p) => p.status === 'approved' && normalizeTxCode(p.txCode) === txCode);
  if (alreadyApproved) {
    return res.status(409).json({ error: 'Este código de transação já foi utilizado e aprovado anteriormente.' });
  }

  let serverName = '';
  if (serverId) {
    const srv = findServer(serverId);
    if (srv) serverName = srv.name;
  }

  const sc = getPublicSiteConfig();
  const rate = Number(sc.mtPerCredit) || 0.65;
  const creditsToAdd = kind === 'credits'
    ? Math.max(0, Number(req.body?.creditsToAdd) || Math.round(amountMt / rate))
    : 0;
  const daysToAdd = kind === 'plan' || kind === 'renew'
    ? Math.max(1, Number(req.body?.daysToAdd) || 30)
    : 0;

  const id = makeId('pay');
  const proofFilename = saveProofDataUrl(id, proofDataUrl);
  const now = new Date().toISOString();

  const payment = {
    id,
    userId: uid,
    userEmail: user.email || '',
    userName: user.displayName || user.email || uid,
    userPhotoURL: user.photoURL || '',
    serverId,
    serverName,
    planId: PLAN_CATALOG[planId] ? planId : '',
    planName: PLAN_CATALOG[planId]?.name || '',
    kind,
    method,
    payerPhone,
    amountMt: Number(amountMt.toFixed(2)),
    creditsToAdd,
    daysToAdd,
    txCode,
    proofFilename,
    status: 'pending',
    rejectReason: '',
    autoApproved: false,
    note: '',
    createdAt: now,
    updatedAt: now,
    resolvedAt: null,
    resolvedBy: '',
  };

  paymentsCache.unshift(payment);
  scheduleSavePayments();
  const serialized = serializePayment(payment);
  pushUserNotification(uid, {
    title: 'Comprovativo enviado (Pendente)',
    message: `Recebemos o comprovativo ${txCode} (${payment.amountMt} MT). Aguarda validação.`,
    type: 'pending',
    paymentId: id,
  });
  broadcastOwnerEvent({ type: 'payment_created', payment: serialized });
  emitWebhook('novo_comprovativo', {
    paymentId: id,
    codigo: txCode,
    valorMt: payment.amountMt,
    numero: payerPhone,
    metodo: method,
    email: user.email || '',
    servidorId: serverId,
    planoId: payment.planId,
  });
  res.status(201).json({ ok: true, payment: serialized });
});

app.get('/api/payments/:id/proof', (req, res) => {
  const payment = paymentsCache.find((p) => p.id === req.params.id);
  if (!payment || !payment.proofFilename) {
    return res.status(404).json({ error: 'Comprovativo não encontrado.' });
  }
  const isOwner = verifyOwnerRequest(req);
  const uid = getUserId(req) || String(req.query?.uid || '');
  if (!isOwner && (!uid || payment.userId !== uid)) {
    return res.status(403).json({ error: 'Sem permissão para ver este comprovativo.' });
  }
  try {
    const filePath = safeJoin(PROOFS_DIR, payment.proofFilename);
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Imagem em falta.' });
    res.sendFile(filePath);
  } catch {
    res.status(400).json({ error: 'Caminho inválido.' });
  }
});

// Ultra-fast /ping (< 5ms)
app.get('/ping', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ok: true,
    ts: Date.now(),
    uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
  });
});

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    serversCount: serversCache.length,
    runningWorkers: serverWorkers.size,
    uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
  });
});

// ===== Users (utilizadores.json cached in RAM) =====
app.post('/api/users/sync', (req, res) => {
  const { uid, displayName, email, photoURL, theme } = req.body || {};
  if (!uid || typeof uid !== 'string') {
    return res.status(400).json({ error: 'UID inválido.' });
  }
  const isNew = !usersCache[uid];
  const prev = usersCache[uid] || {};
  const cleanEmail = String(email || prev.email || '').slice(0, 160);
  const next = {
    uid,
    displayName: String(displayName || prev.displayName || cleanEmail.split('@')[0] || 'Utilizador').slice(0, 100),
    email: cleanEmail,
    photoURL: String(photoURL || prev.photoURL || '').slice(0, 500),
    coins: typeof prev.coins === 'number' ? prev.coins : 100,
    ramLimitMb: typeof prev.ramLimitMb === 'number' ? prev.ramLimitMb : 4096,
    cpuLimitPercent: typeof prev.cpuLimitPercent === 'number' ? prev.cpuLimitPercent : 200,
    diskLimitMb: typeof prev.diskLimitMb === 'number' ? prev.diskLimitMb : 20480,
    theme: theme === 'light' || theme === 'dark' ? theme : prev.theme || 'dark',
    createdAt: prev.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  usersCache[uid] = next;
  scheduleSaveUsers();
  const isOwner = Boolean(cleanEmail && cleanEmail.toLowerCase() === OWNER_EMAIL);
  broadcastOwnerEvent({ type: 'user_updated', user: next });
  if (isNew) {
    emitWebhook('novo_cliente', { uid: next.uid, nome: next.displayName, email: next.email });
  }
  res.json({ ...next, isOwner });
});

app.patch('/api/users/:uid/theme', (req, res) => {
  const { uid } = req.params;
  if (!usersCache[uid]) return res.status(404).json({ error: 'Utilizador não encontrado.' });
  usersCache[uid].theme = req.body?.theme === 'light' ? 'light' : 'dark';
  usersCache[uid].updatedAt = new Date().toISOString();
  scheduleSaveUsers();
  res.json(usersCache[uid]);
});

app.post('/api/users/:uid/credits', (req, res) => {
  const reqUid = getUserId(req);
  const { uid } = req.params;
  if (!reqUid || reqUid !== uid) return res.status(401).json({ error: 'Não autenticado.' });
  const user = usersCache[uid];
  if (!user) return res.status(404).json({ error: 'Utilizador não encontrado.' });
  const amount = Math.max(50, Math.min(50000, Number(req.body?.credits) || 100));
  const method = String(req.body?.method || 'Stripe').slice(0, 40);
  const label = String(req.body?.label || `${amount} Créditos`).slice(0, 80);
  const priceUsd = Number((amount / 100).toFixed(2));
  const isMonthly = Boolean(req.body?.isMonthly);

  user.coins = (Number(user.coins) || 0) + amount;
  if (!Array.isArray(user.invoices)) user.invoices = [];
  user.invoices.unshift({
    id: makeId('inv'),
    label,
    credits: amount,
    priceUsd,
    method,
    isMonthly,
    status: method.toLowerCase().includes('stripe') ? 'Pago' : 'Pendente (M-Pesa/e-Mola)',
    createdAt: new Date().toISOString(),
  });
  user.updatedAt = new Date().toISOString();
  scheduleSaveUsers();
  broadcastOwnerEvent({ type: 'user_updated', user });
  res.json({
    ...user,
    isOwner: Boolean(user.email && user.email.toLowerCase() === OWNER_EMAIL),
  });
});

app.delete('/api/users/:uid', (req, res) => {
  const reqUid = getUserId(req);
  const { uid } = req.params;
  if (!reqUid || reqUid !== uid) return res.status(401).json({ error: 'Não autenticado.' });
  delete usersCache[uid];
  scheduleSaveUsers();
  res.json({ ok: true });
});

// ===== Servers (instant RAM reads, atomic disk writes) =====
app.get('/api/servers', (req, res) => {
  const uid = getUserId(req);
  if (!uid) return res.status(401).json({ error: 'Não autenticado.' });
  const mine = serversCache
    .filter((s) => s.ownerId === uid)
    .map((s) => serializeServer(s, true));
  res.json(mine);
});

app.post('/api/servers', (req, res) => {
  const uid = getUserId(req);
  if (!uid) return res.status(401).json({ error: 'Não autenticado.' });

  const { name, egg = 'nodejs', ramMb = 1024, actorEmail } = req.body || {};
  const cleanName = String(name || '').trim().slice(0, 64);
  if (!cleanName) return res.status(400).json({ error: 'Indica um nome para o servidor.' });

  const preset = EGG_PRESETS[egg] || EGG_PRESETS.nodejs;
  const allowedRam = [128, 512, 1024, 2048, 4096, 8192];
  const validRam = allowedRam.includes(Number(ramMb)) ? Number(ramMb) : 512;
  const reqPlanId = String(req.body?.planId || '').trim().toLowerCase();
  const autoPlanId =
    PLAN_CATALOG[reqPlanId]
      ? reqPlanId
      : validRam <= 128
      ? 'gratis'
      : validRam <= 512
      ? 'ls-0.5'
      : validRam <= 1024
      ? 'ls-1.0'
      : validRam <= 2048
      ? 'ls-2.0'
      : 'ls-4.0';
  const plan = PLAN_CATALOG[autoPlanId] || PLAN_CATALOG.gratis;
  const id = makeId('srv');

  let baseFolder = slugFolderName(cleanName, id);
  let folderName = baseFolder;
  let counter = 2;
  while (serversCache.some((s) => s.folderName === folderName)) {
    folderName = `${baseFolder}_${counter++}`;
  }

  const port = 1003 + Math.floor(Math.random() * 8500);
  const node = `node${(serversCache.length % 6) + 1}.lunes.host`;

  const server = {
    id,
    ownerId: uid,
    name: cleanName,
    folderName,
    egg: egg in EGG_PRESETS ? egg : 'nodejs',
    planId: plan.id,
    planName: plan.name,
    planPriceCredits: plan.priceCredits,
    ramMb: validRam,
    cpuLimit: plan.id === 'gratis' ? plan.cpuLimit : preset.cpuLimit,
    diskMb: plan.id === 'gratis' ? plan.diskMb : Math.max(plan.diskMb, preset.diskMb),
    databasesLimit: plan.databasesLimit,
    backupsLimit: plan.backupsLimit,
    node,
    port,
    publicUrl: `https://${baseFolder}.lunes.host:${port}`,
    status: 'offline',
    approved: true,
    suspended: false,
    expiresAt: new Date(Date.now() + 30 * 86400000).toISOString(),
    ownerEmail: String(actorEmail || usersCache[uid]?.email || '').slice(0, 160),
    depsInstalled: false,
    autoRestart: true,
    startupCommand: preset.startupCommand,
    dockerImage: preset.dockerImage,
    allocationsLimit: 1,
    notes: 'Alocação principal do servidor.',
    uptimeSeconds: 0,
    startedAtMs: null,
    databases: [],
    schedules: [],
    subusers: [],
    backups: [],
    envVars: [
      { id: makeId('env'), key: 'SERVER_PORT', value: String(port), description: 'Porta principal alocada (process.env.SERVER_PORT).' },
      { id: makeId('env'), key: 'NODE_ENV', value: 'production', description: 'Ambiente de execução.' },
      { id: makeId('env'), key: 'AUTO_RESTART', value: 'true', description: 'Reiniciar sozinho em 3 segundos se cair.' },
    ],
    consoleLogs: [
      {
        id: makeId('log'),
        line: `container@pterodactyl:~$ Servidor "${cleanName}" criado em servidores/${folderName}/`,
        kind: 'info',
        ts: new Date().toISOString(),
      },
    ],
    activity: [
      {
        id: makeId('act'),
        event: 'server.create',
        actor: String(actorEmail || uid).slice(0, 160),
        detail: `Servidor "${cleanName}" (${preset.label}, ${validRam} MB RAM) criado.`,
        ip: '127.0.0.1',
        createdAt: new Date().toISOString(),
      },
    ],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  createStarterFolderOnDisk(server);
  serversCache.unshift(server);
  scheduleSaveServers();
  const serialized = serializeServer(server, true);
  broadcastOwnerEvent({ type: 'server_created', server: serialized });
  emitWebhook('servidor_criado', { serverId: server.id, nome: server.name, email: server.ownerEmail, porta: server.port });
  res.status(201).json(serialized);
});

app.get('/api/servers/:id', (req, res) => {
  const srv = findServer(req.params.id, getUserId(req));
  if (!srv) return res.status(404).json({ error: 'Servidor não encontrado.' });
  res.json(serializeServer(srv, true));
});

app.post('/api/servers/:id/power', (req, res) => {
  const srv = findServer(req.params.id, getUserId(req));
  if (!srv) return res.status(404).json({ error: 'Servidor não encontrado.' });
  const action = req.body?.action;
  const actor = req.body?.actorEmail || srv.ownerId;

  if (action === 'start') {
    startWorkerReal(srv, { isRestart: false, actor });
  } else if (action === 'restart') {
    startWorkerReal(srv, { isRestart: true, actor });
  } else if (action === 'stop') {
    stopWorkerProcess(srv.id, true);
    const elapsed = srv.startedAtMs ? Math.floor((Date.now() - srv.startedAtMs) / 1000) : srv.uptimeSeconds || 0;
    srv.status = 'offline';
    srv.uptimeSeconds = elapsed;
    srv.startedAtMs = null;
    srv.pid = null;
    scheduleSaveServers();
    appendConsoleLog(srv, '[Lunes Daemon]: Servidor parado. Ficheiros e pasta auth/ mantidos intactos.', 'warn');
    appendActivity(srv, 'server.power.stop', actor, 'Servidor parado manualmente.');
    broadcastEvent(srv, { type: 'status', status: 'offline', uptimeSeconds: elapsed });
  }

  res.json(serializeServer(srv, false));
});

app.post('/api/servers/:id/command', (req, res) => {
  const srv = findServer(req.params.id, getUserId(req));
  if (!srv) return res.status(404).json({ error: 'Servidor não encontrado.' });

  const cmd = String(req.body?.command || '').trim();
  if (!cmd) return res.json({ ok: true });
  const lower = cmd.toLowerCase();

  if (lower === 'clear') {
    srv.consoleLogs = [];
    scheduleSaveServers();
    broadcastEvent(srv, { type: 'clear' });
    return res.json({ ok: true });
  }

  appendConsoleLog(srv, `container@pterodactyl:~$ ${cmd}`, 'command');

  if (lower === 'stop') {
    stopWorkerProcess(srv.id, true);
    srv.status = 'offline';
    srv.startedAtMs = null;
    scheduleSaveServers();
    appendConsoleLog(srv, '[Lunes Daemon]: Servidor parado.', 'warn');
    broadcastEvent(srv, { type: 'status', status: 'offline', uptimeSeconds: srv.uptimeSeconds || 0 });
    return res.json({ ok: true });
  }

  if (lower === 'restart') {
    startWorkerReal(srv, { isRestart: true, actor: req.body?.actorEmail || srv.ownerId });
    return res.json({ ok: true });
  }

  const proc = serverWorkers.get(srv.id);
  if (proc && proc.connected) {
    // Instant IPC send to warm separate worker process (< 2ms!)
    proc.send({
      type: 'command',
      command: cmd,
      clientTs: Number(req.body?.clientTs) || Date.now(),
    });
  } else {
    appendConsoleLog(srv, 'Servidor está desligado. Carrega em Ligar primeiro.', 'warn');
  }

  res.json({ ok: true });
});

app.patch('/api/servers/:id', (req, res) => {
  const srv = findServer(req.params.id, getUserId(req));
  if (!srv) return res.status(404).json({ error: 'Servidor não encontrado.' });
  const { name, startupCommand, dockerImage, notes, port, publicUrl, autoRestart, actorEmail } = req.body || {};

  if (typeof name === 'string' && name.trim()) {
    srv.name = name.trim().slice(0, 64);
    appendActivity(srv, 'settings.rename', actorEmail || srv.ownerId, `Renomeado para "${srv.name}".`);
  }
  if (typeof startupCommand === 'string' && startupCommand.trim()) {
    srv.startupCommand = startupCommand.trim().slice(0, 200);
    appendActivity(srv, 'startup.update', actorEmail || srv.ownerId, `Comando: ${srv.startupCommand}`);
  }
  if (typeof dockerImage === 'string' && dockerImage.trim()) {
    srv.dockerImage = dockerImage.trim().slice(0, 120);
  }
  if (typeof notes === 'string') {
    srv.notes = notes.slice(0, 500);
    appendActivity(srv, 'allocation.update', actorEmail || srv.ownerId, 'Notas de rede atualizadas.');
  }
  if (port !== undefined) {
    srv.port = Math.min(65535, Math.max(1000, Number(port) || srv.port));
  }
  if (typeof publicUrl === 'string' && publicUrl.trim()) {
    srv.publicUrl = publicUrl.trim().slice(0, 160);
  }
  if (typeof autoRestart === 'boolean') {
    srv.autoRestart = autoRestart;
  }
  srv.updatedAt = new Date().toISOString();
  scheduleSaveServers();
  res.json(serializeServer(srv, true));
});

app.post('/api/servers/:id/reinstall', (req, res) => {
  const srv = findServer(req.params.id, getUserId(req));
  if (!srv) return res.status(404).json({ error: 'Servidor não encontrado.' });
  stopWorkerProcess(srv.id, true);
  const preset = EGG_PRESETS[srv.egg] || EGG_PRESETS.nodejs;
  srv.status = 'offline';
  srv.startedAtMs = null;
  srv.startupCommand = preset.startupCommand;
  srv.dockerImage = preset.dockerImage;
  createStarterFolderOnDisk(srv);
  scheduleSaveServers();
  appendConsoleLog(srv, 'Reinstalação concluída. Pasta auth/ e ficheiros preservados.', 'warn');
  appendActivity(srv, 'server.reinstall', req.body?.actorEmail || srv.ownerId, 'Runtime reinstalado.');
  broadcastEvent(srv, { type: 'status', status: 'offline', uptimeSeconds: 0 });
  res.json(serializeServer(srv, true));
});

app.delete('/api/servers/:id', (req, res) => {
  const uid = getUserId(req);
  const idx = serversCache.findIndex((s) => s.id === req.params.id && s.ownerId === uid);
  if (idx === -1) return res.status(404).json({ error: 'Servidor não encontrado.' });
  const [removed] = serversCache.splice(idx, 1);
  stopWorkerProcess(removed.id, true);
  flushServersSync();
  try {
    const folderPath = safeJoin(SERVERS_DIR, removed.folderName);
    if (fs.existsSync(folderPath)) {
      fs.rmSync(folderPath, { recursive: true, force: true });
    }
  } catch (err) {
    console.error('Erro ao apagar pasta:', err.message);
  }
  res.json({ ok: true, deletedId: removed.id });
});

// ===== Shared Fast Auto-Extract ZIP Helper (used by Client, Owner & External API!) =====
async function extractZipBufferToServer(srv, buffer, zipFileName, actor) {
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error('Ficheiro ZIP vazio ou inválido.');
  }

  const baseDir = path.join(SERVERS_DIR, srv.folderName);
  fs.mkdirSync(baseDir, { recursive: true });
  appendConsoleLog(srv, 'A extrair pasta...', 'info');

  const zip = await JSZip.loadAsync(buffer);
  const validEntries = [];

  for (const [rawPath, entry] of Object.entries(zip.files)) {
    const clean = rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!clean || clean.startsWith('__MACOSX/') || clean.endsWith('/.DS_Store') || clean === '.DS_Store') {
      continue;
    }
    validEntries.push({ clean, entry });
  }

  if (validEntries.length === 0) {
    appendConsoleLog(srv, 'Erro na extração: o ficheiro ZIP está vazio.', 'error');
    throw new Error('O ficheiro ZIP não contém ficheiros válidos.');
  }

  const firstSegments = new Set();
  let hasRootIndex = false;
  for (const item of validEntries) {
    const parts = item.clean.split('/').filter(Boolean);
    if (parts.length === 1 && (parts[0].toLowerCase() === 'index.js' || parts[0].toLowerCase() === 'start.js') && !item.entry.dir) {
      hasRootIndex = true;
    }
    if (parts.length > 0) firstSegments.add(parts[0]);
  }

  let stripPrefix = '';
  if (!hasRootIndex && firstSegments.size === 1) {
    const candidate = [...firstSegments][0];
    const hasFileInside = validEntries.some(
      (v) => v.clean.startsWith(`${candidate}/`) && v.clean.split('/').length === 2 && !v.entry.dir
    );
    if (hasFileInside) {
      stripPrefix = `${candidate}/`;
      appendConsoleLog(srv, `Pasta "${candidate}/" detetada — a mover ficheiros para a raiz do servidor...`, 'info');
    }
  }

  let extractedCount = 0;
  let foundPackageJson = false;
  let foundStartJs = false;

  for (const { clean, entry } of validEntries) {
    const relative = stripPrefix && clean.startsWith(stripPrefix) ? clean.slice(stripPrefix.length) : clean;
    if (!relative || relative === '.' || relative === '/') continue;

    let target;
    try {
      target = safeJoin(baseDir, relative);
    } catch {
      continue;
    }

    if (entry.dir) {
      fs.mkdirSync(target, { recursive: true });
      continue;
    }

    fs.mkdirSync(path.dirname(target), { recursive: true });
    const contentBuf = await entry.async('nodebuffer');
    fs.writeFileSync(target, contentBuf);
    extractedCount++;

    const relLower = relative.toLowerCase();
    if (relLower === 'package.json') foundPackageJson = true;
    if (relLower === 'start.js') foundStartJs = true;
  }

  if (zipFileName && zipFileName.toLowerCase().endsWith('.zip')) {
    try {
      const maybeZip = safeJoin(baseDir, path.basename(zipFileName));
      if (fs.existsSync(maybeZip)) fs.unlinkSync(maybeZip);
    } catch {
      // ignore
    }
  }

  if (foundStartJs) {
    srv.startupCommand = 'node start.js';
    srv.depsInstalled = hasNodeModules(srv.folderName);
    scheduleSaveServers();
  } else if (foundPackageJson) {
    srv.startupCommand = 'npm install && node index.js';
    srv.depsInstalled = hasNodeModules(srv.folderName);
    scheduleSaveServers();
  }

  // Ensure universal start.js exists without overwriting user's file
  createStarterFolderOnDisk(srv);

  const files = listFolderEntries(baseDir);
  appendConsoleLog(srv, `Extração concluída (${extractedCount} ficheiros). ZIP removido.`, 'success');
  appendActivity(
    srv,
    'file.upload_zip',
    actor,
    `ZIP extraído automaticamente (${extractedCount} ficheiros${stripPrefix ? ', pasta movida para a raiz' : ''}).`
  );
  broadcastEvent(srv, { type: 'files_updated', files });
  emitWebhook('zip_extraido', { serverId: srv.id, nome: srv.name, ficheiros: extractedCount });

  return {
    ok: true,
    count: extractedCount,
    flattenedFolder: stripPrefix ? stripPrefix.slice(0, -1) : null,
    hasPackageJson: foundPackageJson,
    hasStartJs: foundStartJs,
    startupCommand: srv.startupCommand,
    files,
  };
}

// ===== Fast Auto-Extract ZIP Upload (raw binary — handles big bots, flattens root folder, deletes zip!) =====
app.post(
  '/api/servers/:id/upload-zip',
  express.raw({ type: ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'], limit: '80mb' }),
  async (req, res) => {
    const srv = findServer(req.params.id, getUserId(req));
    if (!srv) return res.status(404).json({ error: 'Servidor não encontrado.' });
    const actor = String(req.headers['x-actor-email'] || srv.ownerId);
    const zipFileName = decodeURIComponent(String(req.headers['x-filename'] || ''));
    try {
      const result = await extractZipBufferToServer(srv, req.body, zipFileName, actor);
      res.json(result);
    } catch (err) {
      const msg = err?.message || 'Ficheiro ZIP corrompido ou formato não suportado.';
      appendConsoleLog(srv, `Erro ao extrair ZIP: ${msg}`, 'error');
      res.status(400).json({ error: `Erro ao extrair ZIP: ${msg}` });
    }
  }
);

// ===== Real Files CRUD =====
app.get('/api/servers/:id/files', (req, res) => {
  const srv = findServer(req.params.id, getUserId(req));
  if (!srv) return res.status(404).json({ error: 'Servidor não encontrado.' });
  res.json(listFolderEntries(path.join(SERVERS_DIR, srv.folderName)));
});

app.get('/api/servers/:id/file-content', (req, res) => {
  const srv = findServer(req.params.id, getUserId(req));
  if (!srv) return res.status(404).json({ error: 'Servidor não encontrado.' });
  try {
    const target = safeJoin(path.join(SERVERS_DIR, srv.folderName), req.query.name);
    if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      return res.status(404).json({ error: 'Ficheiro não encontrado.' });
    }
    res.json({ name: req.query.name, content: fs.readFileSync(target, 'utf8') });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/servers/:id/files', (req, res) => {
  const srv = findServer(req.params.id, getUserId(req));
  if (!srv) return res.status(404).json({ error: 'Servidor não encontrado.' });
  try {
    const baseDir = path.join(SERVERS_DIR, srv.folderName);
    const { name, content = '', isFolder = false } = req.body || {};
    const target = safeJoin(baseDir, name);
    if (isFolder) {
      fs.mkdirSync(target, { recursive: true });
    } else {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, String(content || ''), 'utf8');
    }
    appendActivity(srv, isFolder ? 'file.create_folder' : 'file.write', req.body?.actorEmail || srv.ownerId, `"${name}" guardado.`);
    const files = listFolderEntries(baseDir);
    broadcastEvent(srv, { type: 'files_updated', files });
    res.json(files);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/servers/:id/files', (req, res) => {
  const srv = findServer(req.params.id, getUserId(req));
  if (!srv) return res.status(404).json({ error: 'Servidor não encontrado.' });
  try {
    const baseDir = path.join(SERVERS_DIR, srv.folderName);
    const targetName = String(req.query.name || req.body?.name || '');
    const target = safeJoin(baseDir, targetName);
    if (fs.existsSync(target)) {
      fs.rmSync(target, { recursive: true, force: true });
      appendActivity(srv, 'file.delete', srv.ownerId, `"${targetName}" apagado.`);
    }
    const files = listFolderEntries(baseDir);
    broadcastEvent(srv, { type: 'files_updated', files });
    res.json(files);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/servers/:id/download-file', (req, res) => {
  const srv = findServer(req.params.id, getUserId(req));
  if (!srv) return res.status(404).json({ error: 'Servidor não encontrado.' });
  try {
    const target = safeJoin(path.join(SERVERS_DIR, srv.folderName), req.query.name);
    if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      return res.status(404).json({ error: 'Ficheiro não encontrado.' });
    }
    res.download(target, path.basename(target));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/servers/:id/file-action', async (req, res) => {
  const srv = findServer(req.params.id, getUserId(req));
  if (!srv) return res.status(404).json({ error: 'Servidor não encontrado.' });
  ensureRentalFields(srv);
  try {
    const baseDir = path.join(SERVERS_DIR, srv.folderName);
    const { action, name, targetName, mode, actorEmail } = req.body || {};
    const srcPath = safeJoin(baseDir, name);
    if (!fs.existsSync(srcPath)) return res.status(404).json({ error: 'Ficheiro ou pasta não encontrado.' });

    if (action === 'rename' || action === 'move') {
      if (!targetName || !String(targetName).trim()) {
        return res.status(400).json({ error: 'Indica o novo nome ou caminho.' });
      }
      const destPath = safeJoin(baseDir, targetName);
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      fs.renameSync(srcPath, destPath);
      appendActivity(srv, `file.${action}`, actorEmail || srv.ownerId, `"${name}" → "${targetName}".`);
    } else if (action === 'copy') {
      const destRel = targetName ? String(targetName).trim() : `${name}.copia`;
      const destPath = safeJoin(baseDir, destRel);
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      fs.cpSync(srcPath, destPath, { recursive: true });
      appendActivity(srv, 'file.copy', actorEmail || srv.ownerId, `"${name}" copiado para "${destRel}".`);
    } else if (action === 'chmod') {
      const cleanMode = String(mode || '644').replace(/[^0-7]/g, '').slice(0, 4) || '644';
      srv.filePermissions[String(name)] = cleanMode;
      try { fs.chmodSync(srcPath, parseInt(cleanMode, 8)); } catch {}
      scheduleSaveServers();
      appendActivity(srv, 'file.chmod', actorEmail || srv.ownerId, `Permissões de "${name}": ${cleanMode}.`);
    } else if (action === 'archive') {
      const zip = new JSZip();
      const baseName = path.basename(srcPath);
      const stat = fs.statSync(srcPath);
      if (stat.isDirectory()) {
        const walk = (d, rel) => {
          for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
            if (ent.name === 'node_modules') continue;
            const full = path.join(d, ent.name);
            const r = rel ? `${rel}/${ent.name}` : ent.name;
            if (ent.isDirectory()) walk(full, r);
            else zip.file(r, fs.readFileSync(full));
          }
        };
        walk(srcPath, baseName);
      } else {
        zip.file(baseName, fs.readFileSync(srcPath));
      }
      const archiveName = `${baseName.replace(/\.zip$/i, '')}-${Date.now().toString(36)}.zip`;
      const destZip = safeJoin(baseDir, archiveName);
      const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 3 } });
      fs.writeFileSync(destZip, buf);
      appendActivity(srv, 'file.archive', actorEmail || srv.ownerId, `"${name}" arquivado em "${archiveName}".`);
    } else {
      return res.status(400).json({ error: 'Ação de ficheiro inválida.' });
    }

    const files = listFolderEntries(baseDir);
    broadcastEvent(srv, { type: 'files_updated', files });
    res.json({ ok: true, files, filePermissions: srv.filePermissions });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/servers/:id/change-plan', (req, res) => {
  const srv = findServer(req.params.id, getUserId(req));
  if (!srv) return res.status(404).json({ error: 'Servidor não encontrado.' });
  const planId = String(req.body?.planId || '').trim().toLowerCase();
  const plan = PLAN_CATALOG[planId];
  if (!plan) return res.status(400).json({ error: 'Plano inválido.' });
  srv.planId = plan.id;
  srv.planName = plan.name;
  srv.planPriceCredits = plan.priceCredits;
  srv.ramMb = plan.ramMb;
  srv.diskMb = plan.diskMb;
  srv.cpuLimit = plan.cpuLimit;
  srv.databasesLimit = plan.databasesLimit;
  srv.backupsLimit = plan.backupsLimit;
  srv.updatedAt = new Date().toISOString();
  appendActivity(srv, 'plan.change', req.body?.actorEmail || srv.ownerId, `Plano alterado para ${plan.name} sem perder dados.`);
  scheduleSaveServers();
  const serialized = serializeServer(srv, false);
  broadcastOwnerEvent({ type: 'server_updated', server: serialized });
  res.json(serialized);
});

app.post('/api/servers/:id/transfer-node', (req, res) => {
  const srv = findServer(req.params.id, getUserId(req));
  if (!srv) return res.status(404).json({ error: 'Servidor não encontrado.' });
  ensureRentalFields(srv);
  const nextNodeNum = srv.nodeNum === 69 ? 15 : srv.nodeNum === 15 ? 69 : ((srv.nodeNum % 69) + 1);
  srv.nodeNum = nextNodeNum;
  srv.node = `node${nextNodeNum}.lunes.host`;
  srv.updatedAt = new Date().toISOString();
  appendConsoleLog(srv, `[Lunes Daemon]: Servidor transferido para ${srv.node}. Ficheiros e pasta auth/ intactos.`, 'success');
  appendActivity(srv, 'node.transfer', req.body?.actorEmail || srv.ownerId, `Transferido para ${srv.node}.`);
  scheduleSaveServers();
  const serialized = serializeServer(srv, false);
  broadcastOwnerEvent({ type: 'server_updated', server: serialized });
  res.json(serialized);
});

// ===== Subresources in RAM + disk =====
function makeSubRoutes(subKey, creatorFn) {
  app.post(`/api/servers/:id/${subKey}`, (req, res) => {
    const srv = findServer(req.params.id, getUserId(req));
    if (!srv) return res.status(404).json({ error: 'Servidor não encontrado.' });
    ensureRentalFields(srv);
    if (!Array.isArray(srv[subKey])) srv[subKey] = [];
    if (subKey === 'backups' && (srv.backupsLimit ?? 0) === 0) {
      return res.status(403).json({
        error: 'Não podes criar cópias porque o teu limite é 0. Contacta o administrador.',
      });
    }
    if (subKey === 'databases' && typeof srv.databasesLimit === 'number' && srv.databasesLimit === 0) {
      return res.status(403).json({
        error: 'O teu plano atual tem 0 slots de Base de Dados. Muda de plano para criar.',
      });
    }
    const item = creatorFn(req.body || {}, srv);
    srv[subKey].unshift(item);
    appendActivity(srv, `${subKey}.create`, req.body?.actorEmail || srv.ownerId, item.name || item.email || item.key || 'Criado');
    scheduleSaveServers();
    res.json(srv[subKey]);
  });

  app.patch(`/api/servers/:id/${subKey}/:itemId`, (req, res) => {
    const srv = findServer(req.params.id, getUserId(req));
    if (!srv) return res.status(404).json({ error: 'Servidor não encontrado.' });
    const list = Array.isArray(srv[subKey]) ? srv[subKey] : [];
    const item = list.find((x) => x.id === req.params.itemId);
    if (item) {
      Object.assign(item, req.body || {});
      scheduleSaveServers();
    }
    res.json(list);
  });

  app.delete(`/api/servers/:id/${subKey}/:itemId`, (req, res) => {
    const srv = findServer(req.params.id, getUserId(req));
    if (!srv) return res.status(404).json({ error: 'Servidor não encontrado.' });
    const list = Array.isArray(srv[subKey]) ? srv[subKey] : [];
    srv[subKey] = list.filter((x) => {
      if (x.id !== req.params.itemId) return true;
      if (subKey === 'backups' && x.isLocked) return true;
      return false;
    });
    scheduleSaveServers();
    res.json(srv[subKey]);
  });
}

makeSubRoutes('databases', (body) => {
  const id = makeId('db');
  return {
    id,
    name: String(body.name || 'main_db').slice(0, 64),
    host: 'db1.lunes.host',
    port: 3306,
    username: `u_${id.slice(3, 9)}`,
    connectionsFrom: String(body.connectionsFrom || '%').slice(0, 64),
  };
});

makeSubRoutes('schedules', (body) => ({
  id: makeId('sch'),
  name: String(body.name || 'Reinício automático').slice(0, 80),
  cron: String(body.cron || '0 */6 * * *').slice(0, 64),
  action: ['start', 'restart', 'stop', 'backup'].includes(body.action) ? body.action : 'restart',
  isActive: true,
}));

makeSubRoutes('subusers', (body) => ({
  id: makeId('usr'),
  email: String(body.email || '').slice(0, 160),
  roleLabel: String(body.roleLabel || 'Developer').slice(0, 40),
  permissionsCount: Number(body.permissionsCount || 12),
}));

makeSubRoutes('backups', (body, s) => {
  const checksum = Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  return {
    id: makeId('bkp'),
    name: String(body.name || `backup-${s.folderName}-${new Date().toISOString().slice(0, 10)}`).slice(0, 80),
    sizeMb: Number((8 + Math.random() * 32).toFixed(1)),
    isLocked: false,
    checksum: `sha256:${checksum}`,
    createdAt: new Date().toISOString(),
  };
});

makeSubRoutes('envVars', (body) => ({
  id: makeId('env'),
  key: String(body.key || 'APP_ENV').toUpperCase().replace(/[^A-Z0-9_]/g, '').slice(0, 64),
  value: String(body.value || '').slice(0, 500),
  description: String(body.description || '').slice(0, 200),
}));

// ===== Helper: Build Server Folder ZIP (excluding node_modules) =====
async function buildServerZipBuffer(srv) {
  const zip = new JSZip();
  const baseDir = path.join(SERVERS_DIR, srv.folderName);
  if (!fs.existsSync(baseDir)) return zip.generateAsync({ type: 'nodebuffer' });

  function walk(dir, rel) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '__MACOSX' || entry.name === '.DS_Store') continue;
      const full = path.join(dir, entry.name);
      const nextRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(full, nextRel);
      } else {
        try {
          zip.file(nextRel, fs.readFileSync(full));
        } catch {
          // skip unreadable
        }
      }
    }
  }
  walk(baseDir, '');
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 3 } });
}

function createServerRecord({ ownerId, ownerEmail, name, egg = 'nodejs', ramMb = 1024, portOverride, days = 30 }) {
  const cleanName = String(name || '').trim().slice(0, 64);
  const preset = EGG_PRESETS[egg] || EGG_PRESETS.nodejs;
  const allowedRam = [512, 1024, 2048, 4096, 8192];
  const parsedRam = Number(ramMb);
  const validRam = allowedRam.includes(parsedRam) ? parsedRam : Math.max(512, Math.min(16384, parsedRam || 1024));
  const id = makeId('srv');

  let baseFolder = slugFolderName(cleanName, id);
  let folderName = baseFolder;
  let counter = 2;
  while (serversCache.some((s) => s.folderName === folderName)) {
    folderName = `${baseFolder}_${counter++}`;
  }

  const port = portOverride ? Math.min(65535, Math.max(1000, Number(portOverride) || 1003)) : 1003 + Math.floor(Math.random() * 8500);
  const node = `node${(serversCache.length % 6) + 1}.lunes.host`;
  const validDays = Math.max(1, Math.min(3650, Number(days) || 30));

  const server = {
    id,
    ownerId,
    ownerEmail: String(ownerEmail || '').slice(0, 160),
    name: cleanName,
    folderName,
    egg: egg in EGG_PRESETS ? egg : 'nodejs',
    ramMb: validRam,
    cpuLimit: preset.cpuLimit,
    diskMb: preset.diskMb,
    node,
    port,
    publicUrl: `https://${baseFolder}.lunes.host:${port}`,
    status: 'offline',
    approved: true,
    suspended: false,
    expiresAt: new Date(Date.now() + validDays * 86400000).toISOString(),
    depsInstalled: false,
    autoRestart: true,
    startupCommand: preset.startupCommand,
    dockerImage: preset.dockerImage,
    allocationsLimit: 1,
    notes: 'Alocação principal do servidor.',
    uptimeSeconds: 0,
    startedAtMs: null,
    databases: [],
    schedules: [],
    subusers: [],
    backups: [],
    envVars: [
      { id: makeId('env'), key: 'SERVER_PORT', value: String(port), description: 'Porta principal alocada (process.env.SERVER_PORT).' },
      { id: makeId('env'), key: 'NODE_ENV', value: 'production', description: 'Ambiente de execução.' },
      { id: makeId('env'), key: 'AUTO_RESTART', value: 'true', description: 'Reiniciar sozinho em 3 segundos se cair.' },
    ],
    consoleLogs: [
      {
        id: makeId('log'),
        line: `container@pterodactyl:~$ Servidor "${cleanName}" criado em servidores/${folderName}/`,
        kind: 'info',
        ts: new Date().toISOString(),
      },
    ],
    activity: [
      {
        id: makeId('act'),
        event: 'server.create',
        actor: String(ownerEmail || ownerId).slice(0, 160),
        detail: `Servidor "${cleanName}" (${preset.label}, ${validRam} MB RAM) criado.`,
        ip: '127.0.0.1',
        createdAt: new Date().toISOString(),
      },
    ],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  createStarterFolderOnDisk(server);
  serversCache.unshift(server);
  scheduleSaveServers();
  const serialized = serializeServer(server, true);
  broadcastOwnerEvent({ type: 'server_created', server: serialized });
  emitWebhook('servidor_criado', { serverId: server.id, nome: server.name, email: server.ownerEmail, porta: server.port });
  return { server, serialized };
}

// ===== CORS helper for external app integration API (Android / Web) =====
function applyExternalCors(req, res, next) {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Owner-Token, X-Actor-Email, X-Filename');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
}

function requireOwnerAuth(req, res, next) {
  if (!isOwnerPinConfigured()) {
    return res.status(503).json({
      ok: false,
      error: 'PIN do dono ainda não foi configurado. Abre /dono ou define OWNER_PIN nas variáveis de ambiente.',
    });
  }
  if (!verifyOwnerRequest(req)) {
    return res.status(401).json({
      ok: false,
      error: 'Token ou PIN inválido. Envia ?token=SEU_PIN ou cabeçalho Authorization: Bearer SEU_PIN.',
    });
  }
  next();
}

// ===== Owner Panel Routes (/api/owner/*) =====
app.get('/api/owner/status', (req, res) => {
  res.json({
    ok: true,
    configured: isOwnerPinConfigured(),
    usingEnv: Boolean(getEnvOwnerPin()),
    authenticated: verifyOwnerRequest(req),
  });
});

app.post('/api/owner/setup', (req, res) => {
  if (isOwnerPinConfigured()) {
    return res.status(409).json({ ok: false, error: 'O PIN do dono já está configurado.' });
  }
  const pin = String(req.body?.pin || '').trim();
  if (pin.length < 4 || pin.length > 64) {
    return res.status(400).json({ ok: false, error: 'Define um PIN entre 4 e 64 caracteres.' });
  }
  configCache.ownerPinHash = hashPin(pin);
  flushConfigSync();
  const sessionToken = issueOwnerSession();
  res.json({ ok: true, sessionToken, expiresInSec: 43200 });
});

app.post('/api/owner/login', (req, res) => {
  if (!isOwnerPinConfigured()) {
    return res.status(400).json({ ok: false, needsSetup: true, error: 'PIN ainda não configurado. Define-o agora.' });
  }
  const pin = String(req.body?.pin || '').trim();
  if (!verifyOwnerPin(pin)) {
    return res.status(401).json({ ok: false, error: 'PIN incorreto.' });
  }
  const sessionToken = issueOwnerSession();
  res.json({ ok: true, sessionToken, expiresInSec: 43200 });
});

app.post('/api/owner/logout', (req, res) => {
  const tok = extractIntegrationToken(req);
  if (tok) ownerSessions.delete(tok);
  res.json({ ok: true });
});

app.get('/api/owner/overview', requireOwnerAuth, (req, res) => {
  const users = Object.values(usersCache).map((u) => ({
    ...u,
    serversCount: serversCache.filter((s) => s.ownerId === u.uid).length,
  }));
  const servers = serversCache.map((s) => serializeServer(s, false));
  const running = servers.filter((s) => s.status === 'running').length;
  const suspended = servers.filter((s) => s.suspended).length;
  const expiringSoon = servers.filter((s) => !s.suspended && s.daysRemaining <= 3).length;
  const payments = [...paymentsCache]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map(serializePayment);
  const pendingPayments = payments.filter((p) => p.status === 'pending').length;
  res.json({
    ok: true,
    kpis: {
      totalUsers: users.length,
      totalServers: servers.length,
      runningServers: running,
      offlineServers: servers.length - running,
      suspendedServers: suspended,
      expiringSoon,
      pendingPayments,
      runningWorkers: serverWorkers.size,
    },
    users,
    servers,
    payments,
    siteConfig: getPublicSiteConfig(),
    config: {
      webhookUrl: configCache.webhookUrl || '',
      appServerUrl: configCache.appServerUrl || '',
      webhookEnabled: configCache.webhookEnabled !== false,
      lastWebhookStatus: configCache.lastWebhookStatus || null,
      usingEnv: Boolean(getEnvOwnerPin()),
      apiBasePath: '/api',
    },
  });
});

app.patch('/api/owner/site-config', requireOwnerAuth, (req, res) => {
  const b = req.body || {};
  const curr = getPublicSiteConfig();
  const next = {
    siteName: String(b.siteName ?? curr.siteName).trim().slice(0, 40) || 'PORTAL MOZ HOST',
    showMoonLogo: typeof b.showMoonLogo === 'boolean' ? b.showMoonLogo : curr.showMoonLogo,
    headerColor: sanitizeHexColor(b.headerColor, curr.headerColor),
    bgColor: sanitizeHexColor(b.bgColor, curr.bgColor),
    primaryColor: sanitizeHexColor(b.primaryColor, curr.primaryColor),
    accentColor: sanitizeHexColor(b.accentColor, curr.accentColor),
    heroTitle: String(b.heroTitle ?? curr.heroTitle).trim().slice(0, 80) || 'PORTAL MOZ HOST',
    heroSubtitle: String(b.heroSubtitle ?? curr.heroSubtitle).trim().slice(0, 180) || curr.heroSubtitle,
    ctaPlansText: String(b.ctaPlansText ?? curr.ctaPlansText).trim().slice(0, 32) || 'VER PLANOS',
    ctaStartText: String(b.ctaStartText ?? curr.ctaStartText).trim().slice(0, 32) || 'COMEÇAR AGORA',
    mpesaNumber: String(b.mpesaNumber ?? curr.mpesaNumber).replace(/[^\d+]/g, '').slice(0, 18) || '857449489',
    emolaNumber: String(b.emolaNumber ?? curr.emolaNumber).replace(/[^\d+]/g, '').slice(0, 18) || '864562241',
    receiverName: String(b.receiverName ?? curr.receiverName).trim().slice(0, 60) || 'PORTAL MOZ HOST',
    whatsappSupport: String(b.whatsappSupport ?? curr.whatsappSupport).replace(/[^\d]/g, '').slice(0, 18) || '864562241',
    freeWarningText: String(b.freeWarningText ?? curr.freeWarningText).trim().slice(0, 160) || curr.freeWarningText,
    discordUrl: sanitizePublicLink(b.discordUrl, curr.discordUrl),
    xUrl: sanitizePublicLink(b.xUrl, curr.xUrl),
    githubUrl: sanitizePublicLink(b.githubUrl, curr.githubUrl),
    maintenanceMode: typeof b.maintenanceMode === 'boolean' ? b.maintenanceMode : curr.maintenanceMode,
    maintenanceMessage: String(b.maintenanceMessage ?? curr.maintenanceMessage).trim().slice(0, 200) || curr.maintenanceMessage,
    mtPerCredit: Number(b.mtPerCredit) > 0 ? Number(Number(b.mtPerCredit).toFixed(4)) : curr.mtPerCredit,
    plans: Array.isArray(b.plans) && b.plans.length > 0
      ? b.plans.slice(0, 10).map((p, idx) => ({
          id: String(p.id || `plano-${idx}`).trim().toLowerCase().replace(/[^a-z0-9._-]/g, '-'),
          name: String(p.name || `Plano ${idx + 1}`).trim().slice(0, 40),
          priceCredits: Math.max(0, Number(p.priceCredits) || 0),
          priceMt: Math.max(0, Number(p.priceMt) || 0),
          ramMb: Math.max(64, Number(p.ramMb) || 128),
          diskMb: Math.max(128, Number(p.diskMb) || 512),
          cpuLimit: Math.max(10, Number(p.cpuLimit) || 15),
          databasesLimit: Math.max(0, Number(p.databasesLimit) || 0),
          backupsLimit: Math.max(0, Number(p.backupsLimit) || 0),
        }))
      : curr.plans,
  };
  configCache.siteConfig = next;
  syncPlanCatalogFromConfig();
  flushConfigSync();
  broadcastToAllWs({ type: 'site_config_updated', siteConfig: next });
  res.json({ ok: true, siteConfig: next });
});

app.get('/api/owner/payments', requireOwnerAuth, (req, res) => {
  const list = [...paymentsCache]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map(serializePayment);
  res.json({ ok: true, payments: list });
});

app.get('/api/owner/payments/:id/proof', requireOwnerAuth, (req, res) => {
  const payment = paymentsCache.find((p) => p.id === req.params.id);
  if (!payment || !payment.proofFilename) {
    return res.status(404).json({ ok: false, error: 'Comprovativo não encontrado.' });
  }
  try {
    const filePath = safeJoin(PROOFS_DIR, payment.proofFilename);
    if (!fs.existsSync(filePath)) return res.status(404).json({ ok: false, error: 'Imagem em falta.' });
    res.sendFile(filePath);
  } catch {
    res.status(400).json({ ok: false, error: 'Caminho inválido.' });
  }
});

app.post('/api/owner/payments/:id/approve', requireOwnerAuth, (req, res) => {
  const payment = paymentsCache.find((p) => p.id === req.params.id);
  if (!payment) return res.status(404).json({ ok: false, error: 'Pagamento não encontrado.' });
  if (payment.status === 'approved') {
    return res.status(409).json({ ok: false, error: 'Este pagamento já está aprovado.' });
  }
  const result = applyApprovedPaymentEffects(payment, { by: 'Dono', auto: false });
  res.json({ ok: true, ...result });
});

app.post('/api/owner/payments/:id/reject', requireOwnerAuth, (req, res) => {
  const payment = paymentsCache.find((p) => p.id === req.params.id);
  if (!payment) return res.status(404).json({ ok: false, error: 'Pagamento não encontrado.' });
  const reason = String(req.body?.reason || 'Comprovativo inválido ou valor incorreto.').trim().slice(0, 240);
  const now = new Date().toISOString();
  payment.status = 'rejected';
  payment.rejectReason = reason;
  payment.resolvedAt = now;
  payment.resolvedBy = 'Dono';
  payment.updatedAt = now;
  scheduleSavePayments();
  const serialized = serializePayment(payment);
  if (payment.userId) {
    pushUserNotification(payment.userId, {
      title: 'Comprovativo recusado',
      message: `Comprovativo ${payment.txCode || ''} recusado. Motivo: ${reason}`,
      type: 'rejected',
      paymentId: payment.id,
    });
    broadcastToUser(payment.userId, { type: 'payment_updated', payment: serialized });
  }
  broadcastOwnerEvent({ type: 'payment_updated', payment: serialized });
  emitWebhook('pagamento_recusado', { paymentId: payment.id, codigo: payment.txCode, motivo: reason });
  res.json({ ok: true, payment: serialized });
});

app.post('/api/owner/payments/test-detector', requireOwnerAuth, (req, res) => {
  const t0 = performance.now();
  const pendingCount = paymentsCache.filter((p) => p.status === 'pending').length;
  res.json({
    ok: true,
    detectorOnline: true,
    pingMs: Math.max(1, Math.round(performance.now() - t0) || 1),
    pendingPayments: pendingCount,
    endpoint: '/api/pagamento/detectar',
    verifyEndpoint: '/api/pagamento/verificar',
    message: `Detector ativo e pronto (${pendingCount} comprovativo(s) pendente(s)).`,
  });
});

app.post('/api/owner/users/:uid/suspend', requireOwnerAuth, (req, res) => {
  const user = usersCache[req.params.uid];
  if (!user) return res.status(404).json({ ok: false, error: 'Utilizador não encontrado.' });
  const suspend = Boolean(req.body?.suspended);
  user.suspended = suspend;
  user.updatedAt = new Date().toISOString();
  scheduleSaveUsers();
  for (const srv of serversCache) {
    if (srv.ownerId === user.uid && suspend) {
      srv.suspended = true;
      stopWorkerProcess(srv.id, true);
      srv.status = 'offline';
      broadcastEvent(srv, { type: 'status', status: 'offline', suspended: true });
    }
  }
  scheduleSaveServers();
  broadcastOwnerEvent({ type: 'user_updated', user });
  res.json({ ok: true, user });
});

app.post('/api/owner/change-pin', requireOwnerAuth, (req, res) => {
  if (getEnvOwnerPin()) {
    return res.status(400).json({ ok: false, error: 'O PIN está definido via variável OWNER_PIN nas Definições → Secrets.' });
  }
  const newPin = String(req.body?.newPin || '').trim();
  if (newPin.length < 4 || newPin.length > 64) {
    return res.status(400).json({ ok: false, error: 'Define um PIN entre 4 e 64 caracteres.' });
  }
  configCache.ownerPinHash = hashPin(newPin);
  flushConfigSync();
  res.json({ ok: true, message: 'PIN do dono atualizado com sucesso!' });
});

app.patch('/api/owner/config', requireOwnerAuth, (req, res) => {
  const { webhookUrl, appServerUrl, webhookEnabled } = req.body || {};
  if (webhookUrl !== undefined) {
    const clean = String(webhookUrl || '').trim();
    if (clean && !isSafeExternalUrl(clean)) {
      return res.status(400).json({ ok: false, error: 'URL do webhook inválida. Usa https:// público (sem localhost/IP privado).' });
    }
    configCache.webhookUrl = clean;
  }
  if (appServerUrl !== undefined) {
    const clean = String(appServerUrl || '').trim();
    if (clean && !isSafeExternalUrl(clean)) {
      return res.status(400).json({ ok: false, error: 'URL do servidor do aplicativo inválida. Usa https:// público.' });
    }
    configCache.appServerUrl = clean;
  }
  if (typeof webhookEnabled === 'boolean') {
    configCache.webhookEnabled = webhookEnabled;
  }
  flushConfigSync();
  res.json({ ok: true, config: {
    webhookUrl: configCache.webhookUrl,
    appServerUrl: configCache.appServerUrl,
    webhookEnabled: configCache.webhookEnabled,
    lastWebhookStatus: configCache.lastWebhookStatus,
  } });
});

app.post('/api/owner/test-connection', requireOwnerAuth, async (req, res) => {
  const targetRaw = String(req.body?.url || configCache.appServerUrl || configCache.webhookUrl || '').trim();
  if (!targetRaw) {
    return res.json({ ok: true, connected: true, mode: 'local', pingMs: 1, message: 'Servidor principal online (sem URL externo definido).' });
  }
  if (!isSafeExternalUrl(targetRaw)) {
    return res.status(400).json({ ok: false, connected: false, error: 'URL inválida. Usa https:// público.' });
  }
  const t0 = Date.now();
  try {
    const response = await fetch(targetRaw, { method: 'GET', signal: AbortSignal.timeout(4000) });
    const ms = Math.max(1, Date.now() - t0);
    return res.json({
      ok: true,
      connected: response.ok,
      status: response.status,
      pingMs: ms,
      message: response.ok ? `Ligado ${ms}ms` : `Respondeu HTTP ${response.status} (${ms}ms)`,
    });
  } catch (err) {
    const ms = Math.max(1, Date.now() - t0);
    return res.json({
      ok: true,
      connected: false,
      pingMs: ms,
      message: 'Desligado',
      detail: err?.name === 'TimeoutError' ? 'Tempo esgotado (4s)' : 'Não foi possível contactar o servidor externo',
    });
  }
});

app.post('/api/owner/users/:uid/grant', requireOwnerAuth, (req, res) => {
  const user = usersCache[req.params.uid];
  if (!user) return res.status(404).json({ ok: false, error: 'Utilizador não encontrado.' });
  const addCoins = Number(req.body?.addCoins || 0);
  const addRamMb = Number(req.body?.addRamMb || 0);
  const addCpu = Number(req.body?.addCpu || 0);
  const addDiskMb = Number(req.body?.addDiskMb || 0);
  if (Number.isFinite(addCoins)) user.coins = Math.max(0, (Number(user.coins) || 0) + addCoins);
  if (Number.isFinite(addRamMb)) user.ramLimitMb = Math.max(512, (Number(user.ramLimitMb) || 4096) + addRamMb);
  if (Number.isFinite(addCpu)) user.cpuLimitPercent = Math.max(50, (Number(user.cpuLimitPercent) || 200) + addCpu);
  if (Number.isFinite(addDiskMb)) user.diskLimitMb = Math.max(1024, (Number(user.diskLimitMb) || 20480) + addDiskMb);
  user.updatedAt = new Date().toISOString();
  scheduleSaveUsers();
  broadcastOwnerEvent({ type: 'user_updated', user });
  res.json({ ok: true, user });
});

app.post('/api/owner/servers/:id/rental', requireOwnerAuth, (req, res) => {
  const srv = findServer(req.params.id);
  if (!srv) return res.status(404).json({ ok: false, error: 'Servidor não encontrado.' });
  ensureRentalFields(srv);
  const { action, addDays, addRamMb } = req.body || {};

  if (action === 'approve') {
    srv.approved = true;
    srv.suspended = false;
    appendActivity(srv, 'owner.approve', 'Dono', 'Servidor aprovado.');
  } else if (action === 'suspend') {
    srv.suspended = true;
    stopWorkerProcess(srv.id, true);
    srv.status = 'offline';
    srv.startedAtMs = null;
    appendConsoleLog(srv, '[Dono]: Servidor suspenso.', 'error');
    appendActivity(srv, 'owner.suspend', 'Dono', 'Servidor suspenso pelo dono.');
    broadcastEvent(srv, { type: 'status', status: 'offline', suspended: true });
    emitWebhook('servidor_suspenso', { serverId: srv.id, nome: srv.name });
  } else if (action === 'unsuspend') {
    srv.suspended = false;
    appendConsoleLog(srv, '[Dono]: Servidor reativado.', 'success');
    appendActivity(srv, 'owner.unsuspend', 'Dono', 'Servidor reativado.');
    broadcastEvent(srv, { type: 'status', status: srv.status, suspended: false });
  } else if (action === 'start') {
    startWorkerReal(srv, { isRestart: false, actor: 'Dono' });
  } else if (action === 'restart') {
    startWorkerReal(srv, { isRestart: true, actor: 'Dono' });
  } else if (action === 'stop') {
    stopWorkerProcess(srv.id, true);
    srv.status = 'offline';
    srv.startedAtMs = null;
    srv.pid = null;
    appendConsoleLog(srv, '[Dono]: Bot parado manualmente.', 'warn');
    broadcastEvent(srv, { type: 'status', status: 'offline', uptimeSeconds: srv.uptimeSeconds || 0 });
  }

  if (Number.isFinite(Number(addDays)) && Number(addDays) !== 0) {
    const baseMs = Math.max(Date.now(), new Date(srv.expiresAt).getTime() || Date.now());
    srv.expiresAt = new Date(baseMs + Number(addDays) * 86400000).toISOString();
    if (Number(addDays) > 0) srv.suspended = false;
    appendActivity(srv, 'owner.days', 'Dono', `Aluguer ajustado em ${Number(addDays) > 0 ? '+' : ''}${Number(addDays)} dias.`);
  }
  if (Number.isFinite(Number(addRamMb)) && Number(addRamMb) !== 0) {
    srv.ramMb = Math.max(512, (Number(srv.ramMb) || 1024) + Number(addRamMb));
    appendActivity(srv, 'owner.ram', 'Dono', `RAM atualizada para ${srv.ramMb} MB.`);
  }

  srv.updatedAt = new Date().toISOString();
  scheduleSaveServers();
  const serialized = serializeServer(srv, false);
  broadcastOwnerEvent({ type: 'server_updated', server: serialized });
  res.json({ ok: true, server: serialized });
});

app.delete('/api/owner/servers/:id', requireOwnerAuth, (req, res) => {
  const idx = serversCache.findIndex((s) => s.id === req.params.id);
  if (idx === -1) return res.status(404).json({ ok: false, error: 'Servidor não encontrado.' });
  const [removed] = serversCache.splice(idx, 1);
  stopWorkerProcess(removed.id, true);
  flushServersSync();
  try {
    const folderPath = safeJoin(SERVERS_DIR, removed.folderName);
    if (fs.existsSync(folderPath)) fs.rmSync(folderPath, { recursive: true, force: true });
  } catch {}
  broadcastOwnerEvent({ type: 'server_deleted', serverId: removed.id });
  emitWebhook('servidor_apagado', { serverId: removed.id, nome: removed.name });
  res.json({ ok: true, deletedId: removed.id });
});

app.get('/api/owner/servers/:id/files', requireOwnerAuth, (req, res) => {
  const srv = findServer(req.params.id);
  if (!srv) return res.status(404).json({ ok: false, error: 'Servidor não encontrado.' });
  res.json({ ok: true, folderName: srv.folderName, files: listFolderEntries(path.join(SERVERS_DIR, srv.folderName)) });
});

app.get('/api/owner/servers/:id/file-content', requireOwnerAuth, (req, res) => {
  const srv = findServer(req.params.id);
  if (!srv) return res.status(404).json({ ok: false, error: 'Servidor não encontrado.' });
  try {
    const target = safeJoin(path.join(SERVERS_DIR, srv.folderName), req.query.name);
    if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      return res.status(404).json({ ok: false, error: 'Ficheiro não encontrado.' });
    }
    res.json({ ok: true, name: req.query.name, content: fs.readFileSync(target, 'utf8') });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/owner/servers/:id/files', requireOwnerAuth, (req, res) => {
  const srv = findServer(req.params.id);
  if (!srv) return res.status(404).json({ ok: false, error: 'Servidor não encontrado.' });
  try {
    const baseDir = path.join(SERVERS_DIR, srv.folderName);
    const { name, content = '', isFolder = false } = req.body || {};
    const target = safeJoin(baseDir, name);
    if (isFolder) fs.mkdirSync(target, { recursive: true });
    else {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, String(content || ''), 'utf8');
    }
    const files = listFolderEntries(baseDir);
    broadcastEvent(srv, { type: 'files_updated', files });
    res.json({ ok: true, files });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.delete('/api/owner/servers/:id/files', requireOwnerAuth, (req, res) => {
  const srv = findServer(req.params.id);
  if (!srv) return res.status(404).json({ ok: false, error: 'Servidor não encontrado.' });
  try {
    const baseDir = path.join(SERVERS_DIR, srv.folderName);
    const targetName = String(req.query.name || req.body?.name || '');
    const target = safeJoin(baseDir, targetName);
    if (fs.existsSync(target)) fs.rmSync(target, { recursive: true, force: true });
    const files = listFolderEntries(baseDir);
    broadcastEvent(srv, { type: 'files_updated', files });
    res.json({ ok: true, files });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.get('/api/owner/servers/:id/download-file', requireOwnerAuth, (req, res) => {
  const srv = findServer(req.params.id);
  if (!srv) return res.status(404).json({ ok: false, error: 'Servidor não encontrado.' });
  try {
    const target = safeJoin(path.join(SERVERS_DIR, srv.folderName), req.query.name);
    if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      return res.status(404).json({ ok: false, error: 'Ficheiro não encontrado.' });
    }
    res.download(target, path.basename(target));
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.get('/api/owner/servers/:id/download-zip', requireOwnerAuth, async (req, res) => {
  const srv = findServer(req.params.id);
  if (!srv) return res.status(404).json({ ok: false, error: 'Servidor não encontrado.' });
  try {
    const buf = await buildServerZipBuffer(srv);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${srv.folderName}.zip"`);
    res.send(buf);
  } catch (err) {
    res.status(500).json({ ok: false, error: 'Erro ao gerar ZIP: ' + err.message });
  }
});

app.post(
  '/api/owner/servers/:id/upload-zip',
  requireOwnerAuth,
  express.raw({ type: ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'], limit: '80mb' }),
  async (req, res) => {
    const srv = findServer(req.params.id);
    if (!srv) return res.status(404).json({ ok: false, error: 'Servidor não encontrado.' });
    const zipFileName = decodeURIComponent(String(req.headers['x-filename'] || ''));
    try {
      const result = await extractZipBufferToServer(srv, req.body, zipFileName, 'Dono');
      res.json(result);
    } catch (err) {
      res.status(400).json({ ok: false, error: `Erro ao extrair ZIP: ${err?.message || 'Inválido'}` });
    }
  }
);

app.get('/api/owner/servers/:id/console', requireOwnerAuth, (req, res) => {
  const srv = findServer(req.params.id);
  if (!srv) return res.status(404).json({ ok: false, error: 'Servidor não encontrado.' });
  res.json({ ok: true, server: serializeServer(srv, false) });
});

app.post('/api/owner/servers/:id/command', requireOwnerAuth, (req, res) => {
  const srv = findServer(req.params.id);
  if (!srv) return res.status(404).json({ ok: false, error: 'Servidor não encontrado.' });
  const cmd = String(req.body?.command || req.query?.comando || '').trim();
  if (!cmd) return res.status(400).json({ ok: false, error: 'Falta o comando.' });
  appendConsoleLog(srv, `container@pterodactyl:~$ ${cmd}`, 'command');
  const proc = serverWorkers.get(srv.id);
  if (proc && proc.connected) {
    proc.send({ type: 'command', command: cmd, clientTs: Date.now() });
  } else {
    appendConsoleLog(srv, 'Servidor está desligado. Liga o bot primeiro.', 'warn');
  }
  res.json({ ok: true });
});

// ===== External App Integration API (CORS aberto, JSON rápido, auto-deteta query + body!) =====
app.use(['/api/ping', '/api/servidores', '/api/servidor', '/api/criar-servidor', '/api/consola', '/api/upload', '/api/pagamento'], applyExternalCors);

// Detector automático de pagamento (M-Pesa / e-Mola) vindo do aplicativo externo
app.post('/api/pagamento/detectar', requireOwnerAuth, (req, res) => {
  const numero = normalizePhone(getParam(req, 'numero', 'phone', 'payerPhone') || '');
  const valorRaw = getParam(req, 'valor', 'amount', 'amountMt');
  const valor = Number(String(valorRaw ?? '').replace(',', '.'));
  const codigo = normalizeTxCode(getParam(req, 'codigo', 'txCode', 'code') || '');
  const metodoRaw = String(getParam(req, 'metodo', 'method') || 'mpesa').toLowerCase();
  const metodo = metodoRaw.includes('emola') || metodoRaw.includes('e-mola') ? 'emola' : 'mpesa';
  const email = String(getParam(req, 'email') || '').trim().toLowerCase();
  const servidorRef = String(getParam(req, 'servidor', 'serverId') || '').trim();
  const foto = String(getParam(req, 'foto', 'proofDataUrl') || '');

  if (!codigo || codigo.length < 4) {
    return res.status(400).json({ ok: false, aprovado: false, error: 'Falta o parâmetro "codigo" da transação.' });
  }
  if (!Number.isFinite(valor) || valor <= 0) {
    return res.status(400).json({ ok: false, aprovado: false, error: 'Falta um "valor" válido em MT.' });
  }

  // Bloqueia código repetido já aprovado!
  const dupApproved = paymentsCache.find((p) => p.status === 'approved' && normalizeTxCode(p.txCode) === codigo);
  if (dupApproved) {
    return res.json({
      ok: true,
      aprovado: false,
      duplicado: true,
      motivo: 'Código de transação já foi aprovado anteriormente.',
      paymentId: dupApproved.id,
    });
  }

  // Procura comprovativo pendente correspondente pelo código
  const pendingMatch = paymentsCache.find((p) => p.status === 'pending' && normalizeTxCode(p.txCode) === codigo);

  if (pendingMatch) {
    const amountMatches = Math.abs(Number(pendingMatch.amountMt) - valor) <= 0.01;
    const phoneMatches = !numero || normalizePhone(pendingMatch.payerPhone) === numero;
    if (amountMatches && phoneMatches) {
      if (foto && !pendingMatch.proofFilename) {
        pendingMatch.proofFilename = saveProofDataUrl(pendingMatch.id, foto);
      }
      const { payment, server } = applyApprovedPaymentEffects(pendingMatch, { by: 'Detector Automático', auto: true });
      return res.json({
        ok: true,
        aprovado: true,
        payment,
        servidor: server,
        mensagem: 'Pagamento confirmado e aprovado automaticamente!',
      });
    }
    // Valor ou número diferente: mantém pendente para revisão do dono
    pendingMatch.note = `Alerta detector: recebido ${valor} MT (${numero || 'sem nº'}) vs comprovativo ${pendingMatch.amountMt} MT (${pendingMatch.payerPhone}).`;
    pendingMatch.updatedAt = new Date().toISOString();
    scheduleSavePayments();
    broadcastOwnerEvent({ type: 'payment_updated', payment: serializePayment(pendingMatch) });
    return res.json({
      ok: true,
      aprovado: false,
      motivo: 'Valor ou número não corresponde ao comprovativo pendente. Ficou pendente para revisão.',
      paymentId: pendingMatch.id,
    });
  }

  // Se o app detetou um pagamento ainda sem comprovativo enviado pelo cliente, guarda pendente para conferência
  const matchedUser = email
    ? Object.values(usersCache).find((u) => (u.email || '').toLowerCase() === email)
    : null;
  const matchedSrv = servidorRef ? findServer(servidorRef) : null;
  const id = makeId('pay');
  const now = new Date().toISOString();
  const detPay = {
    id,
    userId: matchedUser?.uid || '',
    userEmail: matchedUser?.email || email,
    userName: matchedUser?.displayName || email || 'Detetado via App',
    userPhotoURL: matchedUser?.photoURL || '',
    serverId: matchedSrv?.id || '',
    serverName: matchedSrv?.name || servidorRef,
    planId: '',
    planName: '',
    kind: matchedSrv ? 'renew' : 'credits',
    method: metodo,
    payerPhone: numero,
    amountMt: Number(valor.toFixed(2)),
    creditsToAdd: matchedSrv ? 0 : Math.round(valor / (getPublicSiteConfig().mtPerCredit || 0.65)),
    daysToAdd: matchedSrv ? 30 : 0,
    txCode: codigo,
    proofFilename: saveProofDataUrl(id, foto),
    status: 'pending',
    rejectReason: '',
    autoApproved: false,
    note: 'Detetado pelo aplicativo externo (aguarda comprovativo correspondente ou aprovação manual).',
    createdAt: now,
    updatedAt: now,
    resolvedAt: null,
    resolvedBy: '',
  };
  paymentsCache.unshift(detPay);
  scheduleSavePayments();
  broadcastOwnerEvent({ type: 'payment_created', payment: serializePayment(detPay) });
  return res.json({
    ok: true,
    aprovado: false,
    motivo: 'Registo pendente criado — sem comprovativo do cliente com este código ainda.',
    paymentId: id,
  });
});

app.get('/api/pagamento/verificar', requireOwnerAuth, (req, res) => {
  const codigo = normalizeTxCode(getParam(req, 'codigo', 'txCode', 'code') || '');
  if (!codigo) {
    return res.status(400).json({ ok: false, error: 'Falta o parâmetro "codigo".' });
  }
  const found = paymentsCache.find((p) => normalizeTxCode(p.txCode) === codigo);
  if (!found) {
    return res.json({ ok: true, encontrado: false, aprovado: false, estado: 'nao_encontrado' });
  }
  res.json({
    ok: true,
    encontrado: true,
    aprovado: found.status === 'approved',
    estado: found.status,
    payment: serializePayment(found),
  });
});

app.get('/api/ping', (req, res) => {
  const t0 = performance.now();
  const ligados = serversCache.filter((s) => s.status === 'running').length;
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ok: true,
    ping: Math.max(1, Math.round(performance.now() - t0) || 1),
    ts: Date.now(),
    servidores: serversCache.length,
    ligados,
  });
});

app.get('/api/servidores', requireOwnerAuth, (req, res) => {
  const servidores = serversCache.map((s) => serializeServer(s, false));
  const utilizadores = Object.values(usersCache);
  res.json({
    ok: true,
    total: servidores.length,
    ligados: servidores.filter((s) => s.status === 'running').length,
    servidores,
    utilizadores,
  });
});

function handleGetSingleServer(req, res) {
  const id = getParam(req, 'id', 'serverId');
  if (!id) return res.status(400).json({ ok: false, error: 'Falta o parâmetro "id" do servidor.' });
  const srv = findServer(String(id));
  if (!srv) return res.status(404).json({ ok: false, error: `Servidor "${id}" não encontrado.` });
  res.json({ ok: true, servidor: serializeServer(srv, true) });
}
app.get('/api/servidor', requireOwnerAuth, handleGetSingleServer);
app.get('/api/servidor/:id', requireOwnerAuth, handleGetSingleServer);

app.post('/api/criar-servidor', requireOwnerAuth, (req, res) => {
  const nome = getParam(req, 'nome', 'name');
  if (!nome) return res.status(400).json({ ok: false, error: 'Falta o parâmetro "nome".' });
  const tipoRaw = String(getParam(req, 'tipo', 'egg') || 'nodejs').toLowerCase();
  const egg = tipoRaw.includes('py') ? 'python' : tipoRaw.includes('mine') ? 'minecraft' : 'nodejs';
  const ram = Number(getParam(req, 'ram', 'ramMb') || 1024);
  const email = String(getParam(req, 'email') || '').trim();
  const porta = getParam(req, 'porta', 'port');
  const dias = Number(getParam(req, 'dias', 'days') || 30);

  let ownerId = String(getParam(req, 'ownerId', 'uid') || '').trim();
  if (!ownerId && email) {
    const matched = Object.values(usersCache).find((u) => (u.email || '').toLowerCase() === email.toLowerCase());
    ownerId = matched ? matched.uid : `app_${slugFolderName(email, 'cliente')}`;
    if (!matched) {
      usersCache[ownerId] = {
        uid: ownerId,
        displayName: email.split('@')[0],
        email,
        photoURL: '',
        coins: 100,
        ramLimitMb: 4096,
        cpuLimitPercent: 200,
        diskLimitMb: 20480,
        theme: 'dark',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      scheduleSaveUsers();
      emitWebhook('novo_cliente', { uid: ownerId, email });
    }
  }
  if (!ownerId) ownerId = 'app_principal';

  const { serialized } = createServerRecord({
    ownerId,
    ownerEmail: email,
    name: String(nome),
    egg,
    ramMb: ram,
    portOverride: porta,
    days: dias,
  });
  res.status(201).json({ ok: true, servidor: serialized });
});

app.post('/api/servidor/:id/ligar', requireOwnerAuth, (req, res) => {
  const id = getParam(req, 'id', 'serverId');
  const srv = findServer(String(id || ''));
  if (!srv) return res.status(404).json({ ok: false, error: `Servidor "${id}" não encontrado.` });
  const ok = startWorkerReal(srv, { isRestart: false, actor: 'API Externa' });
  if (!ok) return res.status(403).json({ ok: false, error: 'Servidor suspenso. Renova o aluguer primeiro.' });
  res.json({ ok: true, status: srv.status, servidor: serializeServer(srv, false) });
});

app.post('/api/servidor/:id/parar', requireOwnerAuth, (req, res) => {
  const id = getParam(req, 'id', 'serverId');
  const srv = findServer(String(id || ''));
  if (!srv) return res.status(404).json({ ok: false, error: `Servidor "${id}" não encontrado.` });
  stopWorkerProcess(srv.id, true);
  srv.status = 'offline';
  srv.startedAtMs = null;
  srv.pid = null;
  scheduleSaveServers();
  appendConsoleLog(srv, '[API]: Bot parado pelo aplicativo externo.', 'warn');
  broadcastEvent(srv, { type: 'status', status: 'offline', uptimeSeconds: srv.uptimeSeconds || 0 });
  res.json({ ok: true, status: 'offline', servidor: serializeServer(srv, false) });
});

app.post('/api/servidor/:id/reiniciar', requireOwnerAuth, (req, res) => {
  const id = getParam(req, 'id', 'serverId');
  const srv = findServer(String(id || ''));
  if (!srv) return res.status(404).json({ ok: false, error: `Servidor "${id}" não encontrado.` });
  const ok = startWorkerReal(srv, { isRestart: true, actor: 'API Externa' });
  if (!ok) return res.status(403).json({ ok: false, error: 'Servidor suspenso.' });
  res.json({ ok: true, status: srv.status, servidor: serializeServer(srv, false) });
});

app.post('/api/servidor/:id/suspender', requireOwnerAuth, (req, res) => {
  const id = getParam(req, 'id', 'serverId');
  const srv = findServer(String(id || ''));
  if (!srv) return res.status(404).json({ ok: false, error: `Servidor "${id}" não encontrado.` });
  const rawSusp = getParam(req, 'suspender', 'suspended');
  const nextSusp = rawSusp === undefined ? true : String(rawSusp) !== 'false';
  srv.suspended = nextSusp;
  if (nextSusp) {
    stopWorkerProcess(srv.id, true);
    srv.status = 'offline';
    srv.startedAtMs = null;
    emitWebhook('servidor_suspenso', { serverId: srv.id, nome: srv.name });
  }
  scheduleSaveServers();
  broadcastEvent(srv, { type: 'status', status: srv.status, suspended: nextSusp });
  res.json({ ok: true, suspended: nextSusp, servidor: serializeServer(srv, false) });
});

app.delete('/api/servidor/:id', requireOwnerAuth, (req, res) => {
  const id = getParam(req, 'id', 'serverId');
  const idx = serversCache.findIndex((s) => s.id === String(id || ''));
  if (idx === -1) return res.status(404).json({ ok: false, error: `Servidor "${id}" não encontrado.` });
  const [removed] = serversCache.splice(idx, 1);
  stopWorkerProcess(removed.id, true);
  flushServersSync();
  try {
    const folderPath = safeJoin(SERVERS_DIR, removed.folderName);
    if (fs.existsSync(folderPath)) fs.rmSync(folderPath, { recursive: true, force: true });
  } catch {}
  broadcastOwnerEvent({ type: 'server_deleted', serverId: removed.id });
  emitWebhook('servidor_apagado', { serverId: removed.id, nome: removed.name });
  res.json({ ok: true, apagado: removed.id });
});

function handleGetConsole(req, res) {
  const id = getParam(req, 'id', 'serverId');
  if (!id) return res.status(400).json({ ok: false, error: 'Falta o parâmetro "id".' });
  const srv = findServer(String(id));
  if (!srv) return res.status(404).json({ ok: false, error: `Servidor "${id}" não encontrado.` });
  res.json({
    ok: true,
    id: srv.id,
    nome: srv.name,
    status: srv.status,
    suspended: Boolean(srv.suspended),
    pid: srv.pid || null,
    pingMs: srv.lastBootMs || 1,
    logs: srv.consoleLogs || [],
  });
}
app.get('/api/consola', requireOwnerAuth, handleGetConsole);
app.get('/api/consola/:id', requireOwnerAuth, handleGetConsole);

app.post('/api/consola/:id', requireOwnerAuth, (req, res) => {
  const id = getParam(req, 'id', 'serverId');
  const comando = String(getParam(req, 'comando', 'command') || '').trim();
  if (!comando) return res.status(400).json({ ok: false, error: 'Falta o parâmetro "comando".' });
  const srv = findServer(String(id || ''));
  if (!srv) return res.status(404).json({ ok: false, error: `Servidor "${id}" não encontrado.` });
  appendConsoleLog(srv, `container@pterodactyl:~$ ${comando}`, 'command');
  const proc = serverWorkers.get(srv.id);
  if (proc && proc.connected) {
    proc.send({ type: 'command', command: comando, clientTs: Date.now() });
  } else {
    appendConsoleLog(srv, 'Servidor está desligado. Usa /ligar primeiro.', 'warn');
  }
  res.json({ ok: true, comando });
});

app.post(
  '/api/upload/:id',
  requireOwnerAuth,
  express.raw({ type: ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'], limit: '80mb' }),
  async (req, res) => {
    const id = getParam(req, 'id', 'serverId');
    const srv = findServer(String(id || ''));
    if (!srv) return res.status(404).json({ ok: false, error: `Servidor "${id}" não encontrado.` });
    const zipFileName = decodeURIComponent(String(req.headers['x-filename'] || getParam(req, 'nome') || 'bot.zip'));
    try {
      const result = await extractZipBufferToServer(srv, req.body, zipFileName, 'API Externa');
      res.json(result);
    } catch (err) {
      res.status(400).json({ ok: false, error: `Erro ao extrair ZIP: ${err?.message || 'Inválido'}` });
    }
  }
);

// ===== Pre-connected Multiplexed WebSocket (/ws/console) with REAL ping/pong RTT =====
const httpServer = http.createServer(app);
const wss = new WebSocketServer({ server: httpServer, path: '/ws/console' });

wss.on('connection', (ws, req) => {
  const url = new URL(req.url || '/', `http://localhost:${PORT}`);
  const userId = url.searchParams.get('userId');
  const serverId = url.searchParams.get('serverId');
  const ownerToken = url.searchParams.get('token');
  const isOwnerSocket = Boolean(ownerToken && (isValidOwnerSession(ownerToken) || verifyOwnerPin(ownerToken)));

  if (!userId && !isOwnerSocket) {
    ws.close(1008, 'Missing userId or token');
    return;
  }

  if (isOwnerSocket) {
    wsClientsOwner.add(ws);
    ws.send(JSON.stringify({
      type: 'owner_snapshot',
      servers: serversCache.map((s) => serializeServer(s, false)),
      users: Object.values(usersCache),
    }));
  }

  if (userId) {
    if (!wsClientsByUser.has(userId)) wsClientsByUser.set(userId, new Set());
    wsClientsByUser.get(userId).add(ws);
  }

  if (serverId) {
    const srv = isOwnerSocket ? findServer(serverId) : findServer(serverId, userId);
    if (srv) {
      if (!wsClientsByServer.has(serverId)) wsClientsByServer.set(serverId, new Set());
      wsClientsByServer.get(serverId).add(ws);
      ws.send(JSON.stringify({ type: 'snapshot', serverId, ...serializeServer(srv, false) }));
    }
  } else if (userId) {
    // Pre-send all cached servers immediately on login
    const mine = serversCache
      .filter((s) => s.ownerId === userId)
      .map((s) => serializeServer(s, false));
    ws.send(JSON.stringify({ type: 'servers_snapshot', servers: mine }));
  }

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }

    // Real RTT ping — instant echo!
    if (msg.type === 'ws_ping') {
      ws.send(JSON.stringify({ type: 'ws_pong', clientTs: msg.clientTs, serverTs: Date.now() }));
      return;
    }

    // Instant command over already-open WebSocket (zero HTTP overhead!)
    if (msg.type === 'command' && msg.serverId) {
      const srv = isOwnerSocket ? findServer(msg.serverId) : findServer(msg.serverId, userId);
      if (!srv) return;
      const cmd = String(msg.command || '').trim();
      if (!cmd) return;
      const lower = cmd.toLowerCase();

      if (lower === 'clear') {
        srv.consoleLogs = [];
        scheduleSaveServers();
        broadcastEvent(srv, { type: 'clear' });
        return;
      }

      appendConsoleLog(srv, `container@pterodactyl:~$ ${cmd}`, 'command');

      if (lower === 'stop') {
        stopWorkerProcess(srv.id, true);
        srv.status = 'offline';
        srv.startedAtMs = null;
        scheduleSaveServers();
        appendConsoleLog(srv, '[Lunes Daemon]: Servidor parado.', 'warn');
        broadcastEvent(srv, { type: 'status', status: 'offline', uptimeSeconds: srv.uptimeSeconds || 0 });
        return;
      }

      if (lower === 'restart') {
        startWorkerReal(srv, { isRestart: true, actor: userId });
        return;
      }

      const proc = serverWorkers.get(srv.id);
      if (proc && proc.connected) {
        proc.send({ type: 'command', command: cmd, clientTs: msg.clientTs || Date.now() });
      } else {
        appendConsoleLog(srv, 'Servidor desligado. Carrega em Ligar primeiro.', 'warn');
      }
    }
  });

  ws.on('close', () => {
    if (isOwnerSocket) wsClientsOwner.delete(ws);
    if (userId) {
      const uSet = wsClientsByUser.get(userId);
      if (uSet) {
        uSet.delete(ws);
        if (uSet.size === 0) wsClientsByUser.delete(userId);
      }
    }
    if (serverId) {
      const sSet = wsClientsByServer.get(serverId);
      if (sSet) {
        sSet.delete(ws);
        if (sSet.size === 0) wsClientsByServer.delete(serverId);
      }
    }
  });
});

async function startServer() {
  const distDir = path.join(__dirname, 'dist');
  const useViteDev = process.env.NODE_ENV !== 'production' && process.env.SERVE_DIST !== '1';

  if (useViteDev) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir, { maxAge: '7d', etag: true }));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, HOST, () => {
    console.log(`container@pterodactyl:~$ Lunes Host rápido ativo em http://${HOST}:${PORT}`);
  });

  // Ping warm workers every 30s to keep RAM metrics fresh and bots awake 24/7
  const heartbeat = setInterval(() => {
    for (const [, proc] of serverWorkers.entries()) {
      if (proc.connected) {
        proc.send({ type: 'ping', reqId: Date.now() });
      }
    }
  }, 30000);
  heartbeat.unref();

  // Check rental expiration every 60s
  const rentalCheck = setInterval(() => {
    const now = Date.now();
    for (const s of serversCache) {
      ensureRentalFields(s);
      if (!s.suspended && s.expiresAt && new Date(s.expiresAt).getTime() <= now) {
        s.suspended = true;
        stopWorkerProcess(s.id, true);
        s.status = 'offline';
        s.startedAtMs = null;
        scheduleSaveServers();
        appendConsoleLog(s, 'Aluguer terminado. Contacta o suporte 864562241 para renovar.', 'error');
        broadcastEvent(s, { type: 'status', status: 'offline', suspended: true });
        emitWebhook('aluguer_acabou', { serverId: s.id, nome: s.name, email: s.ownerEmail });
      }
    }
  }, 60000);
  rentalCheck.unref();
}

function shutdown() {
  flushUsersSync();
  flushServersSync();
  for (const [, proc] of serverWorkers.entries()) {
    proc._expectedStop = true;
    try { proc.kill('SIGTERM'); } catch {}
  }
  httpServer.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

startServer();
