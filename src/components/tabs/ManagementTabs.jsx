import { useState } from 'react';
import {
  Database,
  Clock,
  Users,
  Archive,
  Trash2,
  Plus,
  Lock,
  Unlock,
  Copy,
  Check,
  AlertTriangle,
  RefreshCw,
  BarChart3,
  Crown,
} from 'lucide-react';
import { WHATSAPP_SUPPORT_URL, SUPPORT_PHONE_DISPLAY } from '../SupportButton.jsx';

export function DatabasesTab({ databases, databasesLimit = 0, onCreate, onDelete, onOpenPlan }) {
  const [name, setName] = useState('');
  const [from, setFrom] = useState('%');
  const [errMsg, setErrMsg] = useState('');

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setErrMsg('');
    try {
      await onCreate({ name: name.trim(), connectionsFrom: from.trim() || '%' });
      setName('');
    } catch (err) {
      setErrMsg(err?.message || 'Não foi possível criar a base de dados.');
    }
  };

  return (
    <div className="space-y-5">
      {errMsg && (
        <div className="rounded-xl bg-red-500/15 border border-red-500/40 px-4 py-3 text-sm text-red-700 dark:text-red-200 flex items-center justify-between gap-3">
          <span>{errMsg}</span>
          {onOpenPlan && (
            <button type="button" onClick={onOpenPlan} className="px-3 py-1 rounded-lg bg-[#2563EB] text-white text-xs font-semibold cursor-pointer whitespace-nowrap">
              Mudar Plano
            </button>
          )}
        </div>
      )}

      {databasesLimit === 0 ? (
        <div className="rounded-xl bg-white dark:bg-[#2A3446] border border-[#FFD94D]/40 p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#FFD94D] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-slate-900 dark:text-white text-sm">
                Não podes criar bases de dados porque o teu limite é 0.
              </p>
              <p className="text-xs text-slate-600 dark:text-[#C7CEE6] mt-1">
                Muda para o plano Ls 0.5 ou superior, ou fala com o suporte ({SUPPORT_PHONE_DISPLAY}).
              </p>
            </div>
          </div>
          {onOpenPlan && (
            <button type="button" onClick={onOpenPlan} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap">
              <Crown className="w-3.5 h-3.5" />
              Mudar Plano
            </button>
          )}
        </div>
      ) : (
        <form
          onSubmit={handleAdd}
          className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-5 flex flex-col sm:flex-row gap-3"
        >
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nome da base de dados (ex.: main_db)"
          className="flex-1 px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#1F2937] border border-slate-300 dark:border-[#374151] text-sm text-slate-900 dark:text-white"
        />
        <input
          type="text"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          placeholder="Ligações de (%)"
          className="sm:w-44 px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#1F2937] border border-slate-300 dark:border-[#374151] text-sm font-mono text-slate-900 dark:text-white"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Nova Base de Dados
        </button>
        </form>
      )}

      <p className="text-xs text-slate-500 dark:text-[#C7CEE6] font-mono tabular-nums">
        {databases.length} / {databasesLimit} bases de dados utilizadas
      </p>

      <div className="space-y-3">
        {databases.length === 0 ? (
          <div className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-8 text-center text-sm text-slate-500 dark:text-[#C7CEE6]">
            Nenhuma base de dados criada.
          </div>
        ) : (
          databases.map((dbItem) => (
            <div
              key={dbItem.id}
              className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-4 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3">
                <Database className="w-5 h-5 text-[#2563EB] shrink-0" />
                <div>
                  <p className="font-mono font-semibold text-sm text-slate-900 dark:text-white">
                    {dbItem.name}
                  </p>
                  <p className="text-xs font-mono text-slate-500 dark:text-[#C7CEE6] tabular-nums">
                    {dbItem.host}:{dbItem.port} · user: {dbItem.username} · de: {dbItem.connectionsFrom}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onDelete(dbItem.id)}
                className="p-2 rounded-lg text-slate-500 hover:text-[#DC2626] hover:bg-red-500/10 cursor-pointer"
                aria-label="Apagar"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function SchedulesTab({ schedules, onCreate, onToggle, onDelete }) {
  const [name, setName] = useState('');
  const [cron, setCron] = useState('0 */6 * * *');
  const [action, setAction] = useState('restart');

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    await onCreate({ name: name.trim(), cron: cron.trim(), action });
    setName('');
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleAdd}
        className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-5 grid sm:grid-cols-12 gap-3"
      >
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex.: Reinício diário"
          className="sm:col-span-5 px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#1F2937] border border-slate-300 dark:border-[#374151] text-sm text-slate-900 dark:text-white"
        />
        <input
          type="text"
          required
          value={cron}
          onChange={(e) => setCron(e.target.value)}
          placeholder="0 */6 * * *"
          className="sm:col-span-3 px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#1F2937] border border-slate-300 dark:border-[#374151] text-sm font-mono text-slate-900 dark:text-white"
        />
        <select
          value={action}
          onChange={(e) => setAction(e.target.value)}
          className="sm:col-span-2 px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-[#1F2937] border border-slate-300 dark:border-[#374151] text-sm text-slate-900 dark:text-white"
        >
          <option value="restart">Reiniciar</option>
          <option value="backup">Cópia</option>
          <option value="start">Ligar</option>
          <option value="stop">Parar</option>
        </select>
        <button
          type="submit"
          className="sm:col-span-2 px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
        >
          Criar
        </button>
      </form>

      <div className="space-y-3">
        {schedules.length === 0 ? (
          <div className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-8 text-center text-sm text-slate-500 dark:text-[#C7CEE6]">
            Nenhum horário criado.
          </div>
        ) : (
          schedules.map((s) => (
            <div
              key={s.id}
              className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-4 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3">
                <Clock className="w-5 h-5 text-[#FFD94D] shrink-0" />
                <div>
                  <p className="font-semibold text-sm text-slate-900 dark:text-white">{s.name}</p>
                  <p className="text-xs font-mono text-slate-500 dark:text-[#C7CEE6]">
                    {s.cron} · {s.action} · {s.isActive ? 'Ativo' : 'Pausado'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onToggle(s.id, !s.isActive)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                    s.isActive
                      ? 'bg-[#22C55E]/20 text-[#22C55E]'
                      : 'bg-slate-200 dark:bg-[#1F2937] text-slate-600 dark:text-[#C7CEE6]'
                  }`}
                >
                  {s.isActive ? 'Ativo' : 'Ativar'}
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(s.id)}
                  className="p-2 rounded-lg text-slate-500 hover:text-[#DC2626] hover:bg-red-500/10 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function UsersTab({ subusers, onCreate, onDelete }) {
  const [email, setEmail] = useState('');
  const [roleLabel, setRoleLabel] = useState('Developer');

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!email.includes('@')) return;
    await onCreate({ email: email.trim(), roleLabel, permissionsCount: roleLabel === 'Admin' ? 28 : 12 });
    setEmail('');
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleAdd}
        className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-5 flex flex-col sm:flex-row gap-3"
      >
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="email@exemplo.com"
          className="flex-1 px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#1F2937] border border-slate-300 dark:border-[#374151] text-sm text-slate-900 dark:text-white"
        />
        <select
          value={roleLabel}
          onChange={(e) => setRoleLabel(e.target.value)}
          className="sm:w-40 px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-[#1F2937] border border-slate-300 dark:border-[#374151] text-sm text-slate-900 dark:text-white"
        >
          <option value="Developer">Developer</option>
          <option value="Moderator">Moderador</option>
          <option value="Admin">Admin</option>
        </select>
        <button
          type="submit"
          className="px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
        >
          Adicionar Utilizador
        </button>
      </form>

      <div className="space-y-3">
        {subusers.length === 0 ? (
          <div className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-8 text-center text-sm text-slate-500 dark:text-[#C7CEE6]">
            Sem utilizadores adicionais.
          </div>
        ) : (
          subusers.map((u) => (
            <div
              key={u.id}
              className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-4 flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Users className="w-5 h-5 text-[#C7CEE6] shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{u.email}</p>
                  <p className="text-xs text-slate-500 dark:text-[#C7CEE6] tabular-nums">
                    {u.roleLabel} · {u.permissionsCount} permissões
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onDelete(u.id)}
                className="p-2 rounded-lg text-slate-500 hover:text-[#DC2626] hover:bg-red-500/10 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function BackupsTab({ backups, backupsLimit = 0, onCreate, onToggleLock, onDelete, onOpenPlan }) {
  const [name, setName] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const handleAdd = async (e) => {
    e.preventDefault();
    setErrMsg('');
    try {
      await onCreate(name.trim() || `copia-${new Date().toISOString().slice(0, 10)}`);
      setName('');
    } catch (err) {
      setErrMsg(err?.message || 'Não foi possível criar a cópia.');
    }
  };

  return (
    <div className="space-y-5">
      {errMsg && (
        <div className="rounded-xl bg-red-500/15 border border-red-500/40 px-4 py-3 text-sm text-red-700 dark:text-red-200">
          {errMsg}
        </div>
      )}

      {backupsLimit === 0 ? (
        <div className="rounded-xl bg-white dark:bg-[#2A3446] border border-[#FFD94D]/40 p-6 space-y-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#FFD94D] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-slate-900 dark:text-white text-sm">
                Não podes criar cópias porque o teu limite é 0. Contacta o administrador.
              </p>
              <p className="text-xs text-slate-600 dark:text-[#C7CEE6] mt-1">
                Suporte WhatsApp: {SUPPORT_PHONE_DISPLAY}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {onOpenPlan && (
              <button type="button" onClick={onOpenPlan} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer">
                <Crown className="w-3.5 h-3.5" />
                Mudar Plano
              </button>
            )}
            <a
              href={WHATSAPP_SUPPORT_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#22C55E] hover:bg-emerald-600 text-white text-xs font-semibold"
            >
              Contactar Suporte ({SUPPORT_PHONE_DISPLAY})
            </a>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleAdd}
          className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-5 flex flex-col sm:flex-row gap-3"
        >
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nome da cópia (opcional)"
            className="flex-1 px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#1F2937] border border-slate-300 dark:border-[#374151] text-sm text-slate-900 dark:text-white"
          />
          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            Criar Cópia
          </button>
        </form>
      )}

      <p className="text-xs text-slate-500 dark:text-[#C7CEE6] font-mono tabular-nums">
        {backups.length} / {backupsLimit} cópias utilizadas
      </p>

      <div className="space-y-3">
        {backups.length === 0 ? (
          <div className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-8 text-center text-sm text-slate-500 dark:text-[#C7CEE6]">
            Sem cópias guardadas.
          </div>
        ) : (
          backups.map((b) => (
            <div
              key={b.id}
              className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-4 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Archive className="w-5 h-5 text-[#22C55E] shrink-0" />
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">{b.name}</p>
                  <p className="text-xs font-mono text-slate-500 dark:text-[#C7CEE6] tabular-nums">
                    {b.sizeMb} MiB · {b.checksum} · {b.isLocked ? 'Protegida' : 'Desbloqueada'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onToggleLock(b.id, !b.isLocked)}
                  className="p-2 rounded-lg text-slate-600 dark:text-[#C7CEE6] hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
                >
                  {b.isLocked ? <Lock className="w-4 h-4 text-[#FFD94D]" /> : <Unlock className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  disabled={b.isLocked}
                  onClick={() => onDelete(b.id)}
                  className="p-2 rounded-lg text-slate-500 hover:text-[#DC2626] hover:bg-red-500/10 disabled:opacity-30 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function NetworkTab({ server, onSaveNetwork }) {
  const [notes, setNotes] = useState(server.notes || '');
  const [port, setPort] = useState(String(server.port));
  const [publicUrl, setPublicUrl] = useState(server.publicUrl || '');
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleSave = async () => {
    await onSaveNetwork({
      notes,
      port: Number(port) || server.port,
      publicUrl: publicUrl.trim() || server.publicUrl,
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 1600);
  };

  const handleCopy = () => {
    navigator.clipboard?.writeText(`${server.node}:${port}`).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500 dark:text-[#C7CEE6]">Node e Porta</p>
            <div className="mt-1 flex items-center gap-2">
              <p className="font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                {server.node}:{port}
              </p>
              <button
                type="button"
                onClick={handleCopy}
                className="p-1.5 rounded-md text-slate-500 hover:text-[#2563EB] cursor-pointer"
                aria-label="Copiar endereço"
              >
                {copied ? <Check className="w-4 h-4 text-[#22C55E]" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSave}
            className="px-5 py-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            Principal
          </button>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-[#374151]">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#C7CEE6] mb-1.5">
              Porta (process.env.SERVER_PORT || process.env.PORT || 1003)
            </label>
            <input
              type="number"
              min={1000}
              max={65535}
              value={port}
              onChange={(e) => setPort(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#1F2937] border border-slate-300 dark:border-[#374151] font-mono text-sm text-slate-900 dark:text-white tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#C7CEE6] mb-1.5">
              Link público
            </label>
            <input
              type="text"
              value={publicUrl}
              onChange={(e) => setPublicUrl(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#1F2937] border border-slate-300 dark:border-[#374151] font-mono text-sm text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-[#C7CEE6] mb-1.5">
            Notas
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notas desta alocação..."
            className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#1F2937] border border-slate-300 dark:border-[#374151] text-sm text-slate-900 dark:text-white"
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-[#374151]">
          <div className="rounded-lg bg-[#0A0A0A] border border-[#374151] px-3 py-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] text-[#C7CEE6]">Link público do servidor</p>
              <p className="font-mono text-xs text-[#FFD94D] truncate">{publicUrl || server.publicUrl}</p>
            </div>
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(publicUrl || server.publicUrl || '').catch(() => {})}
              className="p-1.5 rounded text-[#C7CEE6] hover:text-white cursor-pointer shrink-0"
              aria-label="Copiar link público"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="rounded-lg bg-[#0A0A0A] border border-[#374151] px-3 py-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] text-[#C7CEE6]">Link da API</p>
              <p className="font-mono text-xs text-[#22C55E] truncate">{`${window.location.origin}/api`}</p>
            </div>
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(`${window.location.origin}/api`).catch(() => {})}
              className="p-1.5 rounded text-[#C7CEE6] hover:text-white cursor-pointer shrink-0"
              aria-label="Copiar link da API"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <p className="text-sm text-slate-600 dark:text-[#C7CEE6]">
            Estás a usar 1 de {server.allocationsLimit || 1} alocações
          </p>
          <div className="flex items-center gap-3">
            {saved && <span className="text-xs text-[#22C55E] font-medium">Guardado!</span>}
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              Guardar Notas
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function StartupTab({ server, envVars, onSaveStartup, onCreateVar, onUpdateVar, onDeleteVar }) {
  const [command, setCommand] = useState(server.startupCommand || 'npm install && node index.js');
  const [dockerImage, setDockerImage] = useState(server.dockerImage || 'ghcr.io/pterodactyl/yolks:nodejs_20');
  const [saved, setSaved] = useState(false);
  const [newKey, setNewKey] = useState('');
  const [newVal, setNewVal] = useState('');

  const handleSaveCmd = async (e) => {
    e.preventDefault();
    await onSaveStartup(command, dockerImage);
    setSaved(true);
    setTimeout(() => setSaved(false), 1600);
  };

  const handleAddVar = async (e) => {
    e.preventDefault();
    if (!newKey.trim()) return;
    await onCreateVar({ key: newKey.trim(), value: newVal });
    setNewKey('');
    setNewVal('');
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSaveCmd}
        className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-6 space-y-4"
      >
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#C7CEE6] mb-1.5">
              Comando de Arranque
            </label>
            <input
              type="text"
              required
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0A0A0A] border border-[#374151] font-mono text-sm text-[#22C55E]"
            />
            <p className="mt-1.5 text-[11px] text-slate-500 dark:text-[#C7CEE6]">
              Comando universal: <button type="button" onClick={() => setCommand('node start.js')} className="font-mono text-[#22C55E] underline cursor-pointer">node start.js</button> (instala dependências na 1.ª vez e liga qualquer bot; depois salta o install).
            </p>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#C7CEE6] mb-1.5">
              Imagem Docker
            </label>
            <select
              value={dockerImage}
              onChange={(e) => setDockerImage(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#1F2937] border border-slate-300 dark:border-[#374151] font-mono text-xs text-slate-900 dark:text-white"
            >
              <option value="ghcr.io/pterodactyl/yolks:nodejs_20">Node.js 20</option>
              <option value="ghcr.io/pterodactyl/yolks:nodejs_22">Node.js 22</option>
              <option value="ghcr.io/pterodactyl/yolks:python_3.12">Python 3.12</option>
              <option value="ghcr.io/pterodactyl/yolks:java_21">Java 21 Minecraft</option>
            </select>
          </div>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="rounded-lg bg-[#0A0A0A] border border-[#374151] px-3 py-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] text-[#C7CEE6]">Link público do servidor</p>
              <p className="font-mono text-xs text-[#FFD94D] truncate">{server.publicUrl}</p>
            </div>
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(server.publicUrl || '').catch(() => {})}
              className="p-1.5 rounded text-[#C7CEE6] hover:text-white cursor-pointer shrink-0"
              aria-label="Copiar link público"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="rounded-lg bg-[#0A0A0A] border border-[#374151] px-3 py-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] text-[#C7CEE6]">Link da API</p>
              <p className="font-mono text-xs text-[#22C55E] truncate">{`${window.location.origin}/api`}</p>
            </div>
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(`${window.location.origin}/api`).catch(() => {})}
              className="p-1.5 rounded text-[#C7CEE6] hover:text-white cursor-pointer shrink-0"
              aria-label="Copiar link da API"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <div className="flex items-center justify-end gap-3">
          {saved && <span className="text-xs text-[#22C55E]">Guardado!</span>}
          <button
            type="submit"
            className="px-5 py-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
          >
            Guardar Arranque
          </button>
        </div>
      </form>

      <div className="space-y-4">
        <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
          Variáveis de Ambiente
        </h3>

        <form
          onSubmit={handleAddVar}
          className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-4 flex flex-col sm:flex-row gap-3"
        >
          <input
            type="text"
            required
            value={newKey}
            onChange={(e) => setNewKey(e.target.value.toUpperCase())}
            placeholder="CHAVE_ENV"
            className="sm:w-52 px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-[#1F2937] border border-slate-300 dark:border-[#374151] font-mono text-sm text-slate-900 dark:text-white"
          />
          <input
            type="text"
            value={newVal}
            onChange={(e) => setNewVal(e.target.value)}
            placeholder="valor"
            className="flex-1 px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-[#1F2937] border border-slate-300 dark:border-[#374151] font-mono text-sm text-slate-900 dark:text-white"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            Adicionar
          </button>
        </form>

        <div className="grid md:grid-cols-2 gap-4">
          {envVars.map((env) => (
            <EnvVarCard key={env.id} env={env} onUpdate={onUpdateVar} onDelete={onDeleteVar} />
          ))}
        </div>
      </div>
    </div>
  );
}

function EnvVarCard({ env, onUpdate, onDelete }) {
  const [val, setVal] = useState(env.value || '');
  const [saved, setSaved] = useState(false);

  return (
    <div className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs font-bold text-[#FFD94D]">{env.key}</span>
        <button
          type="button"
          onClick={() => onDelete(env.id)}
          className="text-slate-400 hover:text-[#DC2626] cursor-pointer"
          aria-label={`Remover ${env.key}`}
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="flex gap-2">
        <input
          type="text"
          value={val}
          onChange={(e) => setVal(e.target.value)}
          className="flex-1 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#1F2937] border border-slate-300 dark:border-[#374151] font-mono text-xs text-slate-900 dark:text-white"
        />
        <button
          type="button"
          onClick={async () => {
            await onUpdate(env.id, val);
            setSaved(true);
            setTimeout(() => setSaved(false), 1200);
          }}
          className="px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-medium cursor-pointer"
        >
          {saved ? 'OK' : 'Guardar'}
        </button>
      </div>
      {env.description && (
        <p className="text-[11px] text-slate-500 dark:text-[#C7CEE6]">{env.description}</p>
      )}
    </div>
  );
}

export function SettingsTab({ server, onRename, onReinstall, onDelete }) {
  const [name, setName] = useState(server.name);
  const [renamed, setRenamed] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null);

  const handleRename = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    await onRename(name.trim());
    setRenamed(true);
    setTimeout(() => setRenamed(false), 1600);
  };

  return (
    <div className="grid md:grid-cols-2 gap-5">
      <form
        onSubmit={handleRename}
        className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-6 space-y-4"
      >
        <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
          Mudar Nome do Servidor
        </h3>
        <input
          type="text"
          required
          maxLength={64}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#1F2937] border border-slate-300 dark:border-[#374151] text-sm text-slate-900 dark:text-white"
        />
        <div className="flex items-center justify-end gap-3">
          {renamed && <span className="text-xs text-[#22C55E]">Nome guardado!</span>}
          <button
            type="submit"
            className="px-5 py-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
          >
            Guardar
          </button>
        </div>
      </form>

      <div className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-6 space-y-3">
        <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
          Armazenamento Persistente
        </h3>
        <div className="space-y-1.5 text-xs font-mono text-slate-600 dark:text-[#C7CEE6]">
          <p>
            Pasta: <span className="text-white">servidores/{server.folderName}/</span>
          </p>
          <p>
            Sessão auth: <span className="text-[#22C55E]">servidores/{server.folderName}/auth/session.json</span>
          </p>
          <p>
            Link público: <span className="text-[#FFD94D]">{server.publicUrl}</span>
          </p>
        </div>
      </div>

      <div className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-6 space-y-3">
        <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white inline-flex items-center gap-2">
          <RefreshCw className="w-4 h-4 text-[#FFD94D]" />
          Reinstalar Servidor
        </h3>
        <p className="text-sm text-slate-600 dark:text-[#C7CEE6]">
          Repõe o arranque padrão. Os teus ficheiros e a pasta <code className="font-mono">auth/</code> não são apagados.
        </p>
        <button
          type="button"
          onClick={() => setConfirmAction('reinstall')}
          className="px-5 py-2 rounded-lg bg-[#4B5563] hover:bg-gray-600 text-white text-sm font-semibold cursor-pointer"
        >
          Reinstalar
        </button>
      </div>

      <div className="rounded-xl bg-white dark:bg-[#2A3446] border border-red-500/40 p-6 space-y-3">
        <h3 className="font-display font-bold text-lg text-[#DC2626] inline-flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" />
          Apagar Servidor
        </h3>
        <p className="text-sm text-slate-600 dark:text-[#C7CEE6]">
          Única ação que remove o servidor, a pasta em disco e a sessão do bot.
        </p>
        <button
          type="button"
          onClick={() => setConfirmAction('delete')}
          className="px-5 py-2 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-sm font-semibold cursor-pointer"
        >
          Apagar Servidor
        </button>
      </div>

      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="max-w-sm w-full rounded-xl bg-[#111827] border border-[#374151] p-6 space-y-4">
            <h4 className="font-display font-bold text-lg text-white">
              {confirmAction === 'delete' ? 'Confirmar: Apagar Servidor?' : 'Reinstalar servidor?'}
            </h4>
            <p className="text-sm text-[#C7CEE6]">
              {confirmAction === 'delete'
                ? `Tens a certeza que queres apagar "${server.name}" e toda a pasta servidores/${server.folderName}/?`
                : `O servidor "${server.name}" será reinstalado mantendo a pasta auth/.`}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 rounded-lg border border-[#374151] text-sm text-[#C7CEE6] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  const act = confirmAction;
                  setConfirmAction(null);
                  if (act === 'delete') await onDelete();
                  else await onReinstall();
                }}
                className={`px-4 py-2 rounded-lg text-white text-sm font-semibold cursor-pointer ${
                  confirmAction === 'delete' ? 'bg-[#DC2626] hover:bg-red-700' : 'bg-[#2563EB] hover:bg-blue-700'
                }`}
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function ActivityTab({ activity }) {
  return (
    <div className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] overflow-hidden">
      {activity.length === 0 ? (
        <div className="p-8 text-center text-sm text-slate-500 dark:text-[#C7CEE6]">
          Sem registos de atividade.
        </div>
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-[#374151]">
          {activity.map((item) => {
            const ts = item.createdAt ? new Date(item.createdAt).toLocaleString('pt-PT') : 'Agora';
            return (
              <div
                key={item.id}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <p className="text-sm text-slate-900 dark:text-white">
                    <span className="font-mono text-xs text-[#2563EB] dark:text-[#FFD94D] mr-2">
                      {item.event}
                    </span>
                    {item.detail}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-[#C7CEE6] mt-0.5">
                    {item.actor} · {item.ip}
                  </p>
                </div>
                <span className="text-xs font-mono text-slate-500 dark:text-[#C7CEE6] tabular-nums shrink-0">
                  {ts}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function UsageTab({ server, onOpenPlan }) {
  const usedGb = Number(server.bandwidthUsedGb ?? 0.92);
  const limitGb = Number(server.bandwidthLimitGb || 50);
  const pct = Math.min(100, Math.max(0.5, (usedGb / limitGb) * 100));
  const usedLabel = usedGb.toFixed(2).replace('.', ',');
  const infoRows = [
    { label: 'Identificador', value: server.shortId || (server.uuid || server.id || '').slice(0, 8).toUpperCase() },
    { label: 'Node', value: `Node #${server.nodeNum || 15}` },
    { label: 'Memória', value: `${server.ramMb || 512} MB` },
    { label: 'Disco', value: `${server.diskMb || 5120} MB` },
    { label: 'CPU', value: `${server.cpuLimit || 100}%` },
    { label: 'Cópias', value: String(server.backupsLimit ?? 0) },
    { label: 'Bases de Dados', value: String(server.databasesLimit ?? 0) },
    { label: 'Alocações', value: String(server.allocationsLimit || 1) },
  ];

  return (
    <div className="space-y-5">
      <div className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BarChart3 className="w-5 h-5 text-[#2563EB]" />
            <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              Informações do Servidor
            </h3>
          </div>
          {onOpenPlan && (
            <button
              type="button"
              onClick={onOpenPlan}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5" />
              Mudar Plano
            </button>
          )}
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {infoRows.map((row) => (
            <div
              key={row.label}
              className="rounded-lg bg-slate-50 dark:bg-[#1F2937] border border-slate-200 dark:border-[#374151] p-3.5"
            >
              <p className="text-[11px] font-medium text-slate-500 dark:text-[#C7CEE6] uppercase tracking-wide">
                {row.label}
              </p>
              <p className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                {row.value}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
            Banda de Saída Mensal {limitGb}GB
          </h3>
          <span className="font-mono text-sm font-semibold text-[#2563EB] dark:text-[#FFD94D] tabular-nums">
            Usado {usedLabel}GB
          </span>
        </div>

        <div className="h-3.5 w-full rounded-full bg-slate-200 dark:bg-[#1F2937] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#2563EB] transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-[#C7CEE6]">
          <span className="font-mono tabular-nums">
            Usado {usedLabel}GB de {limitGb}GB ({pct.toFixed(1)}%)
          </span>
          <span className="font-semibold text-slate-800 dark:text-white">
            Velocidade normal 30Mbps · Limitada 2Mbps
          </span>
        </div>

        <p className="text-xs text-slate-500 dark:text-[#C7CEE6] border-t border-slate-200 dark:border-[#374151] pt-3">
          Renovação mensal automática: a banda de saída reinicia para 0GB no dia 1 de cada mês.
        </p>
      </div>
    </div>
  );
}

