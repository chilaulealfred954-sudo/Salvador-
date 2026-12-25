import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { Search, Layers, LogOut, Sun, Moon, X } from 'lucide-react';
import { auth } from './firebase/config.js';
import {
  getCachedProfile,
  getCachedServers,
  setCachedServers,
  clearCachedActiveSessionOnly,
  syncUserProfile,
  updateUserTheme,
  fetchServers,
  createServer,
  deleteServerApi,
  changeServerPlan,
  transferServerNode,
  purchaseCreditsApi,
  deleteAccountApi,
  setCachedProfile,
  openUserWebSocket,
  measureHttpPingMs,
  DEFAULT_SITE_CONFIG,
  fetchSiteConfig,
  fetchMyPayments,
} from './services/hostApi.js';
import ErrorBoundary from './components/ErrorBoundary.tsx';
import { LunesLogo } from './components/Icons.jsx';
import LandingPage from './components/LandingPage.jsx';
import AuthPage from './components/AuthPage.jsx';
import Dashboard from './components/Dashboard.jsx';
import ServerOverview from './components/ServerOverview.jsx';
import ServerPanel from './components/ServerPanel.jsx';
import OwnerPanel from './components/OwnerPanel.jsx';
import SupportButton, { buildWhatsappUrl } from './components/SupportButton.jsx';
import AssistantWidget from './components/AssistantWidget.jsx';

export default function App() {
  const initialCachedProfile = getCachedProfile();
  const [user, setUser] = useState<any>(initialCachedProfile);
  const [profile, setProfile] = useState<any>(initialCachedProfile);
  const [servers, setServers] = useState<any[]>(
    initialCachedProfile?.uid ? getCachedServers(initialCachedProfile.uid) : []
  );

  const [view, setView] = useState<'landing' | 'auth' | 'dashboard' | 'overview' | 'server' | 'owner'>(() =>
    window.location.pathname === '/dono' ? 'owner' : 'landing'
  );
  const [selectedServerId, setSelectedServerId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState<boolean>(false);

  const [theme, setTheme] = useState<string>(initialCachedProfile?.theme || 'dark');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [realPingMs, setRealPingMs] = useState<number | null>(null);
  const [siteConfig, setSiteConfig] = useState<any>({ ...DEFAULT_SITE_CONFIG });
  const [myPayments, setMyPayments] = useState<any[]>([]);

  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    fetchSiteConfig()
      .then((cfg: any) => {
        const inner = cfg?.siteConfig || cfg;
        if (inner && typeof inner === 'object') {
          setSiteConfig({ ...DEFAULT_SITE_CONFIG, ...inner });
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const name = siteConfig?.siteName || 'PORTAL MOZ HOST';
    document.title = `${name} — Hospedagem rápida em Moçambique`;
  }, [siteConfig?.siteName]);

  useEffect(() => {
    const onPop = () => {
      if (window.location.pathname === '/dono') {
        setView('owner');
      } else {
        setView((curr) => (curr === 'owner' ? 'landing' : curr));
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const handleOpenOwner = useCallback(() => {
    window.history.pushState({}, '', '/dono');
    setView('owner');
  }, []);

  const handleExitOwner = useCallback(() => {
    window.history.pushState({}, '', '/');
    setView(user?.uid ? 'dashboard' : 'landing');
  }, [user?.uid]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Measure real HTTP /ping RTT every 30s (keeps bots awake 24/7)
  useEffect(() => {
    measureHttpPingMs().then((ms) => {
      if (ms != null) setRealPingMs(ms);
    });
    const timer = setInterval(() => {
      measureHttpPingMs().then((ms) => {
        if (ms != null) setRealPingMs(ms);
      });
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  // Pre-connect ONE persistent WebSocket right after login — ALREADY OPEN before entering any server!
  useEffect(() => {
    const uid = user?.uid;
    if (!uid) {
      wsRef.current?.close();
      wsRef.current = null;
      return;
    }

    const ws = openUserWebSocket(
      uid,
      (msg: any) => {
        if (msg.type === 'ws_pong' && typeof msg.clientTs === 'number') {
          setRealPingMs(Math.max(1, Math.round(performance.now() - msg.clientTs)));
          return;
        }
        if (msg.type === 'site_config_updated' && msg.siteConfig) {
          setSiteConfig((prev: any) => ({ ...DEFAULT_SITE_CONFIG, ...prev, ...msg.siteConfig }));
          return;
        }
        if (msg.type === 'payment_updated' && msg.payment?.id) {
          setMyPayments((prev) => {
            const exists = prev.some((p) => p.id === msg.payment.id);
            if (!exists) return [msg.payment, ...prev];
            return prev.map((p) => (p.id === msg.payment.id ? { ...p, ...msg.payment } : p));
          });
          return;
        }
        if (msg.type === 'user_notification') {
          setProfile((prev: any) => {
            if (!prev) return prev;
            const next = {
              ...prev,
              ...(typeof msg.coins === 'number' ? { coins: msg.coins } : {}),
              ...(Array.isArray(msg.invoices) ? { invoices: msg.invoices } : {}),
              ...(Array.isArray(msg.notifications) ? { notifications: msg.notifications } : {}),
              ...(msg.notification && !Array.isArray(msg.notifications)
                ? { notifications: [msg.notification, ...(prev.notifications || [])].slice(0, 30) }
                : {}),
            };
            setCachedProfile(next);
            return next;
          });
          return;
        }
        if (msg.type === 'server_updated' && msg.server?.id) {
          setServers((prev) => {
            const exists = prev.some((s) => s.id === msg.server.id);
            const next = exists
              ? prev.map((s) => (s.id === msg.server.id ? { ...s, ...msg.server } : s))
              : [msg.server, ...prev];
            setCachedServers(uid, next);
            return next;
          });
          return;
        }
        if (msg.type === 'servers_snapshot' && Array.isArray(msg.servers)) {
          setServers((prev) => {
            const byId = new Map(prev.map((s) => [s.id, s]));
            const merged = msg.servers.map((incoming: any) => ({
              ...(byId.get(incoming.id) || {}),
              ...incoming,
              files: byId.get(incoming.id)?.files || incoming.files || [],
            }));
            setCachedServers(uid, merged);
            return merged;
          });
          return;
        }
        if (!msg.serverId) return;
        setServers((prev) =>
          prev.map((srv) => {
            if (srv.id !== msg.serverId) return srv;
            if (msg.type === 'log' && msg.entry) {
              const currLogs = Array.isArray(srv.consoleLogs) ? srv.consoleLogs : [];
              if (currLogs.some((l: any) => l.id === msg.entry.id)) return srv;
              return { ...srv, consoleLogs: [...currLogs.slice(-149), msg.entry] };
            }
            if (msg.type === 'status') {
              return {
                ...srv,
                status: msg.status,
                pid: msg.pid ?? srv.pid,
                memoryMb: msg.memoryMb ?? srv.memoryMb,
                uptimeSeconds: msg.uptimeSeconds ?? srv.uptimeSeconds,
                depsInstalled: msg.depsInstalled ?? srv.depsInstalled,
              };
            }
            if (msg.type === 'metrics') {
              if (typeof msg.pingMs === 'number') setRealPingMs(msg.pingMs);
              return {
                ...srv,
                pid: msg.pid ?? srv.pid,
                memoryMb: msg.memoryMb ?? srv.memoryMb,
                uptimeSeconds: msg.uptimeSeconds ?? srv.uptimeSeconds,
              };
            }
            if (msg.type === 'files_updated' && Array.isArray(msg.files)) {
              return { ...srv, files: msg.files };
            }
            if (msg.type === 'clear') {
              return { ...srv, consoleLogs: [] };
            }
            return srv;
          })
        );
      },
      (socket: WebSocket) => {
        socket.send(JSON.stringify({ type: 'ws_ping', clientTs: performance.now() }));
      }
    );

    wsRef.current = ws;

    const pingInterval = setInterval(() => {
      if (ws.readyState === 1) {
        ws.send(JSON.stringify({ type: 'ws_ping', clientTs: performance.now() }));
      }
    }, 5000);

    return () => {
      clearInterval(pingInterval);
      try {
        ws.close();
      } catch {}
    };
  }, [user?.uid]);

  // Background Google auth listener — zero blocking!
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!nextUser) return;
      setUser(nextUser);
      const cachedList = getCachedServers(nextUser.uid);
      if (cachedList.length) {
        setServers((curr) => (curr.length ? curr : cachedList));
      }
      try {
        const [prof, srvList, pays] = await Promise.all([
          syncUserProfile(nextUser),
          fetchServers(nextUser.uid),
          fetchMyPayments(nextUser.uid).catch(() => []),
        ]);
        setProfile(prof);
        setServers(srvList || []);
        const payArr = Array.isArray(pays) ? pays : Array.isArray(pays?.payments) ? pays.payments : [];
        setMyPayments(payArr);
        if (prof?.theme === 'light' || prof?.theme === 'dark') {
          setTheme(prof.theme);
        }
        setView((curr) => (curr === 'auth' ? 'dashboard' : curr));
      } catch {}
    });
    return () => unsubscribe();
  }, []);

  const handleToggleTheme = async () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (user?.uid) {
      await updateUserTheme(user.uid, next).catch(() => {});
    }
  };

  const handleOpenPanel = () => {
    if (user?.uid) {
      setView('dashboard');
      fetchServers(user.uid)
        .then((list) => setServers(list || []))
        .catch(() => {});
    } else {
      setView('auth');
    }
  };

  const handleLogout = async () => {
    clearCachedActiveSessionOnly();
    wsRef.current?.close();
    wsRef.current = null;
    await signOut(auth).catch(() => {});
    setUser(null);
    setProfile(null);
    setMyPayments([]);
    setSelectedServerId(null);
    setSearchOpen(false);
    setSearchQuery('');
    setSwitcherOpen(false);
    setView('landing');
  };

  const handleAuthenticated = async (authUser: any) => {
    setUser(authUser);
    const cachedList = getCachedServers(authUser.uid);
    if (cachedList.length) setServers(cachedList);
    setView('dashboard');
    try {
      const [prof, srvList, pays] = await Promise.all([
        syncUserProfile(authUser),
        fetchServers(authUser.uid),
        fetchMyPayments(authUser.uid).catch(() => []),
      ]);
      setProfile(prof);
      setServers(srvList || []);
      const payArr = Array.isArray(pays) ? pays : Array.isArray(pays?.payments) ? pays.payments : [];
      setMyPayments(payArr);
    } catch {}
  };

  const handleCreateServer = async (payload: any) => {
    if (!user?.uid) throw new Error('Inicia sessão primeiro.');
    const created = await createServer(user.uid, {
      ...payload,
      actorEmail: user.email || profile?.email || user.uid,
    });
    setServers((prev) => {
      const next = [created, ...prev.filter((s) => s.id !== created.id)];
      setCachedServers(user.uid, next);
      return next;
    });
    return created;
  };

  const handleServerUpdated = useCallback(
    (updated: any) => {
      setServers((prev) => {
        const next = prev.map((s) => (s.id === updated.id ? { ...s, ...updated } : s));
        if (user?.uid) setCachedServers(user.uid, next);
        return next;
      });
    },
    [user?.uid]
  );

  const handleServerDeleted = useCallback(
    (serverId: string) => {
      setServers((prev) => {
        const next = prev.filter((s) => s.id !== serverId);
        if (user?.uid) setCachedServers(user.uid, next);
        return next;
      });
      setSelectedServerId(null);
      setView('dashboard');
    },
    [user?.uid]
  );

  const handleBuyCredits = useCallback(
    async (payload: any) => {
      if (!user?.uid) throw new Error('Inicia sessão primeiro.');
      const res = await purchaseCreditsApi(user.uid, payload);
      const nextUser = res?.user || res;
      if (nextUser?.uid) {
        setProfile(nextUser);
        setCachedProfile(nextUser);
      }
      return res;
    },
    [user?.uid]
  );

  const handleDeleteAccount = useCallback(async () => {
    if (!user?.uid) return;
    await deleteAccountApi(user.uid);
    await handleLogout();
  }, [user?.uid]);

  const handleSendWsCommand = useCallback((serverId: string, command: string) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify({ type: 'command', serverId, command, clientTs: Date.now() }));
      return true;
    }
    return false;
  }, []);

  const handlePaymentSubmitted = useCallback((payment: any) => {
    if (!payment?.id) return;
    setMyPayments((prev) => [payment, ...prev.filter((p) => p.id !== payment.id)]);
  }, []);

  const selectedServer = servers.find((s) => s.id === selectedServerId) || null;
  const displayName =
    profile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'Utilizador';
  const photoURL = profile?.photoURL || user?.photoURL || '';
  const initials = displayName.slice(0, 2).toUpperCase();

  const siteName = siteConfig?.siteName || 'PORTAL MOZ HOST';
  const showMoonLogo = siteConfig?.showMoonLogo !== false;
  const supportPhone = siteConfig?.whatsappSupport || '864562241';
  const maintenanceActive = Boolean(siteConfig?.maintenanceMode) && view !== 'owner';

  return (
    <ErrorBoundary>
      {maintenanceActive ? (
        <div
          className="min-h-screen flex flex-col items-center justify-center p-6 text-center text-white"
          style={{ backgroundColor: siteConfig?.bgColor || '#0B1026' }}
        >
          {showMoonLogo && <LunesLogo className="w-20 h-20 mb-5" />}
          <h1 className="font-display font-bold text-3xl text-white">{siteName}</h1>
          <p className="mt-3 text-sm sm:text-base text-[#C7CEE6] max-w-md">
            {siteConfig?.maintenanceMessage || 'Estamos em manutenção rápida. Voltamos em breve!'}
          </p>
          <a
            href={buildWhatsappUrl(supportPhone)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#22C55E] hover:bg-green-600 text-white text-sm font-bold transition-colors"
          >
            Suporte WhatsApp: {supportPhone}
          </a>
        </div>
      ) : (
        <>
          {view === 'landing' && (
            <LandingPage
              theme={theme}
              user={user}
              siteConfig={siteConfig}
              onToggleTheme={handleToggleTheme}
              onOpenPanel={handleOpenPanel}
              onGetStarted={handleOpenPanel}
            />
          )}

          {view === 'auth' && (
            <AuthPage onBack={() => setView('landing')} onAuthenticated={handleAuthenticated} />
          )}

          {(view === 'dashboard' || view === 'overview' || view === 'server') && (
            <div className="min-h-screen flex flex-col bg-slate-100 text-slate-900 dark:bg-[#1F2937] dark:text-white transition-colors duration-200">
              <header className="sticky top-0 z-30 bg-white dark:bg-[#111827] border-b border-slate-200 dark:border-[#374151]">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedServerId(null);
                      setView('dashboard');
                    }}
                    className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {showMoonLogo && <LunesLogo className="w-8 h-8 shrink-0" />}
                    <span className="font-display font-bold text-lg text-slate-900 dark:text-white">
                      {siteName}
                    </span>
                  </button>

              {searchOpen && (
                <div className="hidden sm:flex items-center flex-1 max-w-sm bg-slate-100 dark:bg-[#1F2937] border border-slate-300 dark:border-[#374151] rounded-lg px-3">
                  <Search className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    autoFocus
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      if (view !== 'dashboard') setView('dashboard');
                    }}
                    placeholder="Pesquisar servidores..."
                    className="w-full px-2 py-1.5 bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSearchOpen(false);
                    }}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setSearchOpen((v) => !v)}
                  aria-label="Pesquisar"
                  className="p-2 rounded-lg text-slate-600 dark:text-[#C7CEE6] hover:bg-slate-100 dark:hover:bg-[#1F2937] hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setSwitcherOpen((v) => !v)}
                    aria-label="Servidores"
                    className="p-2 rounded-lg text-slate-600 dark:text-[#C7CEE6] hover:bg-slate-100 dark:hover:bg-[#1F2937] hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    <Layers className="w-4 h-4" />
                  </button>

                  {switcherOpen && (
                    <div className="absolute right-0 mt-2 w-64 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-[#374151] shadow-xl p-2 space-y-1 z-40">
                      <p className="px-2.5 py-1 text-xs font-medium text-slate-500 dark:text-[#C7CEE6]">
                        Meus Servidores
                      </p>
                      {servers.length === 0 ? (
                        <p className="px-2.5 py-2 text-xs text-slate-400">Sem servidores</p>
                      ) : (
                        servers.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              setSelectedServerId(s.id);
                              setView('overview');
                              setSwitcherOpen(false);
                            }}
                            className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-[#2A3446] text-xs cursor-pointer"
                          >
                            <p className="font-semibold text-slate-900 dark:text-white truncate">
                              {s.name}
                            </p>
                            <p className="font-mono text-[11px] text-slate-500 dark:text-[#C7CEE6] truncate">
                              {s.node}:{s.port}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleToggleTheme}
                  aria-label="Alternar tema"
                  className="p-2 rounded-lg text-slate-600 dark:text-[#C7CEE6] hover:bg-slate-100 dark:hover:bg-[#1F2937] hover:text-[#FFD94D] transition-colors cursor-pointer"
                >
                  {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedServerId(null);
                    setView('dashboard');
                  }}
                  title={displayName}
                  className="ml-1 shrink-0 cursor-pointer"
                >
                  {photoURL ? (
                    <img
                      src={photoURL}
                      alt={displayName}
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 rounded-full object-cover border border-[#FFD94D]"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-[#2563EB] text-white text-xs font-bold flex items-center justify-center">
                      {initials}
                    </div>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Sair"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-[#C7CEE6] hover:bg-red-500/15 hover:text-[#DC2626] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-4 h-4" />
                  <span className="hidden sm:inline">Sair</span>
                </button>
              </div>
            </div>
          </header>

          <main className="flex-1">
            {view === 'dashboard' && (
              <Dashboard
                profile={profile}
                user={user}
                servers={servers}
                searchQuery={searchQuery}
                siteConfig={siteConfig}
                myPayments={myPayments}
                onPaymentSubmitted={handlePaymentSubmitted}
                onSelectServer={(srv: any) => {
                  setSelectedServerId(srv.id);
                  setView('overview');
                }}
                onCreateServer={handleCreateServer}
                onOpenOwner={handleOpenOwner}
                onLogout={handleLogout}
                onBuyCredits={handleBuyCredits}
                onDeleteAccount={handleDeleteAccount}
                createOpen={createOpen}
                setCreateOpen={setCreateOpen}
              />
            )}

            {view === 'overview' && selectedServer && (
              <ServerOverview
                uid={user?.uid}
                server={selectedServer}
                servers={servers}
                siteConfig={siteConfig}
                onPaymentSubmitted={handlePaymentSubmitted}
                onBack={() => {
                  setSelectedServerId(null);
                  setView('dashboard');
                }}
                onOpenPanel={() => setView('server')}
                onChangePlan={async (planId: string) => {
                  const updated = await changeServerPlan(
                    user?.uid,
                    selectedServer.id,
                    planId,
                    user?.email || profile?.email || user?.uid
                  );
                  if (updated) handleServerUpdated(updated);
                }}
                onTransferNode={async () => {
                  const updated = await transferServerNode(
                    user?.uid,
                    selectedServer.id,
                    user?.email || profile?.email || user?.uid
                  );
                  if (updated) handleServerUpdated(updated);
                }}
                onDeleteServer={async () => {
                  await deleteServerApi(user?.uid, selectedServer.id);
                  handleServerDeleted(selectedServer.id);
                }}
              />
            )}

            {view === 'server' && selectedServer && (
              <ServerPanel
                uid={user?.uid}
                actorEmail={user?.email || profile?.email || user?.uid}
                server={selectedServer}
                realPingMs={realPingMs}
                onSendWsCommand={handleSendWsCommand}
                onBack={() => {
                  setSelectedServerId(null);
                  setView('dashboard');
                }}
                onBackToOverview={() => setView('overview')}
                onServerUpdated={handleServerUpdated}
                onServerDeleted={handleServerDeleted}
              />
            )}
          </main>

          <footer className="py-5 text-center text-xs font-mono text-slate-500 dark:text-[#C7CEE6]/70 border-t border-slate-200 dark:border-[#374151] mt-10">
            Pterodactyl © 2015-2026
          </footer>

          <AssistantWidget userName={displayName} />
        </div>
      )}
        </>
      )}

      {view === 'owner' && (
        <OwnerPanel
          onBackHome={handleExitOwner}
          onSiteConfigUpdated={(nextCfg: any) => {
            if (nextCfg && typeof nextCfg === 'object') {
              setSiteConfig({ ...DEFAULT_SITE_CONFIG, ...nextCfg });
            }
          }}
        />
      )}

      <SupportButton whatsappNumber={supportPhone} />
    </ErrorBoundary>
  );
}
