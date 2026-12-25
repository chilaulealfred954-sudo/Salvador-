import { useState } from 'react';
import { Sun, Moon, Menu, X, Check, ArrowRight } from 'lucide-react';
import { LunesLogo, DiscordIcon, XSocialIcon, GithubIcon } from './Icons.jsx';
import { DEFAULT_SITE_CONFIG } from '../services/hostApi.js';
import { buildWhatsappUrl } from './SupportButton.jsx';

const HERO_IMG = '/src/assets/images/lunes_hero_scene_1798117615542.jpg';
const NODES_IMG = '/src/assets/images/lunes_server_nodes_1798117614887.jpg';

const STARS = [
  { top: '8%', left: '11%', size: 2, delay: '0s' },
  { top: '16%', left: '26%', size: 3, delay: '0.8s' },
  { top: '11%', left: '68%', size: 2, delay: '1.4s' },
  { top: '24%', left: '85%', size: 3, delay: '0.3s' },
  { top: '32%', left: '7%', size: 2, delay: '1.2s' },
  { top: '40%', left: '92%', size: 2, delay: '2.0s' },
  { top: '19%', left: '49%', size: 2, delay: '1.7s' },
  { top: '47%', left: '19%', size: 2, delay: '0.5s' },
  { top: '45%', left: '77%', size: 3, delay: '1.1s' },
];

const PLANS = [
  {
    name: 'Plano Lunar Grátis',
    price: '€0',
    period: '/mês',
    audience: 'Para bots Node.js, Python e testes',
    ram: '1 GB RAM DDR4',
    cpu: '100% CPU',
    disk: '5 GB Disco NVMe',
    extras: '1 alocação · Sessão auth persistente',
    highlighted: false,
  },
  {
    name: 'Plano Órbita Pro',
    price: '€3',
    period: '/mês',
    audience: 'Para bots ativos 24/24 sem dormir',
    ram: '4 GB RAM DDR4',
    cpu: '200% CPU',
    disk: '20 GB Disco NVMe',
    extras: 'Cópias de segurança · Upload ZIP rápido',
    highlighted: true,
  },
  {
    name: 'Plano Eclipse Max',
    price: '€7',
    period: '/mês',
    audience: 'Para servidores Minecraft e comunidades',
    ram: '8 GB RAM DDR4',
    cpu: '400% CPU',
    disk: '40 GB Disco NVMe',
    extras: 'Prioridade de rede · Reinício automático',
    highlighted: false,
  },
];

const CAREERS = [
  {
    role: 'Engenheiro de Infraestrutura',
    location: 'Remoto · Tempo inteiro',
    summary: 'Gestão de nodes Linux, contentores Pterodactyl e baixa latência europeia.',
  },
  {
    role: 'Especialista Node.js e Python',
    location: 'Remoto · Tempo inteiro',
    summary: 'Otimização das imagens de arranque, sessões persistentes e arranque instantâneo.',
  },
  {
    role: 'Apoio à Comunidade',
    location: 'Remoto · Part-time',
    summary: 'Suporte direto no Discord para criadores de bots e servidores Minecraft.',
  },
];

function formatRamLabel(mb) {
  const n = Number(mb) || 0;
  return n >= 1024 ? `${(n / 1024).toFixed(n % 1024 === 0 ? 0 : 1)} GB RAM` : `${n} MB RAM`;
}

export default function LandingPage({ theme, onToggleTheme, onOpenPanel, onGetStarted, user, siteConfig }) {
  const sc = { ...DEFAULT_SITE_CONFIG, ...(siteConfig || {}) };
  const supportPhone = sc.whatsappSupport || '864562241';
  const supportUrl = buildWhatsappUrl(supportPhone);
  const discordUrl = sc.discordUrl || 'https://discord.com';
  const xUrl = sc.xUrl || 'https://x.com';
  const githubUrl = sc.githubUrl || 'https://github.com';
  const mtPerCredit = Number(sc.mtPerCredit) > 0 ? Number(sc.mtPerCredit) : 0.65;

  const displayPlans =
    Array.isArray(sc.plans) && sc.plans.length
      ? sc.plans.slice(0, 6).map((p, idx) => {
          const isFree = Number(p.priceCredits || 0) === 0 && Number(p.priceMt || 0) === 0;
          const priceMt =
            Number(p.priceMt) > 0
              ? Number(p.priceMt)
              : isFree
                ? 0
                : Math.max(35, Math.round(Number(p.priceCredits || 0) * mtPerCredit));
          return {
            id: p.id || `plan-${idx}`,
            name: p.name || p.label || `Plano ${idx + 1}`,
            price: isFree ? '0 MT' : `${priceMt} MT`,
            period: isFree ? '/grátis' : '/mês',
            audience: isFree
              ? 'Para bots Node.js, Python e testes'
              : `${p.priceCredits || 0} créditos/mês · Sem apagar dados`,
            ram: formatRamLabel(p.ramMb),
            cpu: `${p.cpu || 100}% CPU`,
            disk: `${p.diskMb >= 1024 ? `${(p.diskMb / 1024).toFixed(p.diskMb % 1024 === 0 ? 0 : 1)} GB` : `${p.diskMb || 512} MB`} Disco NVMe`,
            extras: `${p.backupsLimit || 0} backups · ${p.databasesLimit || 0} DB`,
            highlighted: idx === 1 || (sc.plans.length >= 3 && idx === Math.floor(sc.plans.length / 2)),
          };
        })
      : PLANS;

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [appliedRole, setAppliedRole] = useState(null);
  const [applyEmail, setApplyEmail] = useState('');
  const [applyDone, setApplyDone] = useState(false);
  const [heroError, setHeroError] = useState(false);
  const [nodesError, setNodesError] = useState(false);

  const handleApplySubmit = (e) => {
    e.preventDefault();
    if (!applyEmail.includes('@')) return;
    setApplyDone(true);
    setTimeout(() => {
      setAppliedRole(null);
      setApplyEmail('');
      setApplyDone(false);
    }, 1500);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0B1026] dark:text-white transition-colors duration-200 overflow-x-hidden">
      {/* Topo editável pelo Dono (padrão #1E2A8A igual lunes.host) */}
      <header
        className="relative z-30 border-b border-white/15 text-white"
        style={{ backgroundColor: sc.headerColor || '#1E2A8A' }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {sc.showMoonLogo !== false && <LunesLogo className="w-8 h-8 shrink-0" />}
            <span className="font-display font-bold text-lg tracking-tight text-white">
              {sc.siteName || 'PORTAL MOZ HOST'}
            </span>
          </button>

          <div className="hidden md:flex items-center gap-6">
            <nav className="flex items-center gap-6 text-sm font-medium text-white/90">
              <a href="#precos" className="hover:text-[#FFD94D] transition-colors whitespace-nowrap shrink-0">
                Preços
              </a>
              <a href="#carreiras" className="hover:text-[#FFD94D] transition-colors whitespace-nowrap shrink-0">
                Carreiras
              </a>
              <a href="#comunidade" className="hover:text-[#FFD94D] transition-colors whitespace-nowrap shrink-0">
                Comunidade
              </a>
              <button
                type="button"
                onClick={onOpenPanel}
                className="px-4 py-1.5 rounded-full text-[#0B1026] font-bold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                style={{ backgroundColor: sc.accentColor || '#FFD94D' }}
              >
                Painel
              </button>
            </nav>

            <div className="flex items-center gap-1.5 border-l border-white/20 pl-4">
              <a
                href={discordUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Discord"
                className="p-2 rounded-lg text-white/90 hover:text-white hover:bg-white/10 transition-colors"
              >
                <DiscordIcon className="w-4 h-4" />
              </a>
              <a
                href={xUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="X"
                className="p-2 rounded-lg text-white/90 hover:text-white hover:bg-white/10 transition-colors"
              >
                <XSocialIcon className="w-3.5 h-3.5" />
              </a>
              <a
                href={githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="GitHub"
                className="p-2 rounded-lg text-white/90 hover:text-white hover:bg-white/10 transition-colors"
              >
                <GithubIcon className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label="Alternar tema"
                className="p-2 rounded-lg text-white hover:text-[#FFD94D] hover:bg-white/10 transition-colors cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 md:hidden">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Alternar tema"
              className="p-2 rounded-lg text-white hover:bg-white/10 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Menu"
              className="p-2 rounded-lg text-white hover:bg-white/10 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B1026] px-4 py-4 space-y-3">
            <a
              href="#precos"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-2 text-sm font-medium text-slate-700 dark:text-[#C7CEE6]"
            >
              Preços
            </a>
            <a
              href="#carreiras"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-2 text-sm font-medium text-slate-700 dark:text-[#C7CEE6]"
            >
              Carreiras
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenPanel();
              }}
              className="block w-full text-left py-2 text-sm font-medium text-slate-900 dark:text-white"
            >
              {user ? 'Abrir Painel' : 'Painel'}
            </button>
            <div className="flex items-center gap-4 pt-2 border-t border-slate-200 dark:border-white/10 text-slate-600 dark:text-white/85">
              <DiscordIcon className="w-5 h-5" />
              <XSocialIcon className="w-4 h-4" />
              <GithubIcon className="w-5 h-5" />
            </div>
          </div>
        )}
      </header>

      {/* Hero Lunar */}
      <section
        className="relative text-white overflow-hidden"
        style={{ backgroundColor: sc.bgColor || '#0B1026' }}
      >
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          {STARS.map((s, i) => (
            <span
              key={i}
              className="star-twinkle absolute rounded-full bg-white"
              style={{
                top: s.top,
                left: s.left,
                width: `${s.size}px`,
                height: `${s.size}px`,
                animationDelay: s.delay,
              }}
            />
          ))}
        </div>

        <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 pt-12 sm:pt-16 pb-2 text-center">
          <h1
            className="font-display font-bold tracking-tight text-white leading-[1.08]"
            style={{ fontSize: 'clamp(2.5rem, 6vw, 4.25rem)', textWrap: 'balance' }}
          >
            {sc.heroTitle || sc.siteName || 'PORTAL MOZ HOST'}
          </h1>
          <p className="mt-4 text-base sm:text-xl text-[#C7CEE6] max-w-xl mx-auto">
            {sc.heroSubtitle || 'Hospedagem rápida em Moçambique para bots, Node.js, Python e servidores Minecraft com M-Pesa e e-Mola.'}
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <a
              href="#precos"
              className="px-8 py-3.5 rounded-full text-[#0B1026] text-sm font-extrabold tracking-wide uppercase transition-transform hover:scale-105 whitespace-nowrap shrink-0 shadow-lg shadow-black/30"
              style={{ backgroundColor: sc.accentColor || '#FFD94D' }}
            >
              {sc.ctaPlansText || 'VER PLANOS'}
            </a>
            <button
              type="button"
              onClick={onGetStarted}
              className="px-8 py-3.5 rounded-full text-[#0B1026] text-sm font-extrabold tracking-wide uppercase transition-transform hover:scale-105 cursor-pointer whitespace-nowrap shrink-0 shadow-lg shadow-black/30"
              style={{ backgroundColor: sc.accentColor || '#FFD94D' }}
            >
              {sc.ctaStartText || 'COMEÇAR AGORA'}
            </button>
          </div>
          <p className="mt-4 text-xs sm:text-sm text-[#C7CEE6]">
            Suporte:{' '}
            <a
              href={supportUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono font-semibold text-[#22C55E] hover:underline"
            >
              {supportPhone}
            </a>
            {' · '}M-Pesa: <span className="font-mono text-[#FFD94D]">{sc.mpesaNumber || '857449489'}</span>
            {' · '}e-Mola: <span className="font-mono text-[#FF8C42]">{sc.emolaNumber || '864562241'}</span>
          </p>
        </div>

        <div className="relative max-w-5xl mx-auto mt-2 px-0 sm:px-4">
          {!heroError ? (
            <img
              src={HERO_IMG}
              alt="Lua amarela com crateras, nuvens brancas, dois satélites com ondas laranja e estrela cadente"
              referrerPolicy="no-referrer"
              loading="eager"
              decoding="async"
              onError={() => setHeroError(true)}
              className="w-full h-auto block rounded-none sm:rounded-t-2xl object-cover"
            />
          ) : (
            <div className="h-64 sm:h-80 flex items-center justify-center bg-[#0B1026]">
              <LunesLogo className="w-28 h-28" />
            </div>
          )}
        </div>
      </section>

      {/* Preços */}
      <section id="precos" className="py-20 px-4 sm:px-6 bg-slate-50 dark:bg-[#0B1026]">
        <div className="max-w-6xl mx-auto">
          <div className="grid lg:grid-cols-12 gap-10 items-center mb-14">
            <div className="lg:col-span-7 space-y-4">
              <p className="text-sm font-medium text-[#FF8C42]">Planos de hospedagem</p>
              <h2 className="font-display font-bold text-3xl sm:text-4xl tracking-tight text-slate-900 dark:text-white">
                Servidores rápidos para Node.js, Python e Minecraft
              </h2>
              <p className="text-base text-slate-600 dark:text-[#C7CEE6] max-w-2xl leading-relaxed">
                Ficheiros e sessões do bot guardados permanentemente no servidor. Reinicia, para ou fecha
                o navegador sem nunca perder dados nem voltar a pedir QR.
              </p>
            </div>
            <div className="lg:col-span-5">
              {!nodesError ? (
                <img
                  src={NODES_IMG}
                  alt="Cluster de servidores PORTAL MOZ HOST"
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  decoding="async"
                  onError={() => setNodesError(true)}
                  className="w-full rounded-xl border border-slate-200 dark:border-white/10 object-cover"
                />
              ) : (
                <div className="aspect-[4/3] rounded-xl bg-[#2A3446] border border-[#374151] flex items-center justify-center">
                  <LunesLogo className="w-16 h-16" />
                </div>
              )}
            </div>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {displayPlans.map((plan) => (
              <div
                key={plan.id || plan.name}
                className={`rounded-xl p-7 flex flex-col justify-between border transition-colors ${
                  plan.highlighted
                    ? 'bg-white dark:bg-[#161E3C]'
                    : 'bg-white dark:bg-[#11182E] border-slate-200 dark:border-white/15'
                }`}
                style={plan.highlighted ? { borderColor: sc.accentColor || '#FFD94D' } : undefined}
              >
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-[#C7CEE6]">
                    {plan.audience}
                  </p>
                  <h3 className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white">
                    {plan.name}
                  </h3>
                  <div className="mt-4 flex items-baseline gap-1">
                    <span
                      className="font-display text-4xl font-bold tabular-nums text-slate-900 dark:text-[#FFD94D]"
                      style={theme === 'dark' ? { color: sc.accentColor || '#FFD94D' } : undefined}
                    >
                      {plan.price}
                    </span>
                    <span className="text-sm text-slate-500 dark:text-[#C7CEE6]">{plan.period}</span>
                  </div>

                  <ul className="mt-6 space-y-3 text-sm text-slate-700 dark:text-[#C7CEE6]">
                    <li className="flex items-center gap-2.5">
                      <Check className="w-4 h-4 text-[#22C55E] shrink-0" />
                      <span className="tabular-nums">{plan.ram}</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Check className="w-4 h-4 text-[#22C55E] shrink-0" />
                      <span className="tabular-nums">{plan.cpu}</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Check className="w-4 h-4 text-[#22C55E] shrink-0" />
                      <span className="tabular-nums">{plan.disk}</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Check className="w-4 h-4 text-[#22C55E] shrink-0" />
                      <span>{plan.extras}</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={onGetStarted}
                  className={`mt-8 w-full py-3 rounded-lg text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    plan.highlighted
                      ? 'hover:opacity-90 text-white'
                      : 'border border-slate-300 dark:border-white/70 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-white/10'
                  }`}
                  style={plan.highlighted ? { backgroundColor: sc.primaryColor || '#2563EB' } : undefined}
                >
                  {sc.ctaStartText || 'Começar Agora'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Carreiras */}
      <section
        id="carreiras"
        className="py-20 px-4 sm:px-6 border-t border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D132C]"
      >
        <div className="max-w-5xl mx-auto">
          <div className="mb-10">
            <p className="text-sm font-medium text-[#FF8C42]">Carreiras</p>
            <h2 className="mt-1 font-display font-bold text-3xl text-slate-900 dark:text-white">
              Trabalha na equipa PORTAL MOZ HOST
            </h2>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-white/10 border-y border-slate-200 dark:border-white/10">
            {CAREERS.map((item) => (
              <div
                key={item.role}
                className="py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <h3 className="font-display font-semibold text-lg text-slate-900 dark:text-white">
                    {item.role}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-[#C7CEE6]">{item.location}</p>
                  <p className="text-sm text-slate-600 dark:text-[#C7CEE6] max-w-2xl">
                    {item.summary}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAppliedRole(item.role)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-white/50 text-sm font-medium text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
                >
                  Candidatar
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Comunidade (lunes.host) */}
      <section
        id="comunidade"
        className="py-20 px-4 sm:px-6 text-white border-t border-white/10"
        style={{ backgroundColor: sc.bgColor || '#0B1026' }}
      >
        <div className="max-w-3xl mx-auto text-center space-y-5">
          {sc.showMoonLogo !== false && (
            <div className="flex justify-center">
              <LunesLogo className="w-20 h-20" />
            </div>
          )}
          <h2 className="font-display font-bold text-3xl sm:text-4xl text-white">
            {sc.siteName || 'PORTAL MOZ HOST'}
          </h2>
          <p className="text-base sm:text-lg text-[#C7CEE6]">
            {sc.heroSubtitle || 'Infraestrutura confiável com pessoas reais.'}
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-4">
            <a
              href={discordUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2.5 px-7 py-3 rounded-full hover:opacity-90 text-white text-sm font-bold transition-opacity"
              style={{ backgroundColor: sc.primaryColor || '#2563EB' }}
            >
              <DiscordIcon className="w-5 h-5" />
              Entrar Discord
            </a>
            <a
              href={supportUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-7 py-3 rounded-full bg-[#22C55E] hover:bg-green-600 text-white text-sm font-bold transition-colors"
            >
              Suporte WhatsApp: {supportPhone}
            </a>
          </div>
          <div className="pt-6 flex flex-wrap items-center justify-center gap-5 text-xs text-[#C7CEE6]/80">
            <a href="#precos" className="hover:text-white">Políticas</a>
            <span aria-hidden="true">·</span>
            <a href="#carreiras" className="hover:text-white">Termos</a>
            <span aria-hidden="true">·</span>
            <a href="#comunidade" className="hover:text-white">Privacidade</a>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/10 bg-[#070B1C] py-8 px-4 sm:px-6 text-white">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            {sc.showMoonLogo !== false && <LunesLogo className="w-7 h-7" />}
            <span className="font-display font-bold">{sc.siteName || 'PORTAL MOZ HOST'}</span>
          </div>
          <p className="text-xs text-[#C7CEE6]/80">
            Suporte:{' '}
            <a
              href={supportUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-[#22C55E] hover:underline"
            >
              {supportPhone}
            </a>{' '}
            · © 2015-2026 {sc.siteName || 'PORTAL MOZ HOST'} · Pterodactyl © 2015-2026.
          </p>
        </div>
      </footer>

      {appliedRole && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-[#374151] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                Candidatura: {appliedRole}
              </h3>
              <button
                type="button"
                onClick={() => setAppliedRole(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {applyDone ? (
              <p className="text-sm text-[#22C55E] py-4">
                Candidatura registada! Entraremos em contacto por email.
              </p>
            ) : (
              <form onSubmit={handleApplySubmit} className="space-y-4">
                <input
                  type="email"
                  required
                  value={applyEmail}
                  onChange={(e) => setApplyEmail(e.target.value)}
                  placeholder="o.teu@email.com"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#1F2937] border border-slate-300 dark:border-[#374151] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#2563EB]"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-medium transition-colors cursor-pointer"
                >
                  Enviar candidatura
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
