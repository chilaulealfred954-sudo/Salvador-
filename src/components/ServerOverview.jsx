import { useState } from 'react';
import {
  ArrowLeft,
  AlertTriangle,
  ExternalLink,
  ArrowRightLeft,
  Trash2,
  Cpu,
  HardDrive,
  MemoryStick,
  Crown,
  X,
  Check,
  Smartphone,
  Copy,
} from 'lucide-react';
import { DEFAULT_SITE_CONFIG, PLAN_LIST } from '../services/hostApi.js';
import PaymentModal from './PaymentModal.jsx';

function formatRam(mb) {
  const n = Number(mb) || 0;
  return n >= 1024 ? `${(n / 1024).toFixed(n % 1024 === 0 ? 0 : 1)} GB` : `${n} MB`;
}

/** @param {any} props */
export default function ServerOverview({
  uid,
  server,
  servers = [],
  siteConfig,
  onBack,
  onOpenPanel,
  onChangePlan,
  onTransferNode,
  onDeleteServer,
  onPaymentSubmitted,
}) {
  const sc = { ...DEFAULT_SITE_CONFIG, ...(siteConfig || {}) };
  const plans = Array.isArray(sc.plans) && sc.plans.length ? sc.plans : PLAN_LIST;
  const mtPerCredit = Number(sc.mtPerCredit) > 0 ? Number(sc.mtPerCredit) : 0.65;

  const [planOpen, setPlanOpen] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState(server.planId || 'gratis');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [notice, setNotice] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [payModal, setPayModal] = useState(null); // { kind, amountMt, planId }

  const createdLabel = server.createdAt
    ? new Date(server.createdAt).toLocaleDateString('pt-PT', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : 'Recente';

  const isFree = (server.planId || 'gratis') === 'gratis';
  const currentPlan = plans.find((p) => p.id === (server.planId || 'gratis')) || plans[0];
  const currentPriceMt = Number(currentPlan?.priceMt) > 0
    ? Number(currentPlan.priceMt)
    : Math.max(35, Math.round((server.planPriceCredits || 50) * mtPerCredit));

  const copyText = (key, value) => {
    navigator.clipboard?.writeText(String(value || '')).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((c) => (c === key ? '' : c)), 1400);
  };

  const handleConfirmPlan = async () => {
    setBusy(true);
    try {
      await onChangePlan(selectedPlanId);
      setPlanOpen(false);
      setNotice('Plano alterado sem perder dados!');
      setTimeout(() => setNotice(''), 2500);
    } finally {
      setBusy(false);
    }
  };

  const handleTransfer = async () => {
    setBusy(true);
    try {
      const updated = await onTransferNode();
      setNotice(`Transferido para ${updated?.node || 'novo Node'} sem perder dados!`);
      setTimeout(() => setNotice(''), 2500);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Aviso amarelo servidor grátis (editável no Painel do Dono) */}
      {isFree && (
        <div className="rounded-xl bg-[#FFD94D]/15 border border-[#FFD94D]/50 px-5 py-3.5 flex items-center gap-3 text-[#FFD94D] text-xs sm:text-sm font-semibold">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>{sc.freeWarningText}</span>
        </div>
      )}

      {notice && (
        <div className="rounded-xl bg-[#22C55E]/15 border border-[#22C55E]/40 px-4 py-2.5 text-xs font-medium text-emerald-100">
          {notice}
        </div>
      )}

      {/* Cabeçalho Controlo do Servidor */}
      <div className="rounded-2xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#FFD94D]">
              Controlo do Servidor
            </p>
            <p className="font-mono text-[11px] text-slate-500 dark:text-[#C7CEE6] truncate">
              UUID: {server.uuid || server.id}
            </p>
            <p className="text-[11px] uppercase tracking-wider text-slate-400 pt-2">
              A GERIR AGORA
            </p>
            <h1 className="font-display font-bold text-3xl sm:text-4xl text-slate-900 dark:text-white truncate">
              {server.name}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-[#C7CEE6] font-mono">
              Node #{server.nodeNum || 15} ({server.node}:{server.port}) · Criado {createdLabel} · {server.daysRemaining ?? 30} dias restantes
            </p>
          </div>

          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-200 dark:bg-[#1F2937] border border-slate-300 dark:border-[#374151] text-xs font-semibold text-slate-700 dark:text-white hover:bg-slate-300 dark:hover:bg-[#374151] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar Início
          </button>
        </div>

        {/* Cartões Plano / Memória / Armazenamento / CPU */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
          <div className="rounded-xl bg-slate-50 dark:bg-[#1F2937] border border-slate-200 dark:border-[#374151] p-4 flex flex-col justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-[#C7CEE6] inline-flex items-center gap-1.5">
                <Crown className="w-3.5 h-3.5 text-[#FFD94D]" />
                PLANO
              </p>
              <p className="mt-1 font-display font-bold text-xl text-slate-900 dark:text-white">
                {server.planName || 'Grátis'}
              </p>
              <p className="text-xs font-mono text-[#22C55E]">
                {server.planPriceCredits ?? 0} créditos/mês
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setSelectedPlanId(server.planId || 'gratis');
                  setPlanOpen(true);
                }}
                className="text-left text-xs font-semibold text-[#2563EB] dark:text-[#FFD94D] hover:underline cursor-pointer"
              >
                Mudar Plano →
              </button>
              <button
                type="button"
                onClick={() =>
                  setPayModal({
                    kind: 'renew',
                    amountMt: currentPriceMt,
                    planId: server.planId || 'ls-0.5',
                    days: 30,
                  })
                }
                className="text-left text-xs font-semibold text-[#22C55E] hover:underline cursor-pointer"
              >
                Renovar Aluguer
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-[#1F2937] border border-slate-200 dark:border-[#374151] p-4">
            <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-[#C7CEE6] inline-flex items-center gap-1.5">
              <MemoryStick className="w-3.5 h-3.5" />
              MEMÓRIA
            </p>
            <p className="mt-1 font-display font-bold text-2xl tabular-nums text-slate-900 dark:text-white">
              {formatRam(server.ramMb)}
            </p>
            <p className="text-xs text-[#22C55E] mt-1">Pronto para burst</p>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-[#1F2937] border border-slate-200 dark:border-[#374151] p-4">
            <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-[#C7CEE6] inline-flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5" />
              ARMAZENAMENTO
            </p>
            <p className="mt-1 font-display font-bold text-2xl tabular-nums text-slate-900 dark:text-white">
              {formatRam(server.diskMb)}
            </p>
            <p className="text-xs text-slate-500 dark:text-[#C7CEE6] mt-1">SSD</p>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-[#1F2937] border border-slate-200 dark:border-[#374151] p-4">
            <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-[#C7CEE6] inline-flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5" />
              CPU
            </p>
            <p className="mt-1 font-display font-bold text-2xl tabular-nums text-slate-900 dark:text-white">
              {server.cpuLimit}%
            </p>
            <p className="text-xs text-slate-500 dark:text-[#C7CEE6] mt-1">vCores partilhado</p>
          </div>
        </div>

        {/* Cartão rápido Renovar Aluguer M-Pesa / e-Mola */}
        <div className="rounded-xl bg-[#111827] border border-[#374151] p-4 flex flex-wrap items-center justify-between gap-4 text-white">
          <div className="space-y-1">
            <p className="text-xs font-bold text-[#FFD94D] inline-flex items-center gap-1.5">
              <Smartphone className="w-4 h-4" />
              Renovar Aluguer · Recebedor: {sc.receiverName}
            </p>
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
              <span className="inline-flex items-center gap-1.5">
                M-Pesa: <strong className="text-white">{sc.mpesaNumber}</strong>
                <button
                  type="button"
                  onClick={() => copyText('mpesa', sc.mpesaNumber)}
                  className="px-2 py-0.5 rounded bg-red-600 hover:bg-red-700 text-[10px] font-sans font-semibold cursor-pointer inline-flex items-center gap-1"
                >
                  {copiedKey === 'mpesa' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedKey === 'mpesa' ? 'Copiado' : 'Copiar'}
                </button>
              </span>
              <span className="inline-flex items-center gap-1.5">
                e-Mola: <strong className="text-white">{sc.emolaNumber}</strong>
                <button
                  type="button"
                  onClick={() => copyText('emola', sc.emolaNumber)}
                  className="px-2 py-0.5 rounded bg-[#FF8C42] hover:bg-orange-600 text-[#0B1026] text-[10px] font-sans font-bold cursor-pointer inline-flex items-center gap-1"
                >
                  {copiedKey === 'emola' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedKey === 'emola' ? 'Copiado' : 'Copiar'}
                </button>
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              setPayModal({
                kind: 'renew',
                amountMt: currentPriceMt,
                planId: server.planId || 'ls-0.5',
                days: 30,
              })
            }
            className="px-4 py-2 rounded-lg bg-[#22C55E] hover:bg-green-600 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            Enviar Comprovativo (+30 dias)
          </button>
        </div>

        {/* 3 Botões grandes: Abrir Painel azul, Transferir Node roxo, Apagar Servidor vermelho */}
        <div className="grid sm:grid-cols-3 gap-3 pt-1">
          <button
            type="button"
            onClick={onOpenPanel}
            className="inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-bold transition-colors cursor-pointer"
          >
            <ExternalLink className="w-4 h-4" />
            Abrir Painel
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={handleTransfer}
            className="inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl bg-[#7C3AED] hover:bg-purple-700 text-white text-sm font-bold transition-colors cursor-pointer disabled:opacity-60"
          >
            <ArrowRightLeft className="w-4 h-4" />
            Transferir Node
          </button>

          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl bg-[#DC2626] hover:bg-red-700 text-white text-sm font-bold transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            Apagar Servidor
          </button>
        </div>
      </div>

      {/* Modal Mudar Plano sem perder dados */}
      {planOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-3xl rounded-2xl bg-[#111827] border border-[#374151] overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-[#374151] flex items-center justify-between">
              <div>
                <h2 className="font-display font-bold text-lg text-white">
                  Mudar plano sem perder dados
                </h2>
                <p className="text-xs text-[#C7CEE6]">
                  M-Pesa: <strong className="text-white">{sc.mpesaNumber}</strong> · e-Mola: <strong className="text-white">{sc.emolaNumber}</strong> · {sc.receiverName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPlanOpen(false)}
                className="p-1.5 text-[#C7CEE6] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-x-auto p-5">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#374151] text-[#C7CEE6] uppercase">
                    <th className="py-2.5 px-3">Plano</th>
                    <th className="py-2.5 px-3">Créditos / MT</th>
                    <th className="py-2.5 px-3">Memória</th>
                    <th className="py-2.5 px-3">Armazenamento</th>
                    <th className="py-2.5 px-3">CPU</th>
                    <th className="py-2.5 px-3">Bases</th>
                    <th className="py-2.5 px-3">Cópias</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#374151]">
                  {plans.map((p) => {
                    const active = selectedPlanId === p.id;
                    const priceMt = Number(p.priceMt) > 0 ? Number(p.priceMt) : Math.round((p.priceCredits || 0) * mtPerCredit);
                    return (
                      <tr
                        key={p.id}
                        onClick={() => setSelectedPlanId(p.id)}
                        className={`cursor-pointer transition-colors ${
                          active ? 'bg-[#2563EB]/25 text-white' : 'hover:bg-[#1F2937] text-[#C7CEE6]'
                        }`}
                      >
                        <td className="py-3 px-3 font-bold text-white flex items-center gap-2">
                          {active && <Check className="w-3.5 h-3.5 text-[#22C55E]" />}
                          {p.name}
                        </td>
                        <td className="py-3 px-3 font-mono text-[#FFD94D]">
                          {p.priceCredits} cr · {priceMt} MT
                        </td>
                        <td className="py-3 px-3 font-mono">{p.ramMb}MB RAM</td>
                        <td className="py-3 px-3 font-mono">{p.diskMb}MB SSD</td>
                        <td className="py-3 px-3 font-mono">{p.cpuLimit}%</td>
                        <td className="py-3 px-3 font-mono">{p.databasesLimit}</td>
                        <td className="py-3 px-3 font-mono">{p.backupsLimit}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="px-6 py-4 border-t border-[#374151] flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  const chosen = plans.find((p) => p.id === selectedPlanId) || plans[1];
                  const priceMt = Number(chosen?.priceMt) > 0
                    ? Number(chosen.priceMt)
                    : Math.max(35, Math.round((chosen?.priceCredits || 50) * mtPerCredit));
                  setPlanOpen(false);
                  setPayModal({
                    kind: 'plan',
                    amountMt: priceMt,
                    planId: chosen?.id || 'ls-0.5',
                    days: 30,
                  });
                }}
                className="px-4 py-2 rounded-lg bg-[#22C55E] hover:bg-green-600 text-white text-xs font-bold cursor-pointer"
              >
                Pagar via M-Pesa / e-Mola (Comprovativo)
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPlanOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#374151] text-xs text-[#C7CEE6] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleConfirmPlan}
                  className="px-5 py-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {busy ? 'A aplicar...' : 'Confirmar Mudança'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmar apagar */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-xl bg-[#111827] border border-[#374151] p-6 space-y-4">
            <h4 className="font-display font-bold text-lg text-white">Apagar servidor?</h4>
            <p className="text-xs text-[#C7CEE6]">
              Tens a certeza que queres apagar <strong>{server.name}</strong> e todos os ficheiros em{' '}
              <code className="font-mono">servidores/{server.folderName}/</code>?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-4 py-2 rounded-lg border border-[#374151] text-xs text-[#C7CEE6] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  setConfirmDelete(false);
                  await onDeleteServer();
                }}
                className="px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}

      {payModal && (
        <PaymentModal
          open={Boolean(payModal)}
          onClose={() => setPayModal(null)}
          uid={uid}
          siteConfig={sc}
          servers={servers.length ? servers : [server]}
          defaultKind={payModal.kind}
          defaultAmountMt={payModal.amountMt}
          defaultDays={payModal.days || 30}
          defaultServerId={server.id}
          defaultPlanId={payModal.planId || server.planId}
          onSubmitted={(pay) => {
            setNotice(`Comprovativo ${pay.txCode} enviado! Estado: Pendente.`);
            if (typeof onPaymentSubmitted === 'function') onPaymentSubmitted(pay);
          }}
        />
      )}
    </div>
  );
}
