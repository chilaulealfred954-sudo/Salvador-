const CACHE_USER_KEY = 'lunes_host_user_v2';
const CACHE_SERVERS_PREFIX = 'lunes_host_servers_v2_';

export const EGG_PRESETS = {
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

export function getCachedProfile() {
  try {
    const raw = localStorage.getItem(CACHE_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setCachedProfile(profile) {
  try {
    if (profile) localStorage.setItem(CACHE_USER_KEY, JSON.stringify(profile));
  } catch {}
}

export function clearCachedActiveSessionOnly() {
  try {
    localStorage.removeItem(CACHE_USER_KEY);
  } catch {}
}

export function getCachedServers(uid) {
  if (!uid) return [];
  try {
    const raw = localStorage.getItem(CACHE_SERVERS_PREFIX + uid);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function setCachedServers(uid, servers) {
  if (!uid) return;
  try {
    localStorage.setItem(CACHE_SERVERS_PREFIX + uid, JSON.stringify(servers || []));
  } catch {}
}

async function apiRequest(url, { method = 'GET', uid, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (uid) headers['x-user-id'] = uid;
  const res = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Erro HTTP ${res.status}`);
  }
  return data;
}

export async function syncUserProfile(user) {
  const profile = await apiRequest('/api/users/sync', {
    method: 'POST',
    uid: user.uid,
    body: {
      uid: user.uid,
      displayName: user.displayName || user.email?.split('@')[0] || 'Utilizador',
      email: user.email || '',
      photoURL: user.photoURL || '',
    },
  });
  setCachedProfile(profile);
  return profile;
}

export async function updateUserTheme(uid, theme) {
  if (!uid) return;
  const updated = await apiRequest(`/api/users/${encodeURIComponent(uid)}/theme`, {
    method: 'PATCH',
    uid,
    body: { theme },
  }).catch(() => null);
  if (updated) setCachedProfile(updated);
}

export async function fetchServers(uid) {
  const list = await apiRequest('/api/servers', { uid });
  setCachedServers(uid, list);
  return list;
}

export async function fetchServerById(uid, serverId) {
  return apiRequest(`/api/servers/${encodeURIComponent(serverId)}`, { uid });
}

export async function createServer(uid, payload) {
  const srv = await apiRequest('/api/servers', {
    method: 'POST',
    uid,
    body: payload,
  });
  const cached = getCachedServers(uid);
  setCachedServers(uid, [srv, ...cached.filter((s) => s.id !== srv.id)]);
  return srv;
}

export async function sendPowerAction(uid, serverId, action, actorEmail) {
  return apiRequest(`/api/servers/${encodeURIComponent(serverId)}/power`, {
    method: 'POST',
    uid,
    body: { action, actorEmail },
  });
}

export async function sendConsoleCommand(uid, serverId, command, actorEmail) {
  return apiRequest(`/api/servers/${encodeURIComponent(serverId)}/command`, {
    method: 'POST',
    uid,
    body: { command, actorEmail, clientTs: Date.now() },
  });
}

export async function updateServer(uid, serverId, patch) {
  return apiRequest(`/api/servers/${encodeURIComponent(serverId)}`, {
    method: 'PATCH',
    uid,
    body: patch,
  });
}

export async function reinstallServerApi(uid, serverId, actorEmail) {
  return apiRequest(`/api/servers/${encodeURIComponent(serverId)}/reinstall`, {
    method: 'POST',
    uid,
    body: { actorEmail },
  });
}

export async function deleteServerApi(uid, serverId) {
  const res = await apiRequest(`/api/servers/${encodeURIComponent(serverId)}`, {
    method: 'DELETE',
    uid,
  });
  const cached = getCachedServers(uid);
  setCachedServers(uid, cached.filter((s) => s.id !== serverId));
  return res;
}

export async function fetchServerFiles(uid, serverId) {
  return apiRequest(`/api/servers/${encodeURIComponent(serverId)}/files`, { uid });
}

export async function fetchFileContent(uid, serverId, name) {
  return apiRequest(
    `/api/servers/${encodeURIComponent(serverId)}/file-content?name=${encodeURIComponent(name)}`,
    { uid }
  );
}

export async function saveServerFile(uid, serverId, payload) {
  return apiRequest(`/api/servers/${encodeURIComponent(serverId)}/files`, {
    method: 'POST',
    uid,
    body: payload,
  });
}

export async function deleteServerFileApi(uid, serverId, name) {
  return apiRequest(
    `/api/servers/${encodeURIComponent(serverId)}/files?name=${encodeURIComponent(name)}`,
    { method: 'DELETE', uid }
  );
}

// Raw binary ZIP upload with real byte-level progress bar (0% -> 50% -> 100%)
export function uploadZipWithProgress(uid, serverId, file, actorEmail, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/servers/${encodeURIComponent(serverId)}/upload-zip`);
    xhr.setRequestHeader('x-user-id', uid);
    xhr.setRequestHeader('x-actor-email', actorEmail || uid);
    xhr.setRequestHeader('x-filename', encodeURIComponent(file.name || 'bot.zip'));
    xhr.setRequestHeader('Content-Type', 'application/zip');

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && typeof onProgress === 'function') {
        const pct = Math.min(100, Math.round((ev.loaded / ev.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText || '{}');
      } catch {
        data = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data);
      } else {
        reject(new Error(data?.error || `Erro ao enviar ZIP (HTTP ${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Falha de rede ao enviar o ficheiro ZIP.'));
    };

    xhr.send(file);
  });
}

export async function addSubItem(uid, serverId, subKey, payload) {
  return apiRequest(`/api/servers/${encodeURIComponent(serverId)}/${subKey}`, {
    method: 'POST',
    uid,
    body: payload,
  });
}

export async function patchSubItem(uid, serverId, subKey, itemId, payload) {
  return apiRequest(
    `/api/servers/${encodeURIComponent(serverId)}/${subKey}/${encodeURIComponent(itemId)}`,
    { method: 'PATCH', uid, body: payload }
  );
}

export async function deleteSubItem(uid, serverId, subKey, itemId) {
  return apiRequest(
    `/api/servers/${encodeURIComponent(serverId)}/${subKey}/${encodeURIComponent(itemId)}`,
    { method: 'DELETE', uid }
  );
}

export function openUserWebSocket(userId, onMessage, onOpen) {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${proto}//${window.location.host}/ws/console?userId=${encodeURIComponent(userId)}`;
  const ws = new WebSocket(wsUrl);
  ws.onopen = () => {
    if (typeof onOpen === 'function') onOpen(ws);
  };
  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      onMessage(data);
    } catch {}
  };
  return ws;
}

export async function measureHttpPingMs() {
  const t0 = performance.now();
  try {
    await fetch('/ping', { cache: 'no-store' });
    return Math.max(1, Math.round(performance.now() - t0));
  } catch {
    return null;
  }
}

// ===== Painel do Dono API (token fica APENAS em memória JS/React, nunca em localStorage!) =====
async function ownerRequest(url, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Erro HTTP ${res.status}`);
  return data;
}

export function getOwnerStatus(token) {
  return ownerRequest('/api/owner/status', { token });
}

export function setupOwnerPin(pin) {
  return ownerRequest('/api/owner/setup', { method: 'POST', body: { pin } });
}

export function loginOwnerPin(pin) {
  return ownerRequest('/api/owner/login', { method: 'POST', body: { pin } });
}

export function logoutOwnerSession(token) {
  return ownerRequest('/api/owner/logout', { method: 'POST', token }).catch(() => {});
}

export function fetchOwnerOverview(token) {
  return ownerRequest('/api/owner/overview', { token });
}

export function saveOwnerConfig(token, patch) {
  return ownerRequest('/api/owner/config', { method: 'PATCH', token, body: patch });
}

export function testOwnerConnection(token, url) {
  return ownerRequest('/api/owner/test-connection', { method: 'POST', token, body: { url } });
}

export function grantOwnerUser(token, uid, patch) {
  return ownerRequest(`/api/owner/users/${encodeURIComponent(uid)}/grant`, {
    method: 'POST',
    token,
    body: patch,
  });
}

export function ownerRentalAction(token, serverId, payload) {
  return ownerRequest(`/api/owner/servers/${encodeURIComponent(serverId)}/rental`, {
    method: 'POST',
    token,
    body: payload,
  });
}

export function ownerDeleteServer(token, serverId) {
  return ownerRequest(`/api/owner/servers/${encodeURIComponent(serverId)}`, {
    method: 'DELETE',
    token,
  });
}

export function ownerListFiles(token, serverId) {
  return ownerRequest(`/api/owner/servers/${encodeURIComponent(serverId)}/files`, { token });
}

export function ownerReadFile(token, serverId, name) {
  return ownerRequest(
    `/api/owner/servers/${encodeURIComponent(serverId)}/file-content?name=${encodeURIComponent(name)}`,
    { token }
  );
}

export function ownerSaveFile(token, serverId, payload) {
  return ownerRequest(`/api/owner/servers/${encodeURIComponent(serverId)}/files`, {
    method: 'POST',
    token,
    body: payload,
  });
}

export function ownerDeleteFile(token, serverId, name) {
  return ownerRequest(
    `/api/owner/servers/${encodeURIComponent(serverId)}/files?name=${encodeURIComponent(name)}`,
    { method: 'DELETE', token }
  );
}

export async function ownerDownloadBlob(token, url, fallbackFilename) {
  const res = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error(`Erro ao descarregar (HTTP ${res.status}).`);
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objUrl;
  a.download = fallbackFilename;
  a.click();
  URL.revokeObjectURL(objUrl);
}

export function ownerUploadZip(token, serverId, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/owner/servers/${encodeURIComponent(serverId)}/upload-zip`);
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('x-filename', encodeURIComponent(file.name || 'bot.zip'));
    xhr.setRequestHeader('Content-Type', 'application/zip');
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && typeof onProgress === 'function') {
        onProgress(Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
      }
    };
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText || '{}'); } catch {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(new Error(data?.error || `Erro ao enviar ZIP (HTTP ${xhr.status}).`));
    };
    xhr.onerror = () => reject(new Error('Falha de rede ao enviar ZIP.'));
    xhr.send(file);
  });
}

export function ownerFetchConsole(token, serverId) {
  return ownerRequest(`/api/owner/servers/${encodeURIComponent(serverId)}/console`, { token });
}

export function ownerSendCommand(token, serverId, command) {
  return ownerRequest(`/api/owner/servers/${encodeURIComponent(serverId)}/command`, {
    method: 'POST',
    token,
    body: { command },
  });
}

export function openOwnerWebSocket(token, onMessage) {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const ws = new WebSocket(`${proto}//${window.location.host}/ws/console?token=${encodeURIComponent(token)}`);
  ws.onmessage = (event) => {
    try {
      onMessage(JSON.parse(event.data));
    } catch {}
  };
  return ws;
}

export const PLAN_LIST = [
  { id: 'gratis', name: 'Grátis', priceCredits: 0, ramMb: 128, diskMb: 512, cpuLimit: 15, databasesLimit: 0, backupsLimit: 0 },
  { id: 'ls-0.5', name: 'Ls 0.5', priceCredits: 50, ramMb: 512, diskMb: 3000, cpuLimit: 100, databasesLimit: 1, backupsLimit: 1 },
  { id: 'ls-1.0', name: 'Ls 1.0', priceCredits: 100, ramMb: 1024, diskMb: 5120, cpuLimit: 150, databasesLimit: 2, backupsLimit: 2 },
  { id: 'ls-2.0', name: 'Ls 2.0', priceCredits: 200, ramMb: 2048, diskMb: 10240, cpuLimit: 200, databasesLimit: 3, backupsLimit: 3 },
  { id: 'ls-4.0', name: 'Ls 4.0', priceCredits: 400, ramMb: 4096, diskMb: 20480, cpuLimit: 300, databasesLimit: 5, backupsLimit: 5 },
];

export function serverFileAction(uid, serverId, payload) {
  return apiRequest(`/api/servers/${encodeURIComponent(serverId)}/file-action`, {
    method: 'POST',
    uid,
    body: payload,
  });
}

export function changeServerPlan(uid, serverId, planId, actorEmail) {
  return apiRequest(`/api/servers/${encodeURIComponent(serverId)}/change-plan`, {
    method: 'POST',
    uid,
    body: { planId, actorEmail },
  });
}

export function transferServerNode(uid, serverId, actorEmail) {
  return apiRequest(`/api/servers/${encodeURIComponent(serverId)}/transfer-node`, {
    method: 'POST',
    uid,
    body: { actorEmail },
  });
}

export function purchaseCreditsApi(uid, payload) {
  return apiRequest(`/api/users/${encodeURIComponent(uid)}/credits`, {
    method: 'POST',
    uid,
    body: payload,
  });
}

export function deleteAccountApi(uid) {
  return apiRequest(`/api/users/${encodeURIComponent(uid)}`, {
    method: 'DELETE',
    uid,
  });
}

export const DEFAULT_SITE_CONFIG = {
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
  plans: PLAN_LIST.map((p) => ({
    ...p,
    priceMt: p.id === 'gratis' ? 0 : Math.round(p.priceCredits * 0.65),
  })),
};

export function fetchSiteConfig() {
  return apiRequest('/api/site-config');
}

export function fetchMyPayments(uid) {
  return apiRequest('/api/payments/mine', { uid });
}

export function submitPaymentProof(uid, payload) {
  return apiRequest('/api/payments/submit', {
    method: 'POST',
    uid,
    body: payload,
  });
}

export function ownerFetchPayments(token) {
  return ownerRequest('/api/owner/payments', { token });
}

export function ownerApprovePayment(token, paymentId) {
  return ownerRequest(`/api/owner/payments/${encodeURIComponent(paymentId)}/approve`, {
    method: 'POST',
    token,
  });
}

export function ownerRejectPayment(token, paymentId, reason) {
  return ownerRequest(`/api/owner/payments/${encodeURIComponent(paymentId)}/reject`, {
    method: 'POST',
    token,
    body: { reason },
  });
}

export function ownerTestDetector(token) {
  return ownerRequest('/api/owner/payments/test-detector', {
    method: 'POST',
    token,
  });
}

export function ownerSaveSiteConfig(token, siteConfig) {
  return ownerRequest('/api/owner/site-config', {
    method: 'PATCH',
    token,
    body: siteConfig,
  });
}

export function ownerSuspendUser(token, uid, suspended) {
  return ownerRequest(`/api/owner/users/${encodeURIComponent(uid)}/suspend`, {
    method: 'POST',
    token,
    body: { suspended },
  });
}

export function ownerChangePin(token, newPin) {
  return ownerRequest('/api/owner/change-pin', {
    method: 'POST',
    token,
    body: { newPin },
  });
}


