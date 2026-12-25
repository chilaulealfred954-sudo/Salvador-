import { useEffect, useRef, useState } from 'react';
import {
  FileText,
  Folder,
  Upload,
  FilePlus,
  FolderPlus,
  Trash2,
  Download,
  RefreshCw,
  X,
  Save,
  MoreVertical,
  Edit3,
  FolderInput,
  Shield,
  Copy,
  Archive,
} from 'lucide-react';

function formatSize(bytes) {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

function formatDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('pt-PT', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export default function FilesTab({
  serverFolder,
  files,
  onUploadZip,
  onSaveFile,
  onReadFile,
  onDeleteFile,
  onFileAction,
  onDownloadFile,
  onRefresh,
}) {
  const fileInputRef = useRef(null);
  const menuRef = useRef(null);
  const [creating, setCreating] = useState(null);
  const [newName, setNewName] = useState('');
  const [newContent, setNewContent] = useState('');
  const [editing, setEditing] = useState(null);
  const [editContent, setEditContent] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [statusLabel, setStatusLabel] = useState('');
  const [notice, setNotice] = useState({ type: 'info', text: '' });
  const [menuFile, setMenuFile] = useState(null);
  const [actionModal, setActionModal] = useState(null); // { type, file, value }
  const [confirmDelete, setConfirmDelete] = useState(null);

  useEffect(() => {
    const onOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuFile(null);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const handleUploadChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setNotice({ type: 'info', text: '' });
    try {
      if (file.name.toLowerCase().endsWith('.zip')) {
        setUploadProgress(0);
        setStatusLabel('A enviar... 0%');
        const res = await onUploadZip(file, (pct) => {
          setUploadProgress(pct);
          setStatusLabel(pct < 100 ? `A enviar... ${pct}%` : 'A extrair pasta...');
        });
        setUploadProgress(100);
        setStatusLabel('Extração concluída');
        const movedInfo = res?.flattenedFolder
          ? ` Pasta "${res.flattenedFolder}/" movida para a raiz.`
          : '';
        setNotice({
          type: 'success',
          text: `Extração concluída (${res?.count || 0} ficheiros). ZIP apagado.${movedInfo}`,
        });
      } else {
        const text = await file.text();
        await onSaveFile({ name: file.name, content: text.slice(0, 200000), isFolder: false });
        setNotice({ type: 'success', text: `Ficheiro "${file.name}" guardado.` });
      }
    } catch (err) {
      setNotice({
        type: 'error',
        text: err?.message || 'Erro ao enviar ou extrair o ficheiro.',
      });
    } finally {
      setBusy(false);
      setTimeout(() => {
        setUploadProgress(null);
        setStatusLabel('');
      }, 1200);
      e.target.value = '';
    }
  };

  const handleOpenFile = async (f) => {
    if (f.isFolder) return;
    setBusy(true);
    try {
      const data = await onReadFile(f.name);
      setEditing(f);
      setEditContent(data?.content ?? '');
    } catch (err) {
      setNotice({ type: 'error', text: err?.message || 'Não foi possível abrir o ficheiro.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = async (f) => {
    try {
      if (onDownloadFile) {
        await onDownloadFile(f.name);
      } else {
        const data = await onReadFile(f.name);
        const blob = new Blob([data?.content || ''], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = f.name.split('/').pop() || 'ficheiro.txt';
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      setNotice({ type: 'error', text: err?.message || 'Falha ao baixar o ficheiro.' });
    }
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    try {
      await onSaveFile({
        name: newName.trim(),
        content: creating === 'folder' ? '' : newContent,
        isFolder: creating === 'folder',
      });
      setCreating(null);
      setNewName('');
      setNewContent('');
    } catch (err) {
      setNotice({ type: 'error', text: err?.message || 'Erro ao criar.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      await onSaveFile({ name: editing.name, content: editContent, isFolder: false });
      setEditing(null);
      setNotice({ type: 'success', text: `"${editing.name}" guardado.` });
    } catch (err) {
      setNotice({ type: 'error', text: err?.message || 'Erro ao guardar.' });
    } finally {
      setBusy(false);
    }
  };

  const runDirectAction = async (payload, okMsg) => {
    if (!onFileAction) return;
    setBusy(true);
    try {
      await onFileAction(payload);
      setNotice({ type: 'success', text: okMsg });
    } catch (err) {
      setNotice({ type: 'error', text: err?.message || 'Falha na operação.' });
    } finally {
      setBusy(false);
    }
  };

  const handleActionModalSubmit = async (e) => {
    e.preventDefault();
    if (!actionModal) return;
    const { type, file, value } = actionModal;
    const cleanVal = String(value || '').trim();
    if (!cleanVal) return;

    const payloadMap = {
      rename: { action: 'rename', name: file.name, targetName: cleanVal },
      move: { action: 'move', name: file.name, targetName: cleanVal },
      copy: { action: 'copy', name: file.name, targetName: cleanVal },
      chmod: { action: 'chmod', name: file.name, mode: cleanVal },
    };
    const msgMap = {
      rename: `Renomeado para "${cleanVal}".`,
      move: `Movido para "${cleanVal}".`,
      copy: `Cópia criada em "${cleanVal}".`,
      chmod: `Permissões de "${file.name}" atualizadas para ${cleanVal}.`,
    };
    setActionModal(null);
    await runDirectAction(payloadMap[type], msgMap[type]);
  };

  const modalTitles = {
    rename: 'Renomear',
    move: 'Mover',
    copy: 'Copiar',
    chmod: 'Permissões',
  };
  const modalLabels = {
    rename: 'Novo nome ou caminho:',
    move: 'Novo destino (ex.: pasta/ficheiro.js):',
    copy: 'Nome da cópia:',
    chmod: 'Modo octal (ex.: 0644 ou 0755):',
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-[#111827] border border-slate-300 dark:border-[#374151] text-xs sm:text-sm font-mono text-slate-700 dark:text-[#C7CEE6] truncate">
            /home/container/
          </div>
          <span className="hidden md:inline font-mono text-[11px] text-slate-500 dark:text-[#C7CEE6]/70 truncate">
            servidores/{serverFolder}/
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".zip,.js,.json,.txt,.py,.env,.properties,.yml,.yaml,.md"
            onChange={handleUploadChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => {
              setCreating('folder');
              setNewName('');
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#4B5563] hover:bg-gray-600 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
          >
            <FolderPlus className="w-4 h-4" />
            Criar Pasta
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-4 h-4" />
            Upload
          </button>
          <button
            type="button"
            onClick={() => {
              setCreating('file');
              setNewName('');
              setNewContent('');
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
          >
            <FilePlus className="w-4 h-4" />
            Novo Ficheiro
          </button>
          <button
            type="button"
            onClick={onRefresh}
            aria-label="Atualizar"
            className="p-2 rounded-lg bg-slate-200 dark:bg-[#2A3446] hover:bg-slate-300 dark:hover:bg-[#374151] text-slate-700 dark:text-white border border-slate-300 dark:border-[#374151] cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Barra de progresso rápida de envio e extração ZIP */}
      {uploadProgress !== null && (
        <div className="rounded-xl bg-[#111827] border border-[#374151] p-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-mono text-white">
            <span>{statusLabel}</span>
            <span className="tabular-nums text-[#22C55E]">{uploadProgress}%</span>
          </div>
          <div className="h-2 w-full rounded-full bg-[#1F2937] overflow-hidden">
            <div
              className="h-full bg-[#2563EB] transition-all duration-150"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {notice.text && (
        <div
          className={`rounded-lg px-4 py-2.5 text-xs flex items-center justify-between gap-2 border ${
            notice.type === 'error'
              ? 'bg-red-500/15 border-red-500/40 text-red-700 dark:text-red-200'
              : 'bg-[#22C55E]/15 border-[#22C55E]/40 text-emerald-800 dark:text-emerald-100'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice({ type: 'info', text: '' })} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Tabela Nome / Tamanho / Data / Menu ⋮ */}
      <div className="rounded-xl bg-white dark:bg-[#2A3446] border border-slate-200 dark:border-[#374151] overflow-visible">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-[#374151] text-xs font-medium text-slate-500 dark:text-[#C7CEE6]">
              <th className="py-3 px-4">Nome</th>
              <th className="py-3 px-4 text-right w-28">Tamanho</th>
              <th className="py-3 px-4 text-right w-36 hidden sm:table-cell">Data</th>
              <th className="py-3 px-4 text-right w-14"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-[#374151]">
            {files.length === 0 ? (
              <tr>
                <td colSpan={4} className="p-8 text-center text-sm text-slate-500 dark:text-[#C7CEE6]">
                  Pasta vazia. Usa Upload (ZIP extrai sozinho) ou Novo Ficheiro.
                </td>
              </tr>
            ) : (
              files.map((f) => {
                const isOpen = menuFile?.id === f.id;
                return (
                  <tr key={f.id} className="hover:bg-slate-50 dark:hover:bg-[#1F2937]/60 transition-colors">
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => handleOpenFile(f)}
                        className="flex items-center gap-2.5 text-left cursor-pointer"
                      >
                        {f.isFolder ? (
                          <Folder className="w-4 h-4 text-[#FFD94D] shrink-0" />
                        ) : (
                          <FileText className="w-4 h-4 text-[#C7CEE6] shrink-0" />
                        )}
                        <span className="font-mono text-sm text-slate-900 dark:text-white break-all">
                          {f.name}
                        </span>
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-slate-500 dark:text-[#C7CEE6] tabular-nums whitespace-nowrap">
                      {f.isFolder ? '—' : formatSize(f.sizeBytes)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-slate-500 dark:text-[#C7CEE6] tabular-nums hidden sm:table-cell whitespace-nowrap">
                      {formatDate(f.modifiedAt)}
                    </td>
                    <td className="py-3 px-4 text-right relative">
                      <div ref={isOpen ? menuRef : null} className="inline-block text-left">
                        <button
                          type="button"
                          onClick={() => setMenuFile(isOpen ? null : f)}
                          aria-label={`Mais ações para ${f.name}`}
                          className="p-1.5 rounded-md text-slate-500 dark:text-[#C7CEE6] hover:bg-slate-200 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>

                        {isOpen && (
                          <div className="absolute right-4 top-10 z-40 w-44 rounded-lg bg-white text-slate-800 shadow-2xl border border-slate-200 py-1.5 text-sm">
                            <button
                              type="button"
                              onClick={() => {
                                setMenuFile(null);
                                setActionModal({ type: 'rename', file: f, value: f.name });
                              }}
                              className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-slate-100 cursor-pointer text-left"
                            >
                              <Edit3 className="w-3.5 h-3.5 text-slate-500" />
                              Renomear
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMenuFile(null);
                                setActionModal({ type: 'move', file: f, value: f.name });
                              }}
                              className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-slate-100 cursor-pointer text-left"
                            >
                              <FolderInput className="w-3.5 h-3.5 text-slate-500" />
                              Mover
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMenuFile(null);
                                setActionModal({ type: 'chmod', file: f, value: f.mode || '0644' });
                              }}
                              className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-slate-100 cursor-pointer text-left"
                            >
                              <Shield className="w-3.5 h-3.5 text-slate-500" />
                              Permissões
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMenuFile(null);
                                const parts = f.name.split('.');
                                const copyName =
                                  parts.length > 1
                                    ? `${parts.slice(0, -1).join('.')}-copia.${parts[parts.length - 1]}`
                                    : `${f.name}-copia`;
                                setActionModal({ type: 'copy', file: f, value: copyName });
                              }}
                              className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-slate-100 cursor-pointer text-left"
                            >
                              <Copy className="w-3.5 h-3.5 text-slate-500" />
                              Copiar
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMenuFile(null);
                                runDirectAction(
                                  { action: 'archive', name: f.name },
                                  `"${f.name}" arquivado em .zip.`
                                );
                              }}
                              className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-slate-100 cursor-pointer text-left"
                            >
                              <Archive className="w-3.5 h-3.5 text-slate-500" />
                              Arquivar
                            </button>
                            {!f.isFolder && (
                              <button
                                type="button"
                                onClick={() => {
                                  setMenuFile(null);
                                  handleDownload(f);
                                }}
                                className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-slate-100 cursor-pointer text-left"
                              >
                                <Download className="w-3.5 h-3.5 text-slate-500" />
                                Baixar
                              </button>
                            )}
                            <div className="my-1 border-t border-slate-200" />
                            <button
                              type="button"
                              onClick={() => {
                                setMenuFile(null);
                                setConfirmDelete(f);
                              }}
                              className="w-full px-3.5 py-2 flex items-center gap-2.5 text-[#DC2626] font-medium hover:bg-red-50 cursor-pointer text-left"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Apagar
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Criar Pasta / Novo Ficheiro */}
      {creating && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-[#374151] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                {creating === 'folder' ? 'Criar Pasta' : 'Novo Ficheiro'}
              </h3>
              <button type="button" onClick={() => setCreating(null)} className="p-1 text-slate-500 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={creating === 'folder' ? 'comandos' : 'bot.js'}
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#1F2937] border border-slate-300 dark:border-[#374151] text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#2563EB]"
              />
              {creating === 'file' && (
                <textarea
                  rows={8}
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  placeholder="// Código JavaScript..."
                  className="w-full p-3 rounded-lg bg-[#0A0A0A] border border-[#374151] text-xs font-mono text-[#22C55E] focus:outline-none focus:border-[#2563EB]"
                />
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreating(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-[#374151] text-sm text-slate-700 dark:text-[#C7CEE6] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Criar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Renomear / Mover / Copiar / Permissões */}
      {actionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-xl bg-[#111827] border border-[#374151] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-white">
                {modalTitles[actionModal.type]}
              </h3>
              <button type="button" onClick={() => setActionModal(null)} className="p-1 text-[#C7CEE6] hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleActionModalSubmit} className="space-y-4">
              <div>
                <label className="block text-xs text-[#C7CEE6] mb-1.5">
                  {modalLabels[actionModal.type]}
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={actionModal.value}
                  onChange={(e) => setActionModal((curr) => ({ ...curr, value: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#1F2937] border border-[#374151] font-mono text-sm text-white focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActionModal(null)}
                  className="px-4 py-2 rounded-lg border border-[#374151] text-sm text-[#C7CEE6] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Confirmar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Confirmar Apagar */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-xl bg-[#111827] border border-[#374151] p-6 space-y-4">
            <h3 className="font-display font-bold text-lg text-white">Apagar ficheiro?</h3>
            <p className="text-sm text-[#C7CEE6]">
              Queres mesmo apagar <span className="font-mono text-white">{confirmDelete.name}</span>?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 rounded-lg border border-[#374151] text-sm text-[#C7CEE6] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = confirmDelete;
                  setConfirmDelete(null);
                  await onDeleteFile(target.name);
                  setNotice({ type: 'success', text: `"${target.name}" apagado.` });
                }}
                className="px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-sm font-semibold cursor-pointer"
              >
                Apagar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Editor de ficheiro */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-3xl rounded-xl bg-[#111827] border border-[#374151] overflow-hidden flex flex-col max-h-[88vh]">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#374151]">
              <span className="font-mono text-sm text-white truncate">{editing.name}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSaveEdit}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  Guardar
                </button>
                <button type="button" onClick={() => setEditing(null)} className="p-1.5 text-[#C7CEE6] hover:text-white cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <textarea
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              spellCheck={false}
              className="w-full flex-1 min-h-[340px] p-4 bg-[#0A0A0A] text-[#22C55E] font-mono text-xs sm:text-sm leading-relaxed focus:outline-none resize-none"
            />
          </div>
        </div>
      )}
    </div>
  );
}
