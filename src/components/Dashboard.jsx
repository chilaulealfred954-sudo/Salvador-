import { useState } from 'react';
import {
  Plus,
  Server,
  Cpu,
  HardDrive,
  MemoryStick,
  Coins,
  X,
  ShieldCheck,
  CheckCircle2,
  User as UserIcon,
  CreditCard,
  Receipt,
  LogOut,
  Trash2,
  ArrowRight,
  Lock,
  ExternalLink,
  Copy,
  Check,
  Smartphone,
  Upload,
} from 'lucide-react';
import { EGG_PRESETS, DEFAULT_SITE_CONFIG } from '../services/hostApi.js';
import { WHATSAPP_SUPPORT_URL, SUPPORT_PHONE_DISPLAY } from './SupportButton.jsx';
import PaymentModal from './PaymentModal.jsx';

const RAM_OPTIONS = [128, 512, 1024, 2048, 4096];
const ONE_TIME_PACKS = [
  { credits: 100, price: 1 },
  { credits: 200, price: 2 },
  { credits: 300, price: 3 },
];
const MONTHLY_PACKS = [200, 400, 600, 800, 1000, 1600];

function formatRam(mb) {
  const n = Number(mb) || 0;
  return n >= 1024 ? `${(n / 1024).toFixed(n % 1024 === 0 ? 0 : 1)} GB` : `${n} MB`;
}

/** @param {any} props */
export default function Dashboard({
  profile,
  user,
  servers,
  searchQuery,
  siteConfig,
  myPayments = [],
  onPaymentSubmitted,
  onSelectServer,
  onCreateServer,
  onOpenOwner,
  onLogout,
  onBuyCredits,
  onDeleteAccount,
  createOpen,
  setCreateOpen,
}) {
  const sc = { ...DEFAULT_SITE_CONFIG, ...(siteConfig || {}) };
  const mtPerCredit = Number(sc.mtPerCredit) > 0 ? Number(sc.mtPerCredit) : 0.65;
  const supportPhone = sc.whatsappSupport || SUPPORT_PHONE_DISPLAY;

  const [section, setSection] = useState('servers'); // servers | account | credits | invoices
  const [name, setName] = useState('');
  const [egg, setEgg] = useState('nodejs');
  const [ramMb, setRamMb] = useState(512);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const [sliderCredits, setSliderCredits] = useState(500);
  const [payMethod, setPayMethod] = useState('M-Pesa');
  const [buyNotice, setBuyNotice] = useState('');
  const [buying, setBuying] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [proofModalOpen, setProofModalOpen] = useState(false);
  const [proofModalDefaults, setProofModalDefaults] = useState({ kind: 'credits', amountMt: 65, credits: 100 });
  const [copiedNum, setCopiedNum] = useState('');
  const [dismissedNotifIds, setDismissedNotifIds] = useState([]);

  const copyNum = (key, val) => {
    navigator.clipboard?.writeText(String(val || '')).catch(() => {});
    setCopiedNum(key);
    setTimeout(() => setCopiedNum((c) => (c === key ? '' : c)), 1400);
  };

  const notifications = (Array.isArray(profile?.notifications) ? profile.notifications : []).filter(
    (n) => !dismissedNotifIds.includes(n.id)
  ).slice(0, 3);

  const monthlyUsage = servers.reduce((acc, s) => acc + (Number(s.planPriceCredits) || 0), 0);
  const balance = Number(profile?.coins ?? 100);
  const gaugePct = Math.min(100, Math.round((balance / Math.max(100, balance, 1000)) * 100));

  const filteredServers = servers.filter((s) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      s.name?.toLowerCase().includes(q) ||
      s.egg?.toLowerCase().includes(q) ||
      s.shortId?.toLowerCase().includes(q) ||
      s.node?.toLowerCase().includes(q)
    );
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Escreve um nome para o servidor.');
      return;
    }
    setCreating(true);
    setError('');
    try {
      const created = await onCreateServer({ name: name.trim(), egg, ramMb });
      setName('');
      setEgg('nodejs');
      setRamMb(512);
      setCreateOpen(false);
      if (created) onSelectServer(created);
    } catch (err) {
      setError(err?.message || 'Erro ao criar servidor.');
    } finally {
      setCreating(false);
    }
  };

  const handlePurchase = async (credits, label, isMonthly = false) => {
    setBuying(true);
    setBuyNotice('');
    try {
      await onBuyCredits({ credits, label, method: payMethod, isMonthly });
      setBuyNotice(
        payMethod === 'Stripe'
          ? `${credits} créditos adicionados! Consulta a aba Faturas.`
          : `Pedido de ${credits} créditos (${payMethod}) registado! Conclui o pagamento no suporte WhatsApp ${SUPPORT_PHONE_DISPLAY}.`
      );
    } catch (err) {
      setBuyNotice(err?.message || 'Erro ao registar compra.');
    } finally {
      setBuying(false);
    }
  };

  const displayName = profile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'Utilizador';
  const email = profile?.email || user?.email || '';
  const photoURL = profile?.photoURL || user?.photoURL || '';
  const initials = displayName.slice(0, 2).toUpperCase();
  const invoices = Array.isArray(profile?.invoices) ? profile.invoices : [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 space-y-6">
      {/* Navegação interna estilo lunes.host */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-[#374151] pb-3">
        {[
          { id: 'servers', label: 'Gerir Servidores', Icon: Server },
          { id: 'account', label: 'Gerir Conta', Icon: UserIcon },
          { id: 'credits', label: 'Créditos', Icon: CreditCard },
          { id: 'invoices', label: 'Faturas', Icon: Receipt },
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSection(id)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              section === id
                ? 'bg-[#2563EB] text-white'
                : 'bg-white dark:bg-[#2A3446] text-slate-700 dark:text-[#C7CEE6] border border-slate-200 dark:border-[#374151] hover:border-[#2563EB]'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}

        {profile?.isOwner && onOpenOwner && (
          <button
            type="button"
            onClick={onOpenOwner}
            className="ml-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FFD94D] hover:bg-yellow-300 text-[#0B1026] text-xs font-extrabold cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            Painel do Dono
          </button>
        )}
      </div>

      {/* Avisos em tempo real de pagamento (Aprovado / Recusado / Pendente) */}
      {notifications.length > 0 && (
        <div className="space-y-2">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`rounded-xl px-4 py-3 text-xs border flex items-start justify-between gap-3 ${
                n.type === 'approved'
                  ? 'bg-[#22C55E]/15 border-[#22C55E]/50 text-emerald-900 dark:text-emerald-100'
                  : n.type === 'rejected'
                  ? 'bg-red-500/15 border-red-500/50 text-red-900 dark:text-red-100'
                  : 'bg-[#FFD94D]/15 border-[#FFD94D]/50 text-amber-900 dark:text-[#FFD94D]'
              }`}
            >
              <div>
                <p className="font-bold">{n.title}</p>
                <p className="mt-0.5 opacity-90">{n.message}</p>
              </div>
              <button
                type="button"
                onClick={() => setDismissedNotifIds((prev) => [...prev, n.id])}
                className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
                aria-label="Fechar aviso"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* ===== 3. GERIR SERVIDORES ===== */}
      {section === 'servers' && (
        <div className="space-y-6">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#C7CEE6]">
                  SERVIDORES
                </p>
                <p className="mt-1 font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {servers.length}
                </p>
              </div>
              <Server className="w-9 h-9 text-[#2563EB]/80" />
            </div>

            <div className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#C7CEE6]">
                  USO MENSAL DE CRÉDITOS
                </p>
                <p className="mt-1 font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {monthlyUsage}{' '}
                  <span className="text-sm font-normal text-slate-500 dark:text-[#C7CEE6]">
                    créditos
                  </span>
                </p>
              </div>
              <Coins className="w-9 h-9 text-[#FFD94D]" />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#FFD94D]">
                INFRAESTRUTURA
              </p>
              <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                Gerir Servidores
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-bold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Criar Servidor
            </button>
          </div>

          {filteredServers.length === 0 ? (
            <div className="rounded-xl bg-white dark:bg-[#2A3446] border border-dashed border-slate-300 dark:border-[#374151] p-12 text-center space-y-4">
              <Server className="w-10 h-10 mx-auto text-slate-400" />
              <p className="text-sm text-slate-500 dark:text-[#C7CEE6]">
                {searchQuery
                  ? 'Nenhum servidor encontrado.'
                  : 'Ainda não tens servidores. Carrega em Criar Servidor para começar.'}
              </p>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredServers.map((srv) => {
                const isRunning = srv.status === 'running';
                return (
                  <button
                    key={srv.id}
                    type="button"
                    onClick={() => onSelectServer(srv)}
                    className={`text-left rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] hover:border-[#2563EB] p-5 transition-colors cursor-pointer space-y-4 border-l-4 ${
                      srv.suspended
                        ? 'border-l-[#DC2626]'
                        : isRunning
                        ? 'border-l-[#22C55E]'
                        : 'border-l-[#2563EB]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white truncate">
                          {srv.name}
                        </h3>
                        <p className="font-mono text-[11px] text-slate-500 dark:text-[#C7CEE6]">
                          ID: {srv.shortId || srv.id.slice(-8).toUpperCase()}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-bold ${
                          srv.suspended
                            ? 'text-[#DC2626]'
                            : isRunning
                            ? 'text-[#22C55E]'
                            : 'text-[#22C55E]/90'
                        }`}
                      >
                        {srv.suspended ? 'Suspenso' : isRunning ? 'Ligado' : 'Ativo'}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5 text-[11px] font-mono tabular-nums">
                      <span className="px-2 py-1 rounded bg-slate-100 dark:bg-[#1F2937] border border-slate-200 dark:border-[#374151] text-slate-700 dark:text-[#C7CEE6]">
                        {srv.cpuLimit}% CPU
                      </span>
                      <span className="px-2 py-1 rounded bg-slate-100 dark:bg-[#1F2937] border border-slate-200 dark:border-[#374151] text-slate-700 dark:text-[#C7CEE6]">
                        {srv.ramMb} MB RAM
                      </span>
                      <span className="px-2 py-1 rounded bg-slate-100 dark:bg-[#1F2937] border border-slate-200 dark:border-[#374151] text-slate-700 dark:text-[#C7CEE6]">
                        {srv.diskMb} MB Disco
                      </span>
                      <span className="px-2 py-1 rounded bg-slate-100 dark:bg-[#1F2937] border border-slate-200 dark:border-[#374151] text-slate-700 dark:text-[#C7CEE6]">
                        {srv.databasesLimit ?? 0} DB Slots
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===== 5. GERIR CONTA ===== */}
      {section === 'account' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-6 space-y-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#FFD94D]">
              Bem-vindo de volta
            </p>
            <div className="flex items-center gap-4">
              {photoURL ? (
                <img
                  src={photoURL}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-full object-cover border-2 border-[#FFD94D]"
                />
              ) : (
                <div className="w-16 h-16 rounded-full bg-[#2563EB] text-white font-bold text-xl flex items-center justify-center">
                  {initials}
                </div>
              )}
              <div className="min-w-0">
                <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white truncate">
                  {displayName}
                </h2>
                <p className="text-sm text-slate-500 dark:text-[#C7CEE6] truncate">{email}</p>
                <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[#22C55E]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Conta verificada
                </p>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 pt-2">
              <a
                href={WHATSAPP_SUPPORT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold"
              >
                Abrir Ticket
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => setSection('credits')}
                className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#22C55E] hover:bg-green-600 text-white text-sm font-semibold cursor-pointer"
              >
                Comprar Créditos
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-white text-slate-900 border border-slate-300 hover:bg-slate-100 text-sm font-semibold cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Sair
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteAccount(true)}
                className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-sm font-semibold cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Apagar Conta
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-6 space-y-5 flex flex-col justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#C7CEE6]">
                Saldo Atual
              </p>
              <p className="mt-2 font-display text-5xl font-bold tabular-nums text-slate-900 dark:text-white">
                {balance}
              </p>
              <p className="text-xs font-bold uppercase tracking-wider text-[#FFD94D] mt-1">
                CRÉDITOS
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-[#C7CEE6]">
                <span>Medidor de créditos</span>
                <span className="font-mono">{gaugePct}%</span>
              </div>
              <div className="h-3 w-full rounded-full bg-slate-200 dark:bg-[#1F2937] overflow-hidden">
                <div className="h-full bg-[#2563EB] transition-all" style={{ width: `${gaugePct}%` }} />
              </div>
              <p className="text-xs text-slate-500 dark:text-[#C7CEE6] pt-1">
                Os créditos cobram por hora enquanto o servidor está ligado. Suporte:{' '}
                <a href={WHATSAPP_SUPPORT_URL} target="_blank" rel="noopener noreferrer" className="text-[#22C55E] font-mono hover:underline">
                  {SUPPORT_PHONE_DISPLAY}
                </a>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ===== 18. CRÉDITOS ===== */}
      {section === 'credits' && (
        <div className="space-y-6">
          <div className="rounded-2xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                  Créditos
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#C7CEE6]">
                  Instantâneo Stripe · Cobram por hora · Protegido Confiança e Segurança
                </p>
              </div>
              <div className="inline-flex items-center gap-2 text-xs text-[#22C55E] font-semibold">
                <Lock className="w-4 h-4" />
                Pagamento Seguro
              </div>
            </div>

            {/* Dados oficiais M-Pesa / e-Mola (editáveis no Painel do Dono) */}
            <div className="rounded-xl bg-[#111827] border border-[#374151] p-5 text-white space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold text-[#FFD94D] inline-flex items-center gap-2">
                  <Smartphone className="w-4 h-4" />
                  Pagar com M-Pesa ou e-Mola (Moçambique)
                </p>
                <span className="text-xs text-[#C7CEE6]">
                  Nome do recebedor: <strong className="text-white">{sc.receiverName}</strong>
                </span>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="rounded-lg bg-[#0A0A0A] border border-red-500/40 p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold text-red-400">M-Pesa</p>
                    <p className="font-mono text-lg font-bold tabular-nums">{sc.mpesaNumber}</p>
                    <p className="text-[11px] text-[#C7CEE6]">{sc.receiverName}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyNum('mpesa', sc.mpesaNumber)}
                    className="px-3 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    {copiedNum === 'mpesa' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedNum === 'mpesa' ? 'Copiado' : 'Copiar'}
                  </button>
                </div>
                <div className="rounded-lg bg-[#0A0A0A] border border-orange-500/40 p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold text-[#FF8C42]">e-Mola</p>
                    <p className="font-mono text-lg font-bold tabular-nums">{sc.emolaNumber}</p>
                    <p className="text-[11px] text-[#C7CEE6]">{sc.receiverName}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyNum('emola', sc.emolaNumber)}
                    className="px-3 py-2 rounded-lg bg-[#FF8C42] hover:bg-orange-600 text-[#0B1026] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    {copiedNum === 'emola' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedNum === 'emola' ? 'Copiado' : 'Copiar'}
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-xs text-[#C7CEE6]">
                  Taxa atual: <strong className="text-[#FFD94D]">100 créditos ≈ {Math.round(100 * mtPerCredit)} MT</strong> · Após pagar envia o comprovativo!
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setProofModalDefaults({
                      kind: 'credits',
                      amountMt: Math.max(10, Math.round(sliderCredits * mtPerCredit)),
                      credits: sliderCredits,
                    });
                    setProofModalOpen(true);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#22C55E] hover:bg-green-600 text-white text-xs sm:text-sm font-bold cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  Enviar Comprovativo
                </button>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-2">
              {['M-Pesa', 'e-Mola', 'Stripe'].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPayMethod(m)}
                  className={`py-2.5 rounded-lg border text-xs font-bold cursor-pointer ${
                    payMethod === m
                      ? 'bg-[#2563EB] border-[#2563EB] text-white'
                      : 'bg-slate-50 dark:bg-[#1F2937] border-slate-300 dark:border-[#374151] text-slate-700 dark:text-[#C7CEE6]'
                  }`}
                >
                  {m === 'Stripe' ? 'Stripe (Cartão)' : `${m} (${m === 'M-Pesa' ? sc.mpesaNumber : sc.emolaNumber})`}
                </button>
              ))}
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-[#1F2937] border border-slate-200 dark:border-[#374151] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-display font-bold text-lg text-slate-900 dark:text-white tabular-nums">
                  {sliderCredits} Créditos
                </span>
                <span className="font-mono text-xl font-bold text-[#22C55E] tabular-nums">
                  {Math.round(sliderCredits * mtPerCredit)} MT <span className="text-xs text-[#C7CEE6]">(${(sliderCredits / 100).toFixed(2)})</span>
                </span>
              </div>
              <input
                type="range"
                min={100}
                max={2500}
                step={50}
                value={sliderCredits}
                onChange={(e) => setSliderCredits(Number(e.target.value))}
                className="w-full accent-[#2563EB]"
              />
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-[#C7CEE6]">
                <span>100 Créditos</span>
                <span>2.500 Créditos</span>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setProofModalDefaults({
                      kind: 'credits',
                      amountMt: Math.max(10, Math.round(sliderCredits * mtPerCredit)),
                      credits: sliderCredits,
                    });
                    setProofModalOpen(true);
                  }}
                  className="px-6 py-3 rounded-full bg-[#FFD94D] hover:bg-yellow-300 text-[#0B1026] text-sm font-extrabold cursor-pointer"
                >
                  Pagar {Math.round(sliderCredits * mtPerCredit)} MT & Enviar Comprovativo
                </button>
                <button
                  type="button"
                  disabled={buying}
                  onClick={() => handlePurchase(sliderCredits, `${sliderCredits} Créditos (${payMethod})`)}
                  className="px-5 py-3 rounded-full border border-slate-300 dark:border-[#4B5563] text-xs font-semibold text-slate-700 dark:text-[#C7CEE6] hover:border-[#2563EB] cursor-pointer disabled:opacity-60"
                >
                  {buying ? 'A processar...' : `Registar Pedido Rápido (${supportPhone})`}
                </button>
              </div>
            </div>

            {buyNotice && (
              <div className="rounded-lg bg-[#22C55E]/15 border border-[#22C55E]/40 text-emerald-100 px-4 py-2.5 text-xs">
                {buyNotice}
              </div>
            )}
          </div>

          {/* Meus Comprovativos (Pendente amarelo / Aprovado verde / Recusado vermelho) */}
          {myPayments.length > 0 && (
            <div className="rounded-2xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-6 space-y-3">
              <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                Estado dos Meus Comprovativos
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#374151] text-slate-500 dark:text-[#C7CEE6]">
                      <th className="py-2.5 px-3">Código</th>
                      <th className="py-2.5 px-3">Método</th>
                      <th className="py-2.5 px-3">Valor</th>
                      <th className="py-2.5 px-3">Pedido</th>
                      <th className="py-2.5 px-3">Estado</th>
                      <th className="py-2.5 px-3">Obs.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-[#374151]">
                    {myPayments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-white">{p.txCode}</td>
                        <td className="py-2.5 px-3 uppercase font-mono">{p.method === 'emola' ? 'e-Mola' : 'M-Pesa'}</td>
                        <td className="py-2.5 px-3 font-mono">{p.amountMt} MT</td>
                        <td className="py-2.5 px-3">{p.creditsToAdd > 0 ? `+${p.creditsToAdd} créditos` : p.planName || p.serverName || `+${p.daysToAdd}d`}</td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              p.status === 'approved'
                                ? 'bg-[#22C55E]/20 text-[#22C55E]'
                                : p.status === 'rejected'
                                ? 'bg-[#DC2626]/20 text-[#DC2626]'
                                : 'bg-[#FFD94D]/20 text-[#FFD94D]'
                            }`}
                          >
                            {p.status === 'approved' ? 'Aprovado' : p.status === 'rejected' ? 'Recusado' : 'Pendente'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-500 dark:text-[#C7CEE6]">
                          {p.rejectReason || (p.autoApproved ? 'Aprovado automaticamente' : '—')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Packs únicos */}
          <div className="grid sm:grid-cols-3 gap-4">
            {ONE_TIME_PACKS.map((pack) => (
              <button
                key={pack.credits}
                type="button"
                disabled={buying}
                onClick={() => handlePurchase(pack.credits, `Pack ${pack.credits} Créditos`)}
                className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] hover:border-[#2563EB] p-5 text-left transition-colors cursor-pointer"
              >
                <p className="font-display font-bold text-xl text-slate-900 dark:text-white">
                  {pack.credits} Créditos
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-[#FFD94D]">${pack.price}</p>
                <p className="mt-2 text-xs text-slate-500 dark:text-[#C7CEE6]">Compra única instantânea</p>
              </button>
            ))}
          </div>

          {/* Pack Mensal */}
          <div className="rounded-2xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-6 space-y-4">
            <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              Pack Mensal (cobrado mensalmente)
            </h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {MONTHLY_PACKS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  disabled={buying}
                  onClick={() => handlePurchase(amt, `Pack Mensal ${amt} Créditos`, true)}
                  className="flex items-center justify-between px-4 py-3.5 rounded-xl bg-slate-50 dark:bg-[#1F2937] border border-slate-200 dark:border-[#374151] hover:border-[#22C55E] cursor-pointer"
                >
                  <div className="text-left">
                    <p className="font-display font-bold text-sm text-slate-900 dark:text-white">
                      {amt} Créditos/mês
                    </p>
                    <p className="font-mono text-xs text-[#22C55E]">${(amt / 100).toFixed(0)}/mês</p>
                  </div>
                  <ArrowRight className="w-5 h-5 text-[#22C55E]" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ===== 19. FATURAS ===== */}
      {section === 'invoices' && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">
                Assinatura de Créditos
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#C7CEE6]">
                Saldo atual: {balance} créditos · Pagamentos por Stripe, M-Pesa ou e-Mola ({SUPPORT_PHONE_DISPLAY})
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSection('credits')}
              className="px-5 py-2.5 rounded-lg bg-[#22C55E] hover:bg-green-600 text-white text-sm font-bold cursor-pointer"
            >
              Gerir Assinatura
            </button>
          </div>

          <div className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#374151] text-slate-500 dark:text-[#C7CEE6]">
                  <th className="py-3 px-4">Descrição</th>
                  <th className="py-3 px-4">Método</th>
                  <th className="py-3 px-4 text-right">Valor</th>
                  <th className="py-3 px-4 text-right">Estado</th>
                  <th className="py-3 px-4 text-right">Data</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#374151]">
                {invoices.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-500 dark:text-[#C7CEE6]">
                      Sem pagamentos registados ainda.
                    </td>
                  </tr>
                ) : (
                  invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">{inv.label}</td>
                      <td className="py-3 px-4 font-mono">{inv.method}</td>
                      <td className="py-3 px-4 text-right font-mono">${Number(inv.priceUsd || 0).toFixed(2)}</td>
                      <td className="py-3 px-4 text-right font-semibold text-[#22C55E]">{inv.status}</td>
                      <td className="py-3 px-4 text-right font-mono">
                        {inv.createdAt ? new Date(inv.createdAt).toLocaleDateString('pt-PT') : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Criar Servidor */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-[#374151] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-xl text-slate-900 dark:text-white">
                Criar Servidor
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg p-3">
                {error}
              </p>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-[#C7CEE6] mb-1.5">
                  Nome do servidor
                </label>
                <input
                  type="text"
                  required
                  maxLength={64}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="ex.: portalmoz"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#1F2937] border border-slate-300 dark:border-[#374151] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-[#C7CEE6] mb-2">
                  Tipo de servidor
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  {Object.entries(EGG_PRESETS).map(([key, preset]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setEgg(key)}
                      className={`py-2.5 px-2 rounded-lg border text-sm font-medium transition-colors cursor-pointer ${
                        egg === key
                          ? 'bg-[#2563EB] border-[#2563EB] text-white'
                          : 'bg-slate-50 dark:bg-[#1F2937] border-slate-300 dark:border-[#374151] text-slate-700 dark:text-[#C7CEE6]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-[#C7CEE6] mb-2">
                  Memória RAM
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {RAM_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setRamMb(opt)}
                      className={`py-2 rounded-lg border text-xs font-semibold tabular-nums cursor-pointer ${
                        ramMb === opt
                          ? 'bg-[#2563EB] border-[#2563EB] text-white'
                          : 'bg-slate-50 dark:bg-[#1F2937] border-slate-300 dark:border-[#374151] text-slate-700 dark:text-[#C7CEE6]'
                      }`}
                    >
                      {formatRam(opt)}
                    </button>
                  ))}
                </div>
              </div>

              <p className="text-xs text-slate-500 dark:text-[#C7CEE6]">
                Comando universal <code className="font-mono text-[#22C55E]">node start.js</code> incluído — instala dependências na 1.ª vez e guarda a pasta <code className="font-mono">auth/</code>.
              </p>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-[#374151] text-sm cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-6 py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  {creating ? 'A criar...' : 'Criar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmDeleteAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-xl bg-[#111827] border border-[#374151] p-6 space-y-4">
            <h4 className="font-display font-bold text-lg text-white">Apagar conta?</h4>
            <p className="text-xs text-[#C7CEE6]">
              Tens a certeza que queres remover a tua conta? Esta ação pede confirmação final.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteAccount(false)}
                className="px-4 py-2 rounded-lg border border-[#374151] text-xs text-[#C7CEE6] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  setConfirmDeleteAccount(false);
                  await onDeleteAccount();
                }}
                className="px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
      <PaymentModal
        open={proofModalOpen}
        onClose={() => setProofModalOpen(false)}
        uid={user?.uid}
        siteConfig={sc}
        servers={servers}
        defaultKind={proofModalDefaults.kind}
        defaultAmountMt={proofModalDefaults.amountMt}
        defaultCredits={proofModalDefaults.credits}
        onSubmitted={(pay) => {
          setBuyNotice(`Comprovativo ${pay.txCode} enviado! Estado: Pendente.`);
          if (typeof onPaymentSubmitted === 'function') onPaymentSubmitted(pay);
        }}
      />
    </div>
  );
}
