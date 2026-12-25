import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ShieldCheck,
  Users,
  Server,
  Link2,
  ArrowLeft,
  LogOut,
  Play,
  RotateCw,
  Square,
  Ban,
  CheckCircle2,
  Trash2,
  Folder,
  FileText,
  Download,
  Upload,
  Terminal,
  Copy,
  Check,
  Coins,
  MemoryStick,
  Plus,
  X,
  Save,
  Wifi,
  RefreshCw,
  Send,
  LayoutDashboard,
  CalendarClock,
  Receipt,
  Palette,
  Settings,
  XCircle,
  Eye,
  AlertTriangle,
} from 'lucide-react';
import {
  DEFAULT_SITE_CONFIG,
  getOwnerStatus,
  setupOwnerPin,
  loginOwnerPin,
  logoutOwnerSession,
  fetchOwnerOverview,
  saveOwnerConfig,
  ownerSaveSiteConfig,
  ownerApprovePayment,
  ownerRejectPayment,
  ownerTestDetector,
  ownerSuspendUser,
  ownerChangePin,
  testOwnerConnection,
  grantOwnerUser,
  ownerRentalAction,
  ownerDeleteServer,
  ownerListFiles,
  ownerReadFile,
  ownerSaveFile,
  ownerDeleteFile,
  ownerDownloadBlob,
  ownerUploadZip,
  ownerFetchConsole,
  ownerSendCommand,
  openOwnerWebSocket,
} from '../services/hostApi.js';
import { LunesLogo } from './Icons.jsx';

function formatRam(mb) {
  const n = Number(mb) || 0;
  return n >= 1024 ? `${(n / 1024).toFixed(n % 1024 === 0 ? 0 : 1)} GB` : `${n} MB`;
}

function CopyText({ label, value }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg bg-[#0A0A0A] border border-[#374151] px-3 py-2">
      <div className="min-w-0">
        {label && <p className="text-[10px] text-[#C7CEE6] mb-0.5">{label}</p>}
        <p className="font-mono text-xs text-[#22C55E] truncate">{value}</p>
      </div>
      <button
        type="button"
        onClick={() => {
          navigator.clipboard?.writeText(value).catch(() => {});
          setCopied(true);
          setTimeout(() => setCopied(false), 1400);
        }}
        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#2563EB] hover:bg-blue-700 text-white text-[11px] font-medium cursor-pointer"
      >
        {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
        {copied ? 'Copiado' : 'Copiar'}
      </button>
    </div>
  );
}

function ProofImage({ token, paymentId, className }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let active = true;
    let objUrl = '';
    fetch(`/api/owner/payments/${encodeURIComponent(paymentId)}/proof`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((r) => (r.ok ? r.blob() : null))
      .then((blob) => {
        if (!active || !blob) return;
        objUrl = URL.createObjectURL(blob);
        setSrc(objUrl);
      })
      .catch(() => {});
    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [token, paymentId]);

  if (!src) return <div className="text-[11px] text-[#C7CEE6] italic">Sem foto</div>;
  return <img src={src} alt="Comprovativo" className={className || 'w-20 h-20 object-cover rounded-lg border border-[#374151]'} />;
}

export default function OwnerPanel({ onBackHome, onSiteConfigUpdated }) {
  const [statusLoading, setStatusLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [usingEnv, setUsingEnv] = useState(false);
  const [token, setToken] = useState(''); // APENAS em memória React!
  const [pinInput, setPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [activeTab, setActiveTab] = useState('overview');
  const [kpis, setKpis] = useState({});
  const [users, setUsers] = useState([]);
  const [servers, setServers] = useState([]);
  const [payments, setPayments] = useState([]);
  const [siteForm, setSiteForm] = useState({ ...DEFAULT_SITE_CONFIG });
  const [savingSite, setSavingSite] = useState(false);

  const [webhookUrl, setWebhookUrl] = useState('');
  const [appServerUrl, setAppServerUrl] = useState('');
  const [webhookEnabled, setWebhookEnabled] = useState(true);
  const [lastWebhookStatus, setLastWebhookStatus] = useState(null);
  const [connResult, setConnResult] = useState(null);
  const [connTesting, setConnTesting] = useState(false);
  const [detectorResult, setDetectorResult] = useState(null);
  const [detectorTesting, setDetectorTesting] = useState(false);
  const [toast, setToast] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Pagamentos modais
  const [proofViewerId, setProofViewerId] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('Valor incorreto ou comprovativo inválido.');
  const [payFilter, setPayFilter] = useState('all');

  // Ficheiros Clientes tab
  const [fileTabSrvId, setFileTabSrvId] = useState('');
  const [fileModalSrv, setFileModalSrv] = useState(null);
  const [modalFiles, setModalFiles] = useState([]);
  const [editingFile, setEditingFile] = useState(null);
  const [editingContent, setEditingContent] = useState('');
  const [zipPct, setZipPct] = useState(null);
  const zipRef = useRef(null);

  // Consola modal
  const [consoleModalSrv, setConsoleModalSrv] = useState(null);
  const [consoleLogs, setConsoleLogs] = useState([]);
  const [consoleCmd, setConsoleCmd] = useState('');
  const consoleEndRef = useRef(null);

  // Alterar PIN
  const [newPin, setNewPin] = useState('');

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? '' : curr)), 2800);
  };

  useEffect(() => {
    getOwnerStatus('')
      .then((res) => {
        setConfigured(Boolean(res.configured));
        setUsingEnv(Boolean(res.usingEnv));
      })
      .catch(() => {})
      .finally(() => setStatusLoading(false));
  }, []);

  const loadOverview = useCallback(async (tok) => {
    const authTok = tok || token;
    if (!authTok) return;
    try {
      const data = await fetchOwnerOverview(authTok);
      setKpis(data.kpis || {});
      setUsers(data.users || []);
      setServers(data.servers || []);
      setPayments(data.payments || []);
      if (data.siteConfig) {
        setSiteForm({ ...DEFAULT_SITE_CONFIG, ...data.siteConfig });
      }
      setWebhookUrl(data.config?.webhookUrl || '');
      setAppServerUrl(data.config?.appServerUrl || '');
      setWebhookEnabled(data.config?.webhookEnabled !== false);
      setLastWebhookStatus(data.config?.lastWebhookStatus || null);
      setUsingEnv(Boolean(data.config?.usingEnv));
    } catch (err) {
      setAuthError(err?.message || 'Sessão expirada.');
      setToken('');
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    loadOverview(token);
    const ws = openOwnerWebSocket(token, (msg) => {
      if (msg.type === 'owner_snapshot') {
        if (Array.isArray(msg.servers)) setServers(msg.servers);
        if (Array.isArray(msg.users)) setUsers(msg.users);
        return;
      }
      if (msg.type === 'server_created' && msg.server) {
        setServers((prev) => [msg.server, ...prev.filter((s) => s.id !== msg.server.id)]);
        return;
      }
      if (msg.type === 'server_updated' && msg.server) {
        setServers((prev) => prev.map((s) => (s.id === msg.server.id ? { ...s, ...msg.server } : s)));
        return;
      }
      if (msg.type === 'server_deleted' && msg.serverId) {
        setServers((prev) => prev.filter((s) => s.id !== msg.serverId));
        return;
      }
      if (msg.type === 'user_updated' && msg.user) {
        setUsers((prev) => {
          const exists = prev.some((u) => u.uid === msg.user.uid);
          return exists ? prev.map((u) => (u.uid === msg.user.uid ? { ...u, ...msg.user } : u)) : [msg.user, ...prev];
        });
        return;
      }
      if ((msg.type === 'payment_created' || msg.type === 'payment_updated') && msg.payment) {
        setPayments((prev) => {
          const rest = prev.filter((p) => p.id !== msg.payment.id);
          return [msg.payment, ...rest].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        });
        if (msg.type === 'payment_created') notify(`Novo comprovativo: ${msg.payment.txCode} (${msg.payment.amountMt} MT)`);
        return;
      }
      if (msg.type === 'site_config_updated' && msg.siteConfig) {
        setSiteForm({ ...DEFAULT_SITE_CONFIG, ...msg.siteConfig });
        if (typeof onSiteConfigUpdated === 'function') onSiteConfigUpdated(msg.siteConfig);
        return;
      }
      if (msg.type === 'status' && msg.serverId) {
        setServers((prev) =>
          prev.map((s) =>
            s.id === msg.serverId ? { ...s, status: msg.status, suspended: msg.suspended ?? s.suspended } : s
          )
        );
      }
      if (msg.type === 'log' && msg.entry && msg.serverId) {
        setConsoleModalSrv((curr) => {
          if (curr?.id === msg.serverId) {
            setConsoleLogs((logs) => {
              if (logs.some((l) => l.id === msg.entry.id)) return logs;
              return [...logs.slice(-149), msg.entry];
            });
          }
          return curr;
        });
      }
      if (msg.type === 'files_updated' && Array.isArray(msg.files) && msg.serverId) {
        setFileModalSrv((curr) => {
          if (curr?.id === msg.serverId) setModalFiles(msg.files);
          return curr;
        });
      }
    });
    return () => {
      try { ws.close(); } catch {}
    };
  }, [token, loadOverview, onSiteConfigUpdated]);

  useEffect(() => {
    if (consoleModalSrv) {
      consoleEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [consoleLogs, consoleModalSrv]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    try {
      if (!configured) {
        if (pinInput.trim().length < 4) throw new Error('Define um PIN com pelo menos 4 caracteres.');
        if (pinInput !== confirmPinInput) throw new Error('Os dois PINs não coincidem.');
        const res = await setupOwnerPin(pinInput.trim());
        setConfigured(true);
        setToken(res.sessionToken);
        setPinInput('');
        setConfirmPinInput('');
      } else {
        const res = await loginOwnerPin(pinInput.trim());
        setToken(res.sessionToken);
        setPinInput('');
      }
    } catch (err) {
      setAuthError(err?.message || 'PIN inválido.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    await logoutOwnerSession(token);
    setToken('');
    setServers([]);
    setUsers([]);
    setPayments([]);
  };

  const handleRental = async (srvId, payload, label) => {
    try {
      const res = await ownerRentalAction(token, srvId, payload);
      if (res?.server) {
        setServers((prev) => prev.map((s) => (s.id === srvId ? res.server : s)));
      }
      notify(label || 'Atualizado!');
    } catch (err) {
      notify(err?.message || 'Erro na ação.');
    }
  };

  const handleGrantUser = async (uid, patch, label) => {
    try {
      const res = await grantOwnerUser(token, uid, patch);
      if (res?.user) setUsers((prev) => prev.map((u) => (u.uid === uid ? { ...u, ...res.user } : u)));
      notify(label);
    } catch (err) {
      notify(err?.message || 'Erro ao atualizar utilizador.');
    }
  };

  const handleSuspendUser = async (u) => {
    try {
      const next = !u.suspended;
      const res = await ownerSuspendUser(token, u.uid, next);
      if (res?.user) setUsers((prev) => prev.map((x) => (x.uid === u.uid ? { ...x, ...res.user } : x)));
      notify(next ? `Conta ${u.displayName} suspensa.` : `Conta ${u.displayName} reativada.`);
    } catch (err) {
      notify(err?.message || 'Erro ao suspender conta.');
    }
  };

  const openFilesModal = async (srv) => {
    setFileModalSrv(srv);
    setEditingFile(null);
    setModalFiles([]);
    try {
      const res = await ownerListFiles(token, srv.id);
      setModalFiles(res.files || []);
    } catch (err) {
      notify(err?.message || 'Erro ao abrir ficheiros.');
    }
  };

  const openConsoleModal = async (srv) => {
    setConsoleModalSrv(srv);
    setConsoleLogs(srv.consoleLogs || []);
    try {
      const res = await ownerFetchConsole(token, srv.id);
      setConsoleLogs(res.server?.consoleLogs || []);
    } catch (err) {
      notify(err?.message || 'Erro ao abrir consola.');
    }
  };

  const handleApprovePay = async (p) => {
    try {
      const res = await ownerApprovePayment(token, p.id);
      if (res?.payment) {
        setPayments((prev) => prev.map((x) => (x.id === p.id ? res.payment : x)));
      }
      if (res?.server) {
        setServers((prev) => prev.map((s) => (s.id === res.server.id ? res.server : s)));
      }
      notify(`Pagamento ${p.txCode} aprovado e ativado!`);
    } catch (err) {
      notify(err?.message || 'Erro ao aprovar pagamento.');
    }
  };

  const handleRejectPaySubmit = async (e) => {
    e.preventDefault();
    if (!rejectTarget) return;
    try {
      const res = await ownerRejectPayment(token, rejectTarget.id, rejectReason.trim() || 'Comprovativo inválido.');
      if (res?.payment) {
        setPayments((prev) => prev.map((x) => (x.id === rejectTarget.id ? res.payment : x)));
      }
      notify(`Comprovativo ${rejectTarget.txCode} recusado.`);
      setRejectTarget(null);
    } catch (err) {
      notify(err?.message || 'Erro ao recusar.');
    }
  };

  const handleSaveSiteConfig = async (e) => {
    e.preventDefault();
    setSavingSite(true);
    try {
      const res = await ownerSaveSiteConfig(token, siteForm);
      if (res?.siteConfig) {
        setSiteForm(res.siteConfig);
        if (typeof onSiteConfigUpdated === 'function') onSiteConfigUpdated(res.siteConfig);
      }
      notify('Site atualizado ao vivo para todos os clientes!');
    } catch (err) {
      notify(err?.message || 'Erro ao guardar alterações do site.');
    } finally {
      setSavingSite(false);
    }
  };

  const handleSaveApiConfig = async (e) => {
    e.preventDefault();
    try {
      const res = await saveOwnerConfig(token, { webhookUrl, appServerUrl, webhookEnabled });
      setLastWebhookStatus(res.config?.lastWebhookStatus || lastWebhookStatus);
      notify('Configuração da API e Webhook guardada!');
    } catch (err) {
      notify(err?.message || 'URL inválida.');
    }
  };

  const handleTestConnection = async () => {
    setConnTesting(true);
    setConnResult(null);
    try {
      const res = await testOwnerConnection(token, appServerUrl || webhookUrl);
      setConnResult(res);
    } catch (err) {
      setConnResult({ connected: false, message: err?.message || 'Desligado' });
    } finally {
      setConnTesting(false);
    }
  };

  const handleTestDetector = async () => {
    setDetectorTesting(true);
    setDetectorResult(null);
    try {
      const res = await ownerTestDetector(token);
      setDetectorResult(res);
    } catch (err) {
      setDetectorResult({ ok: false, message: err?.message || 'Falha ao testar detector.' });
    } finally {
      setDetectorTesting(false);
    }
  };

  const updatePlanField = (idx, field, value) => {
    setSiteForm((curr) => {
      const plans = [...(curr.plans || [])];
      plans[idx] = { ...plans[idx], [field]: value };
      return { ...curr, plans };
    });
  };

  const apiBaseUrl = `${window.location.origin}/api`;
  const detectorUrl = `${apiBaseUrl}/pagamento/detectar?token=SEU_PIN`;
  const verifyUrl = `${apiBaseUrl}/pagamento/verificar?codigo=XXXX&token=SEU_PIN`;
  const wsLiveUrl = `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws/console?token=SEU_PIN`;
  const pendingCount = payments.filter((p) => p.status === 'pending').length;
  const filteredPayments = payments.filter((p) => (payFilter === 'all' ? true : p.status === payFilter));
  const selectedFileTabSrv = servers.find((s) => s.id === fileTabSrvId) || servers[0] || null;

  // Ecrã PIN do Dono
  if (!token) {
    return (
      <div className="min-h-screen bg-[#0B1026] text-white flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-[#111827] border border-[#374151] p-7 space-y-6 shadow-2xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <LunesLogo className="w-8 h-8" />
              <div>
                <h1 className="font-display font-bold text-lg text-white">Painel do Dono</h1>
                <p className="text-xs text-[#C7CEE6]">Área reservada · /dono</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onBackHome}
              className="p-2 rounded-lg text-[#C7CEE6] hover:bg-[#1F2937] hover:text-white cursor-pointer"
              aria-label="Voltar"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>

          {statusLoading ? (
            <p className="text-xs text-[#C7CEE6]">A verificar acesso...</p>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              {!configured && (
                <div className="rounded-lg bg-[#FFD94D]/10 border border-[#FFD94D]/40 p-3 text-xs text-[#FFD94D] leading-relaxed">
                  Primeiro acesso: define o PIN do dono (fica encriptado no servidor). Também podes configurar <code className="font-mono">OWNER_PIN</code> nas Definições → Secrets.
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#C7CEE6] mb-1.5">
                  {configured ? 'PIN do Dono' : 'Novo PIN do Dono'}
                </label>
                <input
                  type="password"
                  required
                  autoFocus
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="•••••••••"
                  className="w-full px-4 py-3 rounded-lg bg-[#1F2937] border border-[#374151] text-white font-mono text-sm tracking-widest focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              {!configured && (
                <div>
                  <label className="block text-xs font-medium text-[#C7CEE6] mb-1.5">
                    Confirmar PIN
                  </label>
                  <input
                    type="password"
                    required
                    value={confirmPinInput}
                    onChange={(e) => setConfirmPinInput(e.target.value)}
                    placeholder="•••••••••"
                    className="w-full px-4 py-3 rounded-lg bg-[#1F2937] border border-[#374151] text-white font-mono text-sm tracking-widest focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              )}

              {authError && (
                <p className="text-xs text-red-300 bg-red-500/15 border border-red-500/30 rounded-lg px-3 py-2">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                <ShieldCheck className="w-4 h-4" />
                {authBusy ? 'A verificar...' : configured ? 'Entrar no Painel do Dono' : 'Guardar PIN e Entrar'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const TABS = [
    { id: 'overview', label: 'Resumo', Icon: LayoutDashboard },
    { id: 'users', label: `Utilizadores (${users.length})`, Icon: Users },
    { id: 'servers', label: `Servidores (${servers.length})`, Icon: Server },
    { id: 'rentals', label: 'Alugueres', Icon: CalendarClock },
    { id: 'payments', label: `Pagamentos${pendingCount ? ` (${pendingCount})` : ''}`, Icon: Receipt },
    { id: 'files', label: 'Ficheiros Clientes', Icon: Folder },
    { id: 'site', label: 'Editar Site', Icon: Palette },
    { id: 'api', label: 'API/Aplicativo', Icon: Link2 },
    { id: 'settings', label: 'Definições', Icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#1F2937] text-white pb-24">
      <header className="sticky top-0 z-30 bg-[#111827] border-b border-[#374151]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackHome}
              className="p-2 rounded-lg text-[#C7CEE6] hover:bg-[#1F2937] hover:text-white cursor-pointer"
              aria-label="Voltar ao site"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <ShieldCheck className="w-5 h-5 text-[#FFD94D] shrink-0" />
            <div className="min-w-0">
              <p className="font-display font-bold text-base truncate">Painel do Dono · {siteForm.siteName}</p>
              <p className="text-[11px] text-[#C7CEE6] hidden sm:block">Controlo total do site, pagamentos e clientes</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {siteForm.maintenanceMode && (
              <span className="hidden md:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFD94D]/20 text-[#FFD94D] text-[11px] font-bold">
                <AlertTriangle className="w-3.5 h-3.5" />
                Manutenção ON
              </span>
            )}
            <button
              type="button"
              onClick={() => loadOverview(token)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2A3446] border border-[#374151] text-xs font-medium hover:bg-[#374151] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Atualizar</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#C7CEE6] hover:bg-red-500/15 hover:text-[#DC2626] cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Bloquear</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {toast && (
          <div className="rounded-lg bg-[#22C55E]/15 border border-[#22C55E]/40 text-emerald-100 px-4 py-2.5 text-xs font-medium">
            {toast}
          </div>
        )}

        {/* Navegação com as 9 abas */}
        <div className="flex items-center gap-2 border-b border-[#374151] pb-2 overflow-x-auto">
          {TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer shrink-0 ${
                activeTab === id
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-[#2A3446] text-[#C7CEE6] hover:text-white border border-[#374151]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* ===== 1. RESUMO ===== */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { label: 'Utilizadores', value: kpis.totalUsers ?? users.length, color: 'text-white' },
                { label: 'Servidores', value: kpis.totalServers ?? servers.length, color: 'text-white' },
                { label: 'Bots Ligados', value: kpis.runningServers ?? servers.filter((s) => s.status === 'running').length, color: 'text-[#22C55E]' },
                { label: 'Suspensos', value: kpis.suspendedServers ?? servers.filter((s) => s.suspended).length, color: 'text-[#DC2626]' },
                { label: 'Pendentes', value: pendingCount, color: 'text-[#FFD94D]' },
                { label: 'Expiram ≤3d', value: kpis.expiringSoon ?? 0, color: 'text-[#FF8C42]' },
              ].map((card) => (
                <div key={card.label} className="rounded-xl bg-[#2A3446] border border-[#374151] p-4">
                  <p className="text-[11px] text-[#C7CEE6]">{card.label}</p>
                  <p className={`mt-1 font-display text-2xl font-bold tabular-nums ${card.color}`}>
                    {card.value}
                  </p>
                </div>
              ))}
            </section>

            {pendingCount > 0 && (
              <div className="rounded-xl bg-[#FFD94D]/15 border border-[#FFD94D]/50 p-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-semibold text-[#FFD94D]">
                  Tens {pendingCount} comprovativo(s) pendente(s) para aprovar!
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('payments')}
                  className="px-4 py-2 rounded-lg bg-[#FFD94D] text-[#0B1026] text-xs font-extrabold cursor-pointer"
                >
                  Abrir Pagamentos
                </button>
              </div>
            )}

            <div className="grid md:grid-cols-2 gap-4">
              <div className="rounded-xl bg-[#2A3446] border border-[#374151] p-5 space-y-3">
                <h3 className="font-display font-bold text-base">Atalhos de Pagamento</h3>
                <p className="text-xs text-[#C7CEE6]">Recebedor: <strong className="text-white">{siteForm.receiverName}</strong></p>
                <CopyText label="M-Pesa" value={siteForm.mpesaNumber} />
                <CopyText label="e-Mola" value={siteForm.emolaNumber} />
                <CopyText label="LINK DETECTOR (App externo)" value={detectorUrl} />
              </div>

              <div className="rounded-xl bg-[#2A3446] border border-[#374151] p-5 space-y-3">
                <h3 className="font-display font-bold text-base">Ações Rápidas</h3>
                <div className="grid grid-cols-2 gap-2.5">
                  <button type="button" onClick={() => setActiveTab('payments')} className="p-3 rounded-lg bg-[#1F2937] hover:bg-[#374151] border border-[#374151] text-left text-xs font-semibold cursor-pointer">
                    <Receipt className="w-4 h-4 text-[#FFD94D] mb-1" />
                    Aprovar Comprovativos
                  </button>
                  <button type="button" onClick={() => setActiveTab('site')} className="p-3 rounded-lg bg-[#1F2937] hover:bg-[#374151] border border-[#374151] text-left text-xs font-semibold cursor-pointer">
                    <Palette className="w-4 h-4 text-[#2563EB] mb-1" />
                    Editar Site Todo
                  </button>
                  <button type="button" onClick={() => setActiveTab('files')} className="p-3 rounded-lg bg-[#1F2937] hover:bg-[#374151] border border-[#374151] text-left text-xs font-semibold cursor-pointer">
                    <Folder className="w-4 h-4 text-[#22C55E] mb-1" />
                    Ficheiros Clientes
                  </button>
                  <button type="button" onClick={() => setActiveTab('api')} className="p-3 rounded-lg bg-[#1F2937] hover:bg-[#374151] border border-[#374151] text-left text-xs font-semibold cursor-pointer">
                    <Link2 className="w-4 h-4 text-[#FF8C42] mb-1" />
                    API & Detector
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ===== 2. UTILIZADORES ===== */}
        {activeTab === 'users' && (
          <div className="grid md:grid-cols-2 gap-4">
            {users.length === 0 ? (
              <div className="md:col-span-2 rounded-xl bg-[#2A3446] border border-[#374151] p-10 text-center text-sm text-[#C7CEE6]">
                Sem utilizadores registados ainda.
              </div>
            ) : (
              users.map((u) => (
                <div key={u.uid} className="rounded-xl bg-[#2A3446] border border-[#374151] p-5 flex flex-col justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    {u.photoURL ? (
                      <img src={u.photoURL} alt={u.displayName} referrerPolicy="no-referrer" className="w-12 h-12 rounded-full object-cover border border-[#FFD94D] shrink-0" />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-[#2563EB] flex items-center justify-center font-bold text-sm shrink-0">
                        {(u.displayName || u.email || 'U').slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="font-display font-bold text-white truncate">
                        {u.displayName}{' '}
                        {u.suspended && <span className="text-[11px] font-mono text-[#DC2626]">[SUSPENSO]</span>}
                      </p>
                      <p className="text-xs text-[#C7CEE6] truncate">{u.email || u.uid}</p>
                      <p className="text-xs font-mono text-[#FFD94D] tabular-nums mt-0.5">
                        {u.coins ?? 100} créditos · {formatRam(u.ramLimitMb ?? 4096)} RAM · {u.serversCount ?? 0} servidores
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-3 border-t border-[#374151]">
                    <button type="button" onClick={() => handleGrantUser(u.uid, { addCoins: 100 }, `+100 créditos para ${u.displayName}`)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FFD94D]/15 text-[#FFD94D] hover:bg-[#FFD94D]/25 text-xs font-medium cursor-pointer">
                      <Coins className="w-3.5 h-3.5" />+100 Créditos
                    </button>
                    <button type="button" onClick={() => handleGrantUser(u.uid, { addRamMb: 1024 }, `+1 GB RAM para ${u.displayName}`)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2563EB]/20 text-blue-300 hover:bg-[#2563EB]/30 text-xs font-medium cursor-pointer">
                      <MemoryStick className="w-3.5 h-3.5" />+1 GB RAM
                    </button>
                    <button type="button" onClick={() => handleSuspendUser(u)} className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${u.suspended ? 'bg-[#22C55E]/20 text-[#22C55E]' : 'bg-red-500/15 text-[#DC2626]'}`}>
                      <Ban className="w-3.5 h-3.5" />
                      {u.suspended ? 'Reativar Conta' : 'Suspender Conta'}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* ===== 3. SERVIDORES & 4. ALUGUERES ===== */}
        {(activeTab === 'servers' || activeTab === 'rentals') && (
          <div className="space-y-4">
            {servers.length === 0 ? (
              <div className="rounded-xl bg-[#2A3446] border border-[#374151] p-10 text-center text-sm text-[#C7CEE6]">
                Ainda não há servidores criados.
              </div>
            ) : (
              servers.map((srv) => (
                <div key={srv.id} className="rounded-xl bg-[#2A3446] border border-[#374151] p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display font-bold text-base text-white truncate">{srv.name}</h3>
                        <span className={`text-xs font-semibold ${srv.suspended ? 'text-[#DC2626]' : srv.status === 'running' ? 'text-[#22C55E]' : 'text-[#C7CEE6]'}`}>
                          {srv.suspended ? 'Suspenso' : srv.status === 'running' ? 'Ligado' : 'Desligado'}
                        </span>
                        <span className="text-[11px] font-mono text-[#FFD94D]">({srv.planName || 'Grátis'})</span>
                      </div>
                      <p className="text-xs text-[#C7CEE6] truncate">
                        Cliente: {srv.ownerName} {srv.ownerEmail ? `(${srv.ownerEmail})` : ''}
                      </p>
                      <p className="text-xs font-mono text-[#FFD94D] tabular-nums mt-0.5">
                        {srv.node}:{srv.port} · {formatRam(srv.ramMb)} RAM · {srv.cpuLimit}% CPU · {formatRam(srv.diskMb)} Disco · {srv.daysRemaining ?? 30} dias restantes
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button type="button" onClick={() => handleRental(srv.id, { action: 'start' }, 'Bot ligado!')} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-medium cursor-pointer">
                        <Play className="w-3.5 h-3.5" />Ligar
                      </button>
                      <button type="button" onClick={() => handleRental(srv.id, { action: 'restart' }, 'Bot reiniciado!')} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#4B5563] hover:bg-gray-600 text-white text-xs font-medium cursor-pointer">
                        <RotateCw className="w-3.5 h-3.5" />Reiniciar
                      </button>
                      <button type="button" onClick={() => handleRental(srv.id, { action: 'stop' }, 'Bot parado!')} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-xs font-medium cursor-pointer">
                        <Square className="w-3.5 h-3.5" />Parar
                      </button>
                    </div>
                  </div>
                  <div className="pt-3 border-t border-[#374151] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button type="button" onClick={() => handleRental(srv.id, { action: 'approve' }, 'Aluguer aprovado!')} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#22C55E]/20 text-[#22C55E] text-xs font-medium cursor-pointer">
                        <CheckCircle2 className="w-3.5 h-3.5" />Aprovar
                      </button>
                      <button type="button" onClick={() => handleRental(srv.id, { addDays: 7 }, '+7 dias adicionados!')} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1F2937] border border-[#374151] text-xs cursor-pointer">
                        <Plus className="w-3 h-3" />7 dias
                      </button>
                      <button type="button" onClick={() => handleRental(srv.id, { addDays: 30 }, '+30 dias adicionados!')} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1F2937] border border-[#374151] text-xs cursor-pointer">
                        <Plus className="w-3 h-3" />30 dias
                      </button>
                      <button type="button" onClick={() => handleRental(srv.id, { addRamMb: 512 }, '+512 MB RAM!')} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1F2937] border border-[#374151] text-xs cursor-pointer">
                        <MemoryStick className="w-3.5 h-3.5" />+512 MB
                      </button>
                      <button type="button" onClick={() => handleRental(srv.id, { action: srv.suspended ? 'unsuspend' : 'suspend' }, srv.suspended ? 'Reativado!' : 'Suspenso!')} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1F2937] border border-[#374151] text-xs text-[#FF8C42] cursor-pointer">
                        <Ban className="w-3.5 h-3.5" />{srv.suspended ? 'Reativar' : 'Suspender'}
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button type="button" onClick={() => openConsoleModal(srv)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0A0A0A] border border-[#374151] text-xs text-[#22C55E] cursor-pointer">
                        <Terminal className="w-3.5 h-3.5" />Consola
                      </button>
                      <button type="button" onClick={() => openFilesModal(srv)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1F2937] border border-[#374151] text-xs cursor-pointer">
                        <Folder className="w-3.5 h-3.5 text-[#FFD94D]" />Ficheiros
                      </button>
                      <button type="button" onClick={() => ownerDownloadBlob(token, `/api/owner/servers/${encodeURIComponent(srv.id)}/download-zip`, `${srv.folderName}.zip`).catch((e) => notify(e.message))} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1F2937] border border-[#374151] text-xs cursor-pointer">
                        <Download className="w-3.5 h-3.5" />ZIP
                      </button>
                      <button type="button" onClick={() => setDeleteTarget(srv)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-500/15 text-[#DC2626] text-xs cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5" />Apagar
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* ===== 5. PAGAMENTOS / COMPROVATIVOS ===== */}
        {activeTab === 'payments' && (
          <div className="space-y-5">
            <div className="rounded-xl bg-[#2A3446] border border-[#374151] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display font-bold text-lg text-white">Detector Automático de Pagamentos</h2>
                  <p className="text-xs text-[#C7CEE6]">Cola este link no teu aplicativo externo para aprovar automaticamente M-Pesa / e-Mola.</p>
                </div>
                <button
                  type="button"
                  disabled={detectorTesting}
                  onClick={handleTestDetector}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#22C55E] hover:bg-green-600 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  <Wifi className="w-3.5 h-3.5" />
                  {detectorTesting ? 'A testar...' : 'Testar Detector'}
                </button>
              </div>
              <div className="grid md:grid-cols-2 gap-3">
                <CopyText label="POST LINK DETECTOR" value={detectorUrl} />
                <CopyText label="GET VERIFICAR CÓDIGO" value={verifyUrl} />
              </div>
              {detectorResult && (
                <p className="text-xs font-mono text-[#22C55E]">
                  {detectorResult.message} ({detectorResult.pingMs || 1}ms)
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: 'all', label: `Todos (${payments.length})` },
                { id: 'pending', label: `Pendentes (${pendingCount})` },
                { id: 'approved', label: `Aprovados (${payments.filter((p) => p.status === 'approved').length})` },
                { id: 'rejected', label: `Recusados (${payments.filter((p) => p.status === 'rejected').length})` },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setPayFilter(f.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                    payFilter === f.id ? 'bg-[#FFD94D] text-[#0B1026]' : 'bg-[#2A3446] text-[#C7CEE6] border border-[#374151]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {filteredPayments.length === 0 ? (
              <div className="rounded-xl bg-[#2A3446] border border-[#374151] p-10 text-center text-sm text-[#C7CEE6]">
                Sem comprovativos neste filtro.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredPayments.map((p) => (
                  <div key={p.id} className="rounded-xl bg-[#2A3446] border border-[#374151] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-start gap-4 min-w-0">
                      {p.hasProof ? (
                        <button type="button" onClick={() => setProofViewerId(p.id)} className="shrink-0 relative group cursor-pointer" title="Ver comprovativo em grande">
                          <ProofImage token={token} paymentId={p.id} className="w-20 h-20 object-cover rounded-lg border border-[#374151]" />
                          <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 rounded-lg flex items-center justify-center">
                            <Eye className="w-5 h-5 text-white" />
                          </span>
                        </button>
                      ) : (
                        <div className="w-20 h-20 rounded-lg bg-[#1F2937] border border-[#374151] flex items-center justify-center text-[10px] text-[#C7CEE6] shrink-0">
                          Sem foto
                        </div>
                      )}

                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-sm text-[#FFD94D]">{p.txCode}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            p.status === 'approved' ? 'bg-[#22C55E]/20 text-[#22C55E]' : p.status === 'rejected' ? 'bg-[#DC2626]/20 text-[#DC2626]' : 'bg-[#FFD94D]/20 text-[#FFD94D]'
                          }`}>
                            {p.status === 'approved' ? (p.autoApproved ? 'Aprovado (Auto)' : 'Aprovado') : p.status === 'rejected' ? 'Recusado' : 'Pendente'}
                          </span>
                          <span className="text-[11px] uppercase font-mono text-white/80">
                            {p.method === 'emola' ? 'e-Mola' : 'M-Pesa'}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-white">
                          {p.userName || 'Cliente'} <span className="text-xs font-normal text-[#C7CEE6]">{p.userEmail}</span>
                        </p>
                        <p className="text-xs font-mono text-[#C7CEE6]">
                          Nº: <strong className="text-white">{p.payerPhone || '—'}</strong> · Valor: <strong className="text-[#22C55E]">{p.amountMt} MT</strong> ·{' '}
                          {p.creditsToAdd > 0 ? `+${p.creditsToAdd} créditos` : `${p.planName || 'Renovação'} (+${p.daysToAdd}d)`}
                          {p.serverName ? ` · Servidor: ${p.serverName}` : ''}
                        </p>
                        <p className="text-[11px] text-[#C7CEE6]/80">
                          {p.createdAt ? new Date(p.createdAt).toLocaleString('pt-PT') : '—'}
                          {p.note ? ` · ${p.note}` : ''}
                          {p.rejectReason ? ` · Motivo: ${p.rejectReason}` : ''}
                        </p>
                      </div>
                    </div>

                    {p.status === 'pending' && (
                      <div className="flex flex-wrap gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleApprovePay(p)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#22C55E] hover:bg-green-600 text-white text-xs font-bold cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Aprovar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectTarget(p);
                            setRejectReason('Valor incorreto ou comprovativo inválido.');
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                        >
                          <XCircle className="w-4 h-4" />
                          Recusar
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ===== 6. FICHEIROS CLIENTES ===== */}
        {activeTab === 'files' && (
          <div className="rounded-xl bg-[#2A3446] border border-[#374151] p-6 space-y-4">
            <h2 className="font-display font-bold text-lg text-white">Ficheiros de Qualquer Cliente</h2>
            {servers.length === 0 ? (
              <p className="text-sm text-[#C7CEE6]">Sem servidores criados ainda.</p>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={selectedFileTabSrv?.id || ''}
                    onChange={(e) => setFileTabSrvId(e.target.value)}
                    className="px-3.5 py-2.5 rounded-lg bg-[#1F2937] border border-[#374151] text-sm text-white"
                  >
                    {servers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} — {s.ownerName} ({s.folderName})
                      </option>
                    ))}
                  </select>
                  {selectedFileTabSrv && (
                    <>
                      <button
                        type="button"
                        onClick={() => openFilesModal(selectedFileTabSrv)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                      >
                        <Folder className="w-4 h-4" />
                        Abrir & Editar Ficheiros
                      </button>
                      <button
                        type="button"
                        onClick={() => ownerDownloadBlob(token, `/api/owner/servers/${encodeURIComponent(selectedFileTabSrv.id)}/download-zip`, `${selectedFileTabSrv.folderName}.zip`).catch((e) => notify(e.message))}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#22C55E] hover:bg-green-600 text-white text-xs font-bold cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        Baixar ZIP Completo
                      </button>
                      <button
                        type="button"
                        onClick={() => openConsoleModal(selectedFileTabSrv)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0A0A0A] border border-[#374151] text-[#22C55E] text-xs font-bold cursor-pointer"
                      >
                        <Terminal className="w-4 h-4" />
                        Abrir Consola
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* ===== 7. EDITAR SITE (NO-CODE, AO VIVO!) ===== */}
        {activeTab === 'site' && (
          <form onSubmit={handleSaveSiteConfig} className="space-y-5">
            <div className="rounded-xl bg-[#2A3446] border border-[#374151] p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-bold text-lg text-white">Editar Site Todo (Ao Vivo)</h2>
                  <p className="text-xs text-[#C7CEE6]">Qualquer alteração guarda no servidor e atualiza logo o site inteiro.</p>
                </div>
                <button
                  type="submit"
                  disabled={savingSite}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#22C55E] hover:bg-green-600 text-white text-sm font-bold cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  {savingSite ? 'A guardar...' : 'Guardar Alterações'}
                </button>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] text-[#C7CEE6] mb-1">Nome do Site</label>
                  <input value={siteForm.siteName || ''} onChange={(e) => setSiteForm({ ...siteForm, siteName: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-[#1F2937] border border-[#374151] text-sm text-white" />
                </div>
                <div>
                  <label className="block text-[11px] text-[#C7CEE6] mb-1">Título Início</label>
                  <input value={siteForm.heroTitle || ''} onChange={(e) => setSiteForm({ ...siteForm, heroTitle: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-[#1F2937] border border-[#374151] text-sm text-white" />
                </div>
                <div>
                  <label className="block text-[11px] text-[#C7CEE6] mb-1">Subtítulo Início</label>
                  <input value={siteForm.heroSubtitle || ''} onChange={(e) => setSiteForm({ ...siteForm, heroSubtitle: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-[#1F2937] border border-[#374151] text-sm text-white" />
                </div>
                <div>
                  <label className="block text-[11px] text-[#C7CEE6] mb-1">Botão 1 (Ver Planos)</label>
                  <input value={siteForm.ctaPlansText || ''} onChange={(e) => setSiteForm({ ...siteForm, ctaPlansText: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-[#1F2937] border border-[#374151] text-sm text-white" />
                </div>
                <div>
                  <label className="block text-[11px] text-[#C7CEE6] mb-1">Botão 2 (Começar Agora)</label>
                  <input value={siteForm.ctaStartText || ''} onChange={(e) => setSiteForm({ ...siteForm, ctaStartText: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-[#1F2937] border border-[#374151] text-sm text-white" />
                </div>
                <label className="flex items-center gap-2 text-xs text-white pt-5 cursor-pointer">
                  <input type="checkbox" checked={siteForm.showMoonLogo !== false} onChange={(e) => setSiteForm({ ...siteForm, showMoonLogo: e.target.checked })} />
                  Mostrar logo da lua + nuvem
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-[#374151]">
                {[
                  { key: 'headerColor', label: 'Cor Topo' },
                  { key: 'bgColor', label: 'Cor Fundo' },
                  { key: 'primaryColor', label: 'Cor Botões Azuis' },
                  { key: 'accentColor', label: 'Cor Destaque Amarelo' },
                ].map((c) => (
                  <div key={c.key}>
                    <label className="block text-[11px] text-[#C7CEE6] mb-1">{c.label}</label>
                    <div className="flex items-center gap-2">
                      <input type="color" value={siteForm[c.key] || '#0B1026'} onChange={(e) => setSiteForm({ ...siteForm, [c.key]: e.target.value })} className="w-9 h-9 rounded cursor-pointer bg-transparent" />
                      <input value={siteForm[c.key] || ''} onChange={(e) => setSiteForm({ ...siteForm, [c.key]: e.target.value })} className="flex-1 px-2.5 py-2 rounded-lg bg-[#1F2937] border border-[#374151] font-mono text-xs text-white" />
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-[#374151]">
                <div>
                  <label className="block text-[11px] text-[#C7CEE6] mb-1">Número M-Pesa</label>
                  <input value={siteForm.mpesaNumber || ''} onChange={(e) => setSiteForm({ ...siteForm, mpesaNumber: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-[#1F2937] border border-[#374151] font-mono text-sm text-white" />
                </div>
                <div>
                  <label className="block text-[11px] text-[#C7CEE6] mb-1">Número e-Mola</label>
                  <input value={siteForm.emolaNumber || ''} onChange={(e) => setSiteForm({ ...siteForm, emolaNumber: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-[#1F2937] border border-[#374151] font-mono text-sm text-white" />
                </div>
                <div>
                  <label className="block text-[11px] text-[#C7CEE6] mb-1">Nome do Recebedor</label>
                  <input value={siteForm.receiverName || ''} onChange={(e) => setSiteForm({ ...siteForm, receiverName: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-[#1F2937] border border-[#374151] text-sm text-white" />
                </div>
                <div>
                  <label className="block text-[11px] text-[#C7CEE6] mb-1">WhatsApp Suporte</label>
                  <input value={siteForm.whatsappSupport || ''} onChange={(e) => setSiteForm({ ...siteForm, whatsappSupport: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-[#1F2937] border border-[#374151] font-mono text-sm text-white" />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-3 border-t border-[#374151]">
                <div>
                  <label className="block text-[11px] text-[#C7CEE6] mb-1">Taxa MT por 1 Crédito</label>
                  <input type="number" step="0.01" value={siteForm.mtPerCredit ?? 0.65} onChange={(e) => setSiteForm({ ...siteForm, mtPerCredit: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg bg-[#1F2937] border border-[#374151] font-mono text-sm text-white" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-[#C7CEE6] mb-1">Texto Aviso 15 Dias</label>
                  <input value={siteForm.freeWarningText || ''} onChange={(e) => setSiteForm({ ...siteForm, freeWarningText: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-[#1F2937] border border-[#374151] text-sm text-white" />
                </div>
                <div>
                  <label className="block text-[11px] text-[#C7CEE6] mb-1">Link Discord</label>
                  <input value={siteForm.discordUrl || ''} onChange={(e) => setSiteForm({ ...siteForm, discordUrl: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-[#1F2937] border border-[#374151] font-mono text-xs text-white" />
                </div>
                <div>
                  <label className="block text-[11px] text-[#C7CEE6] mb-1">Link X</label>
                  <input value={siteForm.xUrl || ''} onChange={(e) => setSiteForm({ ...siteForm, xUrl: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-[#1F2937] border border-[#374151] font-mono text-xs text-white" />
                </div>
                <div>
                  <label className="block text-[11px] text-[#C7CEE6] mb-1">Link GitHub</label>
                  <input value={siteForm.githubUrl || ''} onChange={(e) => setSiteForm({ ...siteForm, githubUrl: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-[#1F2937] border border-[#374151] font-mono text-xs text-white" />
                </div>
              </div>

              {/* Modo manutenção */}
              <div className="rounded-xl bg-[#111827] border border-[#374151] p-4 space-y-3">
                <label className="flex items-center gap-2.5 text-sm font-bold text-[#FFD94D] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(siteForm.maintenanceMode)}
                    onChange={(e) => setSiteForm({ ...siteForm, maintenanceMode: e.target.checked })}
                  />
                  Modo Manutenção (mostra aviso aos clientes; /dono continua aberto)
                </label>
                <input
                  value={siteForm.maintenanceMessage || ''}
                  onChange={(e) => setSiteForm({ ...siteForm, maintenanceMessage: e.target.value })}
                  placeholder="Mensagem de manutenção..."
                  className="w-full px-3 py-2 rounded-lg bg-[#1F2937] border border-[#374151] text-sm text-white"
                />
              </div>

              {/* Planos editáveis */}
              <div className="space-y-3 pt-3 border-t border-[#374151]">
                <h3 className="font-display font-bold text-base text-white">Preços e Recursos dos Planos</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#374151] text-[#C7CEE6]">
                        <th className="py-2 px-2">Nome</th>
                        <th className="py-2 px-2">Créditos</th>
                        <th className="py-2 px-2">Preço MT</th>
                        <th className="py-2 px-2">RAM (MB)</th>
                        <th className="py-2 px-2">Disco (MB)</th>
                        <th className="py-2 px-2">CPU (%)</th>
                        <th className="py-2 px-2">DB</th>
                        <th className="py-2 px-2">Cópias</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#374151]">
                      {(siteForm.plans || []).map((p, idx) => (
                        <tr key={p.id}>
                          <td className="py-2 px-1"><input value={p.name} onChange={(e) => updatePlanField(idx, 'name', e.target.value)} className="w-24 px-2 py-1 rounded bg-[#1F2937] border border-[#374151] text-white" /></td>
                          <td className="py-2 px-1"><input type="number" value={p.priceCredits} onChange={(e) => updatePlanField(idx, 'priceCredits', Number(e.target.value))} className="w-16 px-2 py-1 rounded bg-[#1F2937] border border-[#374151] font-mono text-white" /></td>
                          <td className="py-2 px-1"><input type="number" value={p.priceMt ?? 0} onChange={(e) => updatePlanField(idx, 'priceMt', Number(e.target.value))} className="w-16 px-2 py-1 rounded bg-[#1F2937] border border-[#374151] font-mono text-[#FFD94D]" /></td>
                          <td className="py-2 px-1"><input type="number" value={p.ramMb} onChange={(e) => updatePlanField(idx, 'ramMb', Number(e.target.value))} className="w-20 px-2 py-1 rounded bg-[#1F2937] border border-[#374151] font-mono text-white" /></td>
                          <td className="py-2 px-1"><input type="number" value={p.diskMb} onChange={(e) => updatePlanField(idx, 'diskMb', Number(e.target.value))} className="w-20 px-2 py-1 rounded bg-[#1F2937] border border-[#374151] font-mono text-white" /></td>
                          <td className="py-2 px-1"><input type="number" value={p.cpuLimit} onChange={(e) => updatePlanField(idx, 'cpuLimit', Number(e.target.value))} className="w-16 px-2 py-1 rounded bg-[#1F2937] border border-[#374151] font-mono text-white" /></td>
                          <td className="py-2 px-1"><input type="number" value={p.databasesLimit} onChange={(e) => updatePlanField(idx, 'databasesLimit', Number(e.target.value))} className="w-14 px-2 py-1 rounded bg-[#1F2937] border border-[#374151] font-mono text-white" /></td>
                          <td className="py-2 px-1"><input type="number" value={p.backupsLimit} onChange={(e) => updatePlanField(idx, 'backupsLimit', Number(e.target.value))} className="w-14 px-2 py-1 rounded bg-[#1F2937] border border-[#374151] font-mono text-white" /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </form>
        )}

        {/* ===== 8. API / APLICATIVO ===== */}
        {activeTab === 'api' && (
          <div className="grid lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 rounded-xl bg-[#2A3446] border border-[#374151] p-6 space-y-4">
              <h2 className="font-display font-bold text-lg text-white">Links da API & Detector Automático</h2>
              <CopyText label="LINK_API (base)" value={apiBaseUrl} />
              <CopyText label="LINK DETECTOR (POST — aprova pagamento sozinho)" value={detectorUrl} />
              <CopyText label="VERIFICAR CÓDIGO (GET)" value={verifyUrl} />
              <CopyText label="WebSocket consola ao vivo" value={wsLiveUrl} />
              <div className="rounded-lg bg-[#111827] border border-[#374151] p-4 space-y-1.5 text-xs font-mono text-[#C7CEE6]">
                <p className="text-white font-sans font-semibold text-sm mb-2">Parâmetros aceites (query ? ou JSON)</p>
                <p><span className="text-[#FFD94D]">POST</span> /api/pagamento/detectar → numero, valor, codigo, metodo (mpesa/emola), email, servidor, foto</p>
                <p><span className="text-[#22C55E]">GET</span> /api/pagamento/verificar → codigo</p>
                <p><span className="text-[#22C55E]">GET</span> /api/ping · /api/servidores · /api/servidor/:id</p>
                <p><span className="text-[#FFD94D]">POST</span> /api/criar-servidor · /api/servidor/:id/ligar · /parar · /reiniciar</p>
                <p><span className="text-[#FFD94D]">POST</span> /api/upload/:id (ZIP extrai sozinho)</p>
              </div>
            </div>

            <form onSubmit={handleSaveApiConfig} className="lg:col-span-5 rounded-xl bg-[#2A3446] border border-[#374151] p-6 space-y-4 h-fit">
              <h2 className="font-display font-bold text-lg text-white">Webhook & Testar Ligação</h2>
              <div>
                <label className="block text-xs font-medium text-[#C7CEE6] mb-1.5">URL do aplicativo externo</label>
                <input type="url" value={appServerUrl} onChange={(e) => setAppServerUrl(e.target.value)} placeholder="https://meu-app.exemplo.com/ping" className="w-full px-3.5 py-2.5 rounded-lg bg-[#1F2937] border border-[#374151] text-xs font-mono text-white" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#C7CEE6] mb-1.5">Webhook (avisa quando aprovar manual/auto, bot cair, etc.)</label>
                <input type="url" value={webhookUrl} onChange={(e) => setWebhookUrl(e.target.value)} placeholder="https://meu-app.exemplo.com/webhook" className="w-full px-3.5 py-2.5 rounded-lg bg-[#1F2937] border border-[#374151] text-xs font-mono text-white" />
              </div>
              <label className="flex items-center gap-2 text-xs text-[#C7CEE6] cursor-pointer">
                <input type="checkbox" checked={webhookEnabled} onChange={(e) => setWebhookEnabled(e.target.checked)} />
                Ativar envio automático de webhooks
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold cursor-pointer">
                  <Save className="w-3.5 h-3.5" />Guardar
                </button>
                <button type="button" disabled={connTesting} onClick={handleTestConnection} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#22C55E] text-white text-xs font-semibold cursor-pointer">
                  <Wifi className="w-3.5 h-3.5" />{connTesting ? 'A testar...' : 'Testar Ligação'}
                </button>
                <button type="button" disabled={detectorTesting} onClick={handleTestDetector} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#FFD94D] text-[#0B1026] text-xs font-bold cursor-pointer">
                  Testar Detector
                </button>
              </div>
              {connResult && <p className="text-xs font-mono text-[#22C55E]">{connResult.message}</p>}
              {detectorResult && <p className="text-xs font-mono text-[#FFD94D]">{detectorResult.message}</p>}
              {lastWebhookStatus && (
                <p className="text-[11px] font-mono text-[#C7CEE6]">
                  Último webhook: {lastWebhookStatus.event} · {lastWebhookStatus.ok ? `OK (${lastWebhookStatus.ms}ms)` : lastWebhookStatus.error}
                </p>
              )}
            </form>
          </div>
        )}

        {/* ===== 9. DEFINIÇÕES ===== */}
        {activeTab === 'settings' && (
          <div className="grid md:grid-cols-2 gap-5">
            <div className="rounded-xl bg-[#2A3446] border border-[#374151] p-6 space-y-4">
              <h2 className="font-display font-bold text-lg text-white">Alterar PIN do Dono</h2>
              {usingEnv ? (
                <p className="text-xs text-[#FFD94D]">
                  O PIN está configurado via variável de ambiente <code className="font-mono">OWNER_PIN</code> nos Secrets.
                </p>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value)}
                    placeholder="Novo PIN (min 4 caracteres)"
                    className="flex-1 px-3.5 py-2.5 rounded-lg bg-[#1F2937] border border-[#374151] font-mono text-sm text-white"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await ownerChangePin(token, newPin.trim());
                        setNewPin('');
                        notify(res.message || 'PIN atualizado!');
                      } catch (err) {
                        notify(err?.message || 'Erro ao mudar PIN.');
                      }
                    }}
                    className="px-4 py-2.5 rounded-lg bg-[#2563EB] text-white text-xs font-bold cursor-pointer"
                  >
                    Guardar PIN
                  </button>
                </div>
              )}
            </div>

            <div className="rounded-xl bg-[#2A3446] border border-[#374151] p-6 space-y-3 text-xs text-[#C7CEE6]">
              <h2 className="font-display font-bold text-lg text-white">Armazenamento Local Persistente</h2>
              <p className="font-mono">• utilizadores.json ({users.length} contas)</p>
              <p className="font-mono">• servidores.json ({servers.length} servidores)</p>
              <p className="font-mono">• pagamentos.json ({payments.length} comprovativos)</p>
              <p className="font-mono">• config.json (siteConfig + webhook + PIN hash)</p>
              <p className="font-mono">• comprovativos/ (fotos de recibos protegidas)</p>
            </div>
          </div>
        )}
      </main>

      {/* Modal Ver Foto do Comprovativo */}
      {proofViewerId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4" onClick={() => setProofViewerId(null)}>
          <div className="relative max-w-2xl w-full bg-[#111827] border border-[#374151] rounded-2xl p-4" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setProofViewerId(null)} className="absolute top-3 right-3 p-1.5 rounded-lg bg-[#1F2937] text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
            <ProofImage token={token} paymentId={proofViewerId} className="w-full max-h-[80vh] object-contain rounded-lg" />
          </div>
        </div>
      )}

      {/* Modal Recusar Comprovativo com Motivo em Português */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form onSubmit={handleRejectPaySubmit} className="w-full max-w-md rounded-xl bg-[#111827] border border-[#374151] p-6 space-y-4">
            <h4 className="font-display font-bold text-lg text-white">Recusar Comprovativo {rejectTarget.txCode}</h4>
            <div>
              <label className="block text-xs text-[#C7CEE6] mb-1.5">Motivo em português (o cliente vai ver este aviso):</label>
              <textarea
                rows={3}
                required
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#1F2937] border border-[#374151] text-sm text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejectTarget(null)} className="px-4 py-2 rounded-lg border border-[#374151] text-xs text-[#C7CEE6] cursor-pointer">Cancelar</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-xs font-bold cursor-pointer">Confirmar Recusa</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Confirmar Apagar Servidor */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-xl bg-[#111827] border border-[#374151] p-6 space-y-4">
            <h4 className="font-display font-bold text-lg text-white">Apagar servidor?</h4>
            <p className="text-xs text-[#C7CEE6]">
              Vais apagar permanentemente <strong>{deleteTarget.name}</strong> e todos os ficheiros em <code className="font-mono">servidores/{deleteTarget.folderName}/</code>.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} className="px-4 py-2 rounded-lg border border-[#374151] text-xs text-[#C7CEE6] cursor-pointer">Cancelar</button>
              <button
                type="button"
                onClick={async () => {
                  const id = deleteTarget.id;
                  setDeleteTarget(null);
                  try {
                    await ownerDeleteServer(token, id);
                    setServers((prev) => prev.filter((s) => s.id !== id));
                    notify('Servidor apagado.');
                  } catch (e) {
                    notify(e.message);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
              >
                Confirmar Apagar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Ficheiros de qualquer cliente */}
      {fileModalSrv && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-4xl rounded-2xl bg-[#111827] border border-[#374151] overflow-hidden flex flex-col max-h-[88vh]">
            <div className="px-5 py-3.5 border-b border-[#374151] flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-display font-bold text-sm text-white">Ficheiros: {fileModalSrv.name}</p>
                <p className="font-mono text-[11px] text-[#C7CEE6]">servidores/{fileModalSrv.folderName}/</p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={zipRef}
                  type="file"
                  accept=".zip"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setZipPct(0);
                    try {
                      const res = await ownerUploadZip(token, fileModalSrv.id, file, (pct) => setZipPct(pct));
                      setModalFiles(res.files || modalFiles);
                      notify(`ZIP extraído (${res.count || 0} ficheiros).`);
                    } catch (err) {
                      notify(err?.message || 'Erro no ZIP.');
                    } finally {
                      setTimeout(() => setZipPct(null), 900);
                      e.target.value = '';
                    }
                  }}
                />
                <button type="button" onClick={() => zipRef.current?.click()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563EB] text-xs font-medium cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />{zipPct !== null ? `${zipPct}%` : 'Upload ZIP'}
                </button>
                <button type="button" onClick={() => ownerDownloadBlob(token, `/api/owner/servers/${encodeURIComponent(fileModalSrv.id)}/download-zip`, `${fileModalSrv.folderName}.zip`).catch((e) => notify(e.message))} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#22C55E] text-xs font-medium cursor-pointer">
                  <Download className="w-3.5 h-3.5" />Baixar ZIP
                </button>
                <button type="button" onClick={() => { setFileModalSrv(null); setEditingFile(null); }} className="p-1.5 text-[#C7CEE6] hover:text-white cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {editingFile ? (
              <div className="flex-1 flex flex-col min-h-[360px]">
                <div className="px-4 py-2 bg-[#1F2937] border-b border-[#374151] flex items-center justify-between">
                  <span className="font-mono text-xs text-[#FFD94D]">{editingFile.name}</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await ownerSaveFile(token, fileModalSrv.id, { name: editingFile.name, content: editingContent, isFolder: false });
                          setModalFiles(res.files || modalFiles);
                          setEditingFile(null);
                          notify('Ficheiro guardado!');
                        } catch (e) {
                          notify(e.message);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-[#2563EB] text-xs font-semibold cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />Guardar
                    </button>
                    <button type="button" onClick={() => setEditingFile(null)} className="px-3 py-1 rounded-md border border-[#374151] text-xs text-[#C7CEE6] cursor-pointer">Voltar</button>
                  </div>
                </div>
                <textarea value={editingContent} onChange={(e) => setEditingContent(e.target.value)} spellCheck={false} className="flex-1 p-4 bg-[#0A0A0A] text-[#22C55E] font-mono text-xs focus:outline-none resize-none" />
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto divide-y divide-[#374151]">
                {modalFiles.map((f) => (
                  <div key={f.id} className="px-5 py-3 flex items-center justify-between gap-2 hover:bg-[#1F2937]/60">
                    <button
                      type="button"
                      disabled={f.isFolder}
                      onClick={async () => {
                        if (f.isFolder) return;
                        try {
                          const data = await ownerReadFile(token, fileModalSrv.id, f.name);
                          setEditingFile(f);
                          setEditingContent(data.content || '');
                        } catch (e) {
                          notify(e.message);
                        }
                      }}
                      className="flex items-center gap-2 text-left min-w-0 cursor-pointer disabled:cursor-default"
                    >
                      {f.isFolder ? <Folder className="w-4 h-4 text-[#FFD94D] shrink-0" /> : <FileText className="w-4 h-4 text-[#C7CEE6] shrink-0" />}
                      <span className="font-mono text-xs text-white truncate">{f.name}</span>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {!f.isFolder && (
                        <button
                          type="button"
                          onClick={() => ownerDownloadBlob(token, `/api/owner/servers/${encodeURIComponent(fileModalSrv.id)}/download-file?name=${encodeURIComponent(f.name)}`, f.name.split('/').pop() || 'ficheiro.txt').catch((e) => notify(e.message))}
                          className="p-1.5 rounded text-[#C7CEE6] hover:text-[#22C55E] cursor-pointer"
                          title="Baixar ficheiro"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const res = await ownerDeleteFile(token, fileModalSrv.id, f.name);
                            setModalFiles(res.files || modalFiles.filter((x) => x.id !== f.id));
                            notify('Ficheiro apagado.');
                          } catch (e) {
                            notify(e.message);
                          }
                        }}
                        className="p-1.5 rounded text-[#C7CEE6] hover:text-[#DC2626] cursor-pointer"
                        title="Apagar"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Consola de qualquer bot */}
      {consoleModalSrv && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-3xl rounded-2xl bg-[#0A0A0A] border border-[#374151] overflow-hidden flex flex-col max-h-[82vh]">
            <div className="px-5 py-3 bg-[#111827] border-b border-[#374151] flex items-center justify-between">
              <p className="font-display font-bold text-sm text-white">Consola: {consoleModalSrv.name}</p>
              <button type="button" onClick={() => setConsoleModalSrv(null)} className="p-1.5 text-[#C7CEE6] hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 font-mono text-xs space-y-1">
              {consoleLogs.map((l) => (
                <p key={l.id} className={l.kind === 'error' ? 'text-red-400' : l.kind === 'success' ? 'text-[#22C55E]' : l.kind === 'warn' ? 'text-[#FFD94D]' : 'text-white/90'}>
                  {l.line}
                </p>
              ))}
              <div ref={consoleEndRef} />
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!consoleCmd.trim()) return;
                const cmd = consoleCmd.trim();
                setConsoleCmd('');
                try {
                  await ownerSendCommand(token, consoleModalSrv.id, cmd);
                } catch (err) {
                  notify(err?.message || 'Erro ao enviar comando.');
                }
              }}
              className="flex items-center border-t border-[#1F2937] px-3"
            >
              <span className="font-mono text-xs text-[#22C55E] font-bold">&gt;&gt;</span>
              <input value={consoleCmd} onChange={(e) => setConsoleCmd(e.target.value)} placeholder="Enviar comando para o bot..." className="w-full px-2.5 py-3 bg-transparent text-white font-mono text-xs focus:outline-none" />
              <button type="submit" className="p-2 text-[#22C55E] cursor-pointer"><Send className="w-4 h-4" /></button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
