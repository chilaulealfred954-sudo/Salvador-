import { useCallback, useState } from 'react';
import {
  ArrowLeft,
  Terminal,
  Folder,
  Database,
  Clock,
  Users,
  Archive,
  Network,
  BarChart3,
  Rocket,
  Settings,
  Activity,
} from 'lucide-react';
import {
  fetchServerById,
  fetchServerFiles,
  fetchFileContent,
  saveServerFile,
  uploadZipWithProgress,
  deleteServerFileApi,
  serverFileAction,
  sendPowerAction,
  sendConsoleCommand,
  updateServer,
  reinstallServerApi,
  deleteServerApi,
  addSubItem,
  patchSubItem,
  deleteSubItem,
} from '../services/hostApi.js';
import ConsoleTab from './tabs/ConsoleTab.jsx';
import FilesTab from './tabs/FilesTab.jsx';
import {
  DatabasesTab,
  SchedulesTab,
  UsersTab,
  BackupsTab,
  NetworkTab,
  UsageTab,
  StartupTab,
  SettingsTab,
  ActivityTab,
} from './tabs/ManagementTabs.jsx';

// Ordem exata do painel lunes.host (11 abas)
const TABS = [
  { id: 'console', label: 'Consola', Icon: Terminal },
  { id: 'files', label: 'Ficheiros', Icon: Folder },
  { id: 'databases', label: 'Bases de Dados', Icon: Database },
  { id: 'schedules', label: 'Horários', Icon: Clock },
  { id: 'users', label: 'Utilizadores', Icon: Users },
  { id: 'backups', label: 'Cópias', Icon: Archive },
  { id: 'network', label: 'Rede', Icon: Network },
  { id: 'usage', label: 'Uso', Icon: BarChart3 },
  { id: 'startup', label: 'Arranque', Icon: Rocket },
  { id: 'settings', label: 'Definições', Icon: Settings },
  { id: 'activity', label: 'Atividade', Icon: Activity },
];

export default function ServerPanel({
  uid,
  actorEmail,
  server,
  realPingMs,
  onSendWsCommand,
  onBack,
  onBackToOverview,
  onServerUpdated,
  onServerDeleted,
}) {
  const [activeTab, setActiveTab] = useState('console');

  const refreshServer = useCallback(async () => {
    const fresh = await fetchServerById(uid, server.id).catch(() => null);
    if (fresh) onServerUpdated(fresh);
  }, [uid, server.id, onServerUpdated]);

  const refreshFiles = useCallback(async () => {
    const rows = await fetchServerFiles(uid, server.id).catch(() => null);
    if (rows) onServerUpdated({ ...server, files: rows });
  }, [uid, server, onServerUpdated]);

  const handleDownloadSingleFile = async (name) => {
    const res = await fetch(
      `/api/servers/${encodeURIComponent(server.id)}/download-file?name=${encodeURIComponent(name)}`,
      { headers: { 'x-user-id': uid } }
    );
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData?.error || 'Falha ao baixar ficheiro.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name.split('/').pop() || 'ficheiro.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBackToOverview || onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-[#2A3446] border border-slate-300 dark:border-[#374151] text-xs font-medium text-slate-700 dark:text-[#C7CEE6] hover:text-white hover:bg-[#2563EB] hover:border-[#2563EB] transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {onBackToOverview ? 'Gerir Servidor' : 'Servidores'}
          </button>
          <h1 className="font-display font-bold text-xl text-slate-900 dark:text-white truncate">
            {server.name}
          </h1>
        </div>
        <span className="font-mono text-xs text-slate-500 dark:text-[#C7CEE6] tabular-nums">
          {server.node}:{server.port}
        </span>
      </div>

      <nav
        aria-label="Abas do servidor"
        className="flex items-center gap-1 overflow-x-auto pb-1 border-b border-slate-200 dark:border-[#374151]"
      >
        {TABS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveTab(id);
                if (id === 'files') refreshFiles();
                if (id === 'activity' || id === 'usage') refreshServer();
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-sm font-medium rounded-t-lg border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'border-[#2563EB] text-[#2563EB] dark:text-white bg-slate-100 dark:bg-[#2A3446]'
                  : 'border-transparent text-slate-600 dark:text-[#C7CEE6] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-[#2A3446]/50'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {label}
            </button>
          );
        })}
      </nav>

      <div>
        {activeTab === 'console' && (
          <ConsoleTab
            server={server}
            logs={server.consoleLogs || []}
            status={server.status || 'offline'}
            uptimeSeconds={server.uptimeSeconds || 0}
            realPingMs={realPingMs}
            workerMemoryMb={server.memoryMb}
            onPowerAction={async (action) => {
              const updated = await sendPowerAction(uid, server.id, action, actorEmail);
              if (updated) onServerUpdated({ ...server, ...updated });
            }}
            onSendCommand={async (cmd) => {
              const sentViaWs = onSendWsCommand(server.id, cmd);
              if (!sentViaWs) {
                await sendConsoleCommand(uid, server.id, cmd, actorEmail);
              }
            }}
          />
        )}

        {activeTab === 'files' && (
          <FilesTab
            serverFolder={server.folderName}
            files={server.files || []}
            onUploadZip={async (file, onProgress) => {
              const res = await uploadZipWithProgress(uid, server.id, file, actorEmail, onProgress);
              onServerUpdated({
                ...server,
                files: res.files || server.files,
                startupCommand: res.hasPackageJson ? 'npm install && node index.js' : server.startupCommand,
              });
              return res;
            }}
            onReadFile={(name) => fetchFileContent(uid, server.id, name)}
            onDownloadFile={handleDownloadSingleFile}
            onSaveFile={async (payload) => {
              const next = await saveServerFile(uid, server.id, { ...payload, actorEmail });
              onServerUpdated({ ...server, files: next });
            }}
            onFileAction={async (payload) => {
              const res = await serverFileAction(uid, server.id, { ...payload, actorEmail });
              if (res?.files) {
                onServerUpdated({ ...server, files: res.files });
              } else {
                await refreshFiles();
              }
              return res;
            }}
            onDeleteFile={async (name) => {
              const next = await deleteServerFileApi(uid, server.id, name);
              onServerUpdated({ ...server, files: next });
            }}
            onRefresh={refreshFiles}
          />
        )}

        {activeTab === 'databases' && (
          <DatabasesTab
            databases={server.databases || []}
            databasesLimit={server.databasesLimit ?? 0}
            onOpenPlan={onBackToOverview}
            onCreate={async (data) => {
              const next = await addSubItem(uid, server.id, 'databases', { ...data, actorEmail });
              onServerUpdated({ ...server, databases: next });
            }}
            onDelete={async (itemId) => {
              const next = await deleteSubItem(uid, server.id, 'databases', itemId);
              onServerUpdated({ ...server, databases: next });
            }}
          />
        )}

        {activeTab === 'schedules' && (
          <SchedulesTab
            schedules={server.schedules || []}
            onCreate={async (data) => {
              const next = await addSubItem(uid, server.id, 'schedules', { ...data, actorEmail });
              onServerUpdated({ ...server, schedules: next });
            }}
            onToggle={async (itemId, isActive) => {
              const next = await patchSubItem(uid, server.id, 'schedules', itemId, { isActive });
              onServerUpdated({ ...server, schedules: next });
            }}
            onDelete={async (itemId) => {
              const next = await deleteSubItem(uid, server.id, 'schedules', itemId);
              onServerUpdated({ ...server, schedules: next });
            }}
          />
        )}

        {activeTab === 'users' && (
          <UsersTab
            subusers={server.subusers || []}
            onCreate={async (data) => {
              const next = await addSubItem(uid, server.id, 'subusers', { ...data, actorEmail });
              onServerUpdated({ ...server, subusers: next });
            }}
            onDelete={async (itemId) => {
              const next = await deleteSubItem(uid, server.id, 'subusers', itemId);
              onServerUpdated({ ...server, subusers: next });
            }}
          />
        )}

        {activeTab === 'backups' && (
          <BackupsTab
            backups={server.backups || []}
            backupsLimit={server.backupsLimit ?? 0}
            onOpenPlan={onBackToOverview}
            onCreate={async (bkpName) => {
              const next = await addSubItem(uid, server.id, 'backups', { name: bkpName, actorEmail });
              onServerUpdated({ ...server, backups: next });
            }}
            onToggleLock={async (itemId, isLocked) => {
              const next = await patchSubItem(uid, server.id, 'backups', itemId, { isLocked });
              onServerUpdated({ ...server, backups: next });
            }}
            onDelete={async (itemId) => {
              const next = await deleteSubItem(uid, server.id, 'backups', itemId);
              onServerUpdated({ ...server, backups: next });
            }}
          />
        )}

        {activeTab === 'network' && (
          <NetworkTab
            server={server}
            onSaveNetwork={async (payload) => {
              const updated = await updateServer(uid, server.id, { ...payload, actorEmail });
              onServerUpdated(updated);
            }}
          />
        )}

        {activeTab === 'usage' && (
          <UsageTab server={server} onOpenPlan={onBackToOverview} />
        )}

        {activeTab === 'startup' && (
          <StartupTab
            server={server}
            envVars={server.envVars || []}
            onSaveStartup={async (startupCommand, dockerImage) => {
              const updated = await updateServer(uid, server.id, { startupCommand, dockerImage, actorEmail });
              onServerUpdated(updated);
            }}
            onCreateVar={async (data) => {
              const next = await addSubItem(uid, server.id, 'envVars', { ...data, actorEmail });
              onServerUpdated({ ...server, envVars: next });
            }}
            onUpdateVar={async (itemId, value) => {
              const next = await patchSubItem(uid, server.id, 'envVars', itemId, { value });
              onServerUpdated({ ...server, envVars: next });
            }}
            onDeleteVar={async (itemId) => {
              const next = await deleteSubItem(uid, server.id, 'envVars', itemId);
              onServerUpdated({ ...server, envVars: next });
            }}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsTab
            server={server}
            onRename={async (newName) => {
              const updated = await updateServer(uid, server.id, { name: newName, actorEmail });
              onServerUpdated(updated);
            }}
            onReinstall={async () => {
              const updated = await reinstallServerApi(uid, server.id, actorEmail);
              onServerUpdated(updated);
            }}
            onDelete={async () => {
              await deleteServerApi(uid, server.id);
              onServerDeleted(server.id);
            }}
          />
        )}

        {activeTab === 'activity' && <ActivityTab activity={server.activity || []} />}
      </div>
    </div>
  );
}
