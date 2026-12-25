import { useEffect, useRef, useState } from 'react';
import {
  Wifi,
  Clock,
  Cpu,
  MemoryStick,
  HardDrive,
  ArrowDownLeft,
  ArrowUpRight,
  Copy,
  Check,
  Send,
} from 'lucide-react';

function formatUptime(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h}h ${m}m ${sec}s`;
}

function formatBytes(mb) {
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GiB` : `${mb.toFixed(1)} MiB`;
}

function Sparkline({ title, valueLabel, points, maxVal, strokeColor, fillColor }) {
  const w = 260;
  const h = 68;
  const safeMax = Math.max(maxVal || 1, ...points, 1);
  const step = points.length > 1 ? w / (points.length - 1) : w;
  const coords = points.map((p, idx) => {
    const x = idx * step;
    const y = h - 4 - (Math.max(0, Math.min(p, safeMax)) / safeMax) * (h - 12);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const polyline = coords.join(' ');
  const area = `0,${h} ${polyline} ${w},${h}`;

  return (
    <div className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-4 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-600 dark:text-[#C7CEE6]">{title}</span>
        <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
          {valueLabel}
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-16 overflow-visible" preserveAspectRatio="none">
        <line x1="0" y1={h * 0.25} x2={w} y2={h * 0.25} stroke="currentColor" className="text-slate-200 dark:text-white/10" strokeDasharray="3 3" />
        <line x1="0" y1={h * 0.6} x2={w} y2={h * 0.6} stroke="currentColor" className="text-slate-200 dark:text-white/10" strokeDasharray="3 3" />
        <polygon points={area} fill={fillColor} />
        <polyline points={polyline} fill="none" stroke={strokeColor} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
    </div>
  );
}

export default function ConsoleTab({
  server,
  logs,
  status,
  uptimeSeconds,
  realPingMs,
  workerMemoryMb,
  onPowerAction,
  onSendCommand,
}) {
  const [command, setCommand] = useState('');
  const [copied, setCopied] = useState(false);
  const [liveSeconds, setLiveSeconds] = useState(uptimeSeconds || 0);
  const scrollRef = useRef(null);

  const memValue = status === 'running' ? Number(workerMemoryMb || server.memoryMb || 42.5) : 0;
  const cpuValue = status === 'running' ? 1.8 : 0;
  const netValue = realPingMs != null ? realPingMs : 0;
  const diskValue = server.egg === 'minecraft' ? 604 : 184;
  const bandwidthLimitGb = Number(server.bandwidthLimitGb || 50);
  const bandwidthUsedGb = Number(server.bandwidthUsedGb ?? 0.92);
  const bandwidthUsedMb = bandwidthUsedGb * 1024;

  const [cpuHist, setCpuHist] = useState(() => Array(20).fill(cpuValue));
  const [memHist, setMemHist] = useState(() => Array(20).fill(memValue));
  const [netHist, setNetHist] = useState(() => Array(20).fill(netValue));

  useEffect(() => {
    setLiveSeconds(uptimeSeconds || 0);
  }, [uptimeSeconds, status]);

  useEffect(() => {
    if (status !== 'running') return;
    const timer = setInterval(() => {
      setLiveSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [status]);

  useEffect(() => {
    const sample = () => {
      const jitter = status === 'running' ? (Math.sin(Date.now() / 1700) + 1) * 0.45 : 0;
      const nextCpu = status === 'running' ? Number((cpuValue + jitter).toFixed(2)) : 0;
      const nextMem = status === 'running' ? Number(Math.max(1, memValue + jitter * 1.5).toFixed(1)) : 0;
      const nextNet = realPingMs != null ? realPingMs : 0;
      setCpuHist((prev) => [...prev.slice(-19), nextCpu]);
      setMemHist((prev) => [...prev.slice(-19), nextMem]);
      setNetHist((prev) => [...prev.slice(-19), nextNet]);
    };
    sample();
    const id = setInterval(sample, 2000);
    return () => clearInterval(id);
  }, [status, cpuValue, memValue, realPingMs]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs]);

  const address = `${server.node}:${server.port}`;

  const handleCopy = () => {
    navigator.clipboard?.writeText(address).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!command.trim()) return;
    onSendCommand(command.trim());
    setCommand('');
  };

  const statusText =
    status === 'running'
      ? 'Ligado'
      : status === 'starting'
      ? 'A ligar...'
      : 'Desligado';

  const statusMarked =
    status === 'running'
      ? 'online'
      : status === 'starting'
      ? 'starting'
      : 'offline';

  return (
    <div className="space-y-5">
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Terminal */}
        <div className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600 dark:text-[#C7CEE6]">
              <span
                className={`font-semibold ${
                  status === 'running'
                    ? 'text-[#22C55E]'
                    : status === 'starting'
                    ? 'text-[#FFD94D]'
                    : 'text-slate-400'
                }`}
              >
                {statusText}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-xs tabular-nums">
                Tempo Ligado: {status === 'running' ? formatUptime(liveSeconds) : '0h 0m 0s'}
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={`font-mono text-xs tabular-nums font-medium ${
                  realPingMs != null && realPingMs < 300 ? 'text-[#22C55E]' : 'text-[#FFD94D]'
                }`}
              >
                Ping: {realPingMs != null ? `${realPingMs}ms` : '—'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={status === 'running' || status === 'starting'}
                onClick={() => onPowerAction('start')}
                className="px-5 py-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 disabled:opacity-45 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                Ligar
              </button>
              <button
                type="button"
                disabled={status === 'offline'}
                onClick={() => onPowerAction('restart')}
                className="px-5 py-2 rounded-lg bg-[#4B5563] hover:bg-gray-600 disabled:opacity-45 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                Reiniciar
              </button>
              <button
                type="button"
                disabled={status === 'offline'}
                onClick={() => onPowerAction('stop')}
                className="px-5 py-2 rounded-lg bg-[#DC2626] hover:bg-red-700 disabled:opacity-45 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                Parar
              </button>
            </div>
          </div>

          {/* Terminal preto #0A0A0A */}
          <div className="rounded-xl overflow-hidden border border-[#374151] bg-[#0A0A0A]">
            <div
              ref={scrollRef}
              className="h-[360px] sm:h-[420px] overflow-y-auto p-4 font-mono text-xs sm:text-[13px] leading-relaxed space-y-1"
            >
              <p className={status === 'running' ? 'text-[#22C55E]' : status === 'starting' ? 'text-[#FFD94D]' : 'text-slate-400'}>
                container@pterodactyl:~$ Server marked as {statusMarked}
              </p>
              {logs.length === 0 ? (
                <p className="text-[#22C55E]">
                  container@pterodactyl:~$ Pronto. Carrega em Ligar para iniciar ({server.startupCommand}).
                </p>
              ) : (
                logs.map((entry) => (
                  <div
                    key={entry.id}
                    className={
                      entry.kind === 'success'
                        ? 'text-[#22C55E] break-words'
                        : entry.kind === 'command'
                        ? 'text-white break-words font-medium'
                        : entry.kind === 'warn'
                        ? 'text-[#FFD94D] break-words'
                        : entry.kind === 'error'
                        ? 'text-red-400 break-words'
                        : 'text-white/90 break-words'
                    }
                  >
                    {entry.line}
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={handleSubmit}
              className="flex items-center border-t border-[#1F2937] bg-[#0A0A0A] px-3"
            >
              <span className="font-mono text-xs text-[#22C55E] font-bold shrink-0 select-none">
                &gt;&gt;
              </span>
              <input
                type="text"
                value={command}
                onChange={(e) => setCommand(e.target.value)}
                placeholder="Escreve um comando..."
                className="w-full px-2.5 py-3 bg-transparent text-white font-mono text-xs sm:text-[13px] placeholder:text-slate-500 focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Enviar comando"
                className="p-2 text-[#22C55E] hover:text-white transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>

        {/* Cartão direita igual lunes.host */}
        <aside className="lg:col-span-4 space-y-3">
          <div className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-[#C7CEE6]">
              <span className="inline-flex items-center gap-2">
                <Wifi className="w-4 h-4" />
                Endereço
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 text-slate-600 dark:text-[#C7CEE6] hover:text-[#2563EB] cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#22C55E]" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copiado' : 'Copiar'}
              </button>
            </div>
            <p className="mt-2 font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums break-all">
              {address}
            </p>
          </div>

          <div className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-[#C7CEE6] inline-flex items-center gap-2">
              <Clock className="w-4 h-4" />
              Tempo Ligado
            </p>
            <p className="mt-1 font-mono text-base font-semibold text-slate-900 dark:text-white tabular-nums">
              {status === 'running' ? formatUptime(liveSeconds) : 'Desligado'}
            </p>
          </div>

          <div className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-[#C7CEE6] inline-flex items-center gap-2">
              <Cpu className="w-4 h-4" />
              CPU
            </p>
            <p className="mt-1 font-mono text-base font-semibold text-slate-900 dark:text-white tabular-nums">
              {cpuValue.toFixed(2)}%{' '}
              <span className="text-xs font-normal text-slate-500 dark:text-[#C7CEE6]">
                / {server.cpuLimit}%
              </span>
            </p>
          </div>

          <div className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-[#C7CEE6] inline-flex items-center gap-2">
              <MemoryStick className="w-4 h-4" />
              Memória
            </p>
            <p className="mt-1 font-mono text-base font-semibold text-slate-900 dark:text-white tabular-nums">
              {formatBytes(memValue)}{' '}
              <span className="text-xs font-normal text-slate-500 dark:text-[#C7CEE6]">
                / {formatBytes(server.ramMb)}
              </span>
            </p>
          </div>

          <div className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-[#C7CEE6] inline-flex items-center gap-2">
              <HardDrive className="w-4 h-4" />
              Disco
            </p>
            <p className="mt-1 font-mono text-base font-semibold text-slate-900 dark:text-white tabular-nums">
              {formatBytes(diskValue)}{' '}
              <span className="text-xs font-normal text-slate-500 dark:text-[#C7CEE6]">
                / {formatBytes(server.diskMb)}
              </span>
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-4">
              <p className="text-xs font-medium text-slate-500 dark:text-[#C7CEE6] inline-flex items-center gap-1.5">
                <ArrowDownLeft className="w-3.5 h-3.5" />
                Rede Entrada
              </p>
              <p className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                {realPingMs != null ? `${realPingMs} ms RTT` : '0 ms'}
              </p>
            </div>
            <div className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-4">
              <p className="text-xs font-medium text-slate-500 dark:text-[#C7CEE6] inline-flex items-center gap-1.5">
                <ArrowUpRight className="w-3.5 h-3.5" />
                Saída Mensal
              </p>
              <p className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                {bandwidthUsedMb.toFixed(0)} MB de {bandwidthLimitGb}GB
              </p>
            </div>
          </div>
        </aside>
      </div>

      {/* Gráficos em tempo real (SVG leve, zero peso) */}
      <div className="grid md:grid-cols-3 gap-4">
        <Sparkline
          title="CPU Load"
          valueLabel={`${(cpuHist[cpuHist.length - 1] ?? 0).toFixed(2)}%`}
          points={cpuHist}
          maxVal={Math.max(10, Number(server.cpuLimit) || 100)}
          strokeColor="#FFD94D"
          fillColor="rgba(255, 217, 77, 0.14)"
        />
        <Sparkline
          title="Memória"
          valueLabel={formatBytes(memHist[memHist.length - 1] ?? 0)}
          points={memHist}
          maxVal={Math.max(128, Number(server.ramMb) || 512)}
          strokeColor="#2563EB"
          fillColor="rgba(37, 99, 235, 0.18)"
        />
        <Sparkline
          title="Rede"
          valueLabel={`${netHist[netHist.length - 1] ?? 0} ms`}
          points={netHist}
          maxVal={Math.max(50, ...netHist)}
          strokeColor="#22C55E"
          fillColor="rgba(34, 197, 94, 0.15)"
        />
      </div>
    </div>
  );
}
