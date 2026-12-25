import { useRef, useState } from 'react';
import { X, Copy, Check, Upload, CheckCircle2, Smartphone, AlertCircle } from 'lucide-react';
import { DEFAULT_SITE_CONFIG, submitPaymentProof } from '../services/hostApi.js';

export default function PaymentModal({
  open,
  onClose,
  uid,
  siteConfig,
  servers = [],
  defaultKind = 'credits', // credits | plan | renew
  defaultAmountMt = 65,
  defaultCredits = 100,
  defaultDays = 30,
  defaultServerId = '',
  defaultPlanId = '',
  onSubmitted,
}) {
  const sc = { ...DEFAULT_SITE_CONFIG, ...(siteConfig || {}) };
  const plans = Array.isArray(sc.plans) && sc.plans.length ? sc.plans : DEFAULT_SITE_CONFIG.plans;
  const mtPerCredit = Number(sc.mtPerCredit) > 0 ? Number(sc.mtPerCredit) : 0.65;

  const [step, setStep] = useState('info'); // info | form | done
  const [method, setMethod] = useState('mpesa');
  const [copiedKey, setCopiedKey] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [amountMt, setAmountMt] = useState(String(defaultAmountMt || 65));
  const [txCode, setTxCode] = useState('');
  const [selectedServerId, setSelectedServerId] = useState(defaultServerId || (servers[0]?.id || ''));
  const [selectedPlanId, setSelectedPlanId] = useState(defaultPlanId || '');
  const [proofDataUrl, setProofDataUrl] = useState('');
  const [proofName, setProofName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [createdPayment, setCreatedPayment] = useState(null);
  const fileRef = useRef(null);

  if (!open) return null;

  const copyNumber = (key, value) => {
    navigator.clipboard?.writeText(String(value || '')).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((curr) => (curr === key ? '' : curr)), 1400);
  };

  const handleProofFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Seleciona uma imagem (PNG, JPG ou WEBP) do comprovativo.');
      return;
    }
    if (file.size > 4.5 * 1024 * 1024) {
      setError('A foto do comprovativo deve ter menos de 4,5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setProofDataUrl(String(reader.result || ''));
      setProofName(file.name);
      setError('');
    };
    reader.readAsDataURL(file);
  };

  const numericMt = Math.max(0, Number(String(amountMt).replace(',', '.')) || 0);
  const previewCredits = defaultKind === 'credits'
    ? (numericMt === Number(defaultAmountMt) && defaultCredits ? defaultCredits : Math.round(numericMt / mtPerCredit))
    : 0;
  const activePlan = plans.find((p) => p.id === selectedPlanId);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await submitPaymentProof(uid, {
        method,
        payerPhone,
        amountMt: numericMt,
        txCode,
        kind: defaultKind,
        serverId: defaultKind === 'credits' ? '' : selectedServerId,
        planId: defaultKind === 'plan' ? selectedPlanId : '',
        creditsToAdd: previewCredits,
        daysToAdd: defaultDays || 30,
        proofDataUrl,
      });
      setCreatedPayment(res.payment);
      setStep('done');
      if (typeof onSubmitted === 'function') onSubmitted(res.payment);
    } catch (err) {
      setError(err?.message || 'Erro ao enviar comprovativo.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetClose = () => {
    setStep('info');
    setError('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl bg-[#111827] border border-[#374151] text-white p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display font-bold text-xl text-white">
              {defaultKind === 'plan'
                ? 'Pagar Plano & Enviar Comprovativo'
                : defaultKind === 'renew'
                ? 'Renovar Aluguer (M-Pesa / e-Mola)'
                : 'Comprar Créditos (M-Pesa / e-Mola)'}
            </h3>
            <p className="text-xs text-[#C7CEE6] mt-0.5">
              Recebedor: <strong className="text-white">{sc.receiverName}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetClose}
            className="p-1.5 rounded-lg text-[#C7CEE6] hover:text-white hover:bg-[#1F2937] cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Cartão de valores a pagar + M-Pesa / e-Mola */}
        <div className="rounded-xl bg-[#1F2937] border border-[#374151] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#374151]">
            <span className="text-xs text-[#C7CEE6]">Valor a pagar</span>
            <div className="text-right">
              <p className="font-display text-2xl font-bold text-[#FFD94D] tabular-nums">
                {numericMt.toFixed(0)} MT
              </p>
              <p className="text-[11px] font-mono text-[#22C55E]">
                {defaultKind === 'credits'
                  ? `Recebes ~${previewCredits} créditos`
                  : defaultKind === 'plan' && activePlan
                  ? `Plano ${activePlan.name} · +${defaultDays || 30} dias`
                  : `Renovação · +${defaultDays || 30} dias`}
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-2.5">
            <div className="rounded-lg bg-[#0A0A0A] border border-red-500/40 p-3 space-y-1.5">
              <p className="text-[11px] font-bold text-red-400">M-Pesa</p>
              <p className="font-mono text-base font-bold text-white tabular-nums">{sc.mpesaNumber}</p>
              <p className="text-[10px] text-[#C7CEE6] truncate">{sc.receiverName}</p>
              <button
                type="button"
                onClick={() => copyNumber('mpesa', sc.mpesaNumber)}
                className="w-full mt-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-md bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold cursor-pointer"
              >
                {copiedKey === 'mpesa' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey === 'mpesa' ? 'Copiado!' : 'Copiar M-Pesa'}
              </button>
            </div>

            <div className="rounded-lg bg-[#0A0A0A] border border-orange-500/40 p-3 space-y-1.5">
              <p className="text-[11px] font-bold text-[#FF8C42]">e-Mola</p>
              <p className="font-mono text-base font-bold text-white tabular-nums">{sc.emolaNumber}</p>
              <p className="text-[10px] text-[#C7CEE6] truncate">{sc.receiverName}</p>
              <button
                type="button"
                onClick={() => copyNumber('emola', sc.emolaNumber)}
                className="w-full mt-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-md bg-[#FF8C42] hover:bg-orange-600 text-[#0B1026] text-[11px] font-bold cursor-pointer"
              >
                {copiedKey === 'emola' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey === 'emola' ? 'Copiado!' : 'Copiar e-Mola'}
              </button>
            </div>
          </div>
        </div>

        {step === 'info' && (
          <div className="space-y-3">
            <p className="text-xs text-[#C7CEE6] leading-relaxed">
              1. Transfere o valor acima para <strong className="text-white">M-Pesa ({sc.mpesaNumber})</strong> ou <strong className="text-white">e-Mola ({sc.emolaNumber})</strong>.<br />
              2. Guarda o código da transação do SMS e tira print do comprovativo.<br />
              3. Clica abaixo para enviar o comprovativo e ativar o teu pedido.
            </p>
            <button
              type="button"
              onClick={() => setStep('form')}
              className="w-full py-3 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-bold cursor-pointer"
            >
              Enviar Comprovativo
            </button>
          </div>
        )}

        {step === 'form' && (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'mpesa', label: 'M-Pesa' },
                { id: 'emola', label: 'e-Mola' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMethod(m.id)}
                  className={`py-2.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                    method === m.id
                      ? m.id === 'mpesa'
                        ? 'bg-red-600/25 border-red-500 text-white'
                        : 'bg-[#FF8C42]/25 border-[#FF8C42] text-white'
                      : 'bg-[#1F2937] border-[#374151] text-[#C7CEE6]'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  {m.label}
                </button>
              ))}
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-[#C7CEE6] mb-1">Número que pagou</label>
                <input
                  type="tel"
                  required
                  value={payerPhone}
                  onChange={(e) => setPayerPhone(e.target.value)}
                  placeholder="84 / 85 / 86 / 87..."
                  className="w-full px-3 py-2.5 rounded-lg bg-[#1F2937] border border-[#374151] font-mono text-sm text-white focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#C7CEE6] mb-1">Valor pago (MT)</label>
                <input
                  type="number"
                  required
                  min={1}
                  step="0.01"
                  value={amountMt}
                  onChange={(e) => setAmountMt(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#1F2937] border border-[#374151] font-mono text-sm text-white tabular-nums focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-[#C7CEE6] mb-1">Código da transação (ID do SMS)</label>
              <input
                type="text"
                required
                value={txCode}
                onChange={(e) => setTxCode(e.target.value.toUpperCase())}
                placeholder="Ex.: CJ9482ABCD"
                className="w-full px-3 py-2.5 rounded-lg bg-[#1F2937] border border-[#374151] font-mono text-sm text-[#FFD94D] focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            {defaultKind !== 'credits' && servers.length > 0 && (
              <div>
                <label className="block text-[11px] text-[#C7CEE6] mb-1">Servidor a ativar</label>
                <select
                  value={selectedServerId}
                  onChange={(e) => setSelectedServerId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#1F2937] border border-[#374151] text-sm text-white"
                >
                  {servers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.node}:{s.port})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {defaultKind === 'plan' && (
              <div>
                <label className="block text-[11px] text-[#C7CEE6] mb-1">Plano pretendido</label>
                <select
                  value={selectedPlanId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSelectedPlanId(nextId);
                    const found = plans.find((p) => p.id === nextId);
                    if (found && Number(found.priceMt) > 0) {
                      setAmountMt(String(found.priceMt));
                    }
                  }}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#1F2937] border border-[#374151] text-sm text-white"
                >
                  {plans.filter((p) => p.id !== 'gratis').map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {p.priceMt || Math.round(p.priceCredits * mtPerCredit)} MT ({p.ramMb} MB RAM)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-[11px] text-[#C7CEE6] mb-1">Foto / Print do comprovativo (opcional mas recomendado)</label>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleProofFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="w-full py-2.5 px-3 rounded-lg bg-[#1F2937] hover:bg-[#2A3446] border border-dashed border-[#4B5563] text-xs text-[#C7CEE6] flex items-center justify-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4 text-[#FFD94D]" />
                {proofName ? `Imagem selecionada: ${proofName}` : 'Carregar foto / print do comprovativo'}
              </button>
              {proofDataUrl && (
                <img
                  src={proofDataUrl}
                  alt="Pré-visualização do comprovativo"
                  className="mt-2 max-h-36 rounded-lg border border-[#374151] object-contain mx-auto"
                />
              )}
            </div>

            {error && (
              <div className="rounded-lg bg-red-500/15 border border-red-500/40 px-3 py-2 text-xs text-red-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {error}
              </div>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setStep('info')}
                className="px-4 py-2.5 rounded-lg border border-[#374151] text-xs text-[#C7CEE6] cursor-pointer"
              >
                Voltar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex-1 py-2.5 rounded-lg bg-[#22C55E] hover:bg-green-600 text-white text-sm font-bold cursor-pointer disabled:opacity-60"
              >
                {busy ? 'A enviar...' : 'Confirmar e Enviar Comprovativo'}
              </button>
            </div>
          </form>
        )}

        {step === 'done' && (
          <div className="text-center space-y-3 py-3">
            <CheckCircle2 className="w-12 h-12 text-[#FFD94D] mx-auto" />
            <h4 className="font-display font-bold text-lg text-white">Comprovativo Enviado!</h4>
            <p className="text-xs text-[#C7CEE6] leading-relaxed">
              Estado atual: <span className="font-bold text-[#FFD94D]">Pendente</span>.<br />
              Código <span className="font-mono text-white">{createdPayment?.txCode}</span> ({createdPayment?.amountMt} MT).
              Assim que o detector automático ou o dono aprovar, recebes aviso e o saldo/servidor ativa logo!
            </p>
            <button
              type="button"
              onClick={handleResetClose}
              className="px-6 py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
            >
              Fechar
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
