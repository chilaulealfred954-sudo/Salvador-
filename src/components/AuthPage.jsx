import { useState } from 'react';
import {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
} from 'firebase/auth';
import { ArrowLeft, Mail, Lock, User as UserIcon, AlertCircle, CheckCircle2 } from 'lucide-react';
import { auth, googleProvider } from '../firebase/config.js';
import { LunesLogo, GoogleGIcon } from './Icons.jsx';

export default function AuthPage({ onBack, onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const handleGoogleLogin = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user) {
        await onAuthenticated(cred.user);
      }
    } catch (err) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setError('Janela Google fechada antes de concluir o login.');
      } else if (code === 'auth/popup-blocked') {
        setError('O navegador bloqueou a janela do Google. Permite pop-ups e tenta outra vez.');
      } else {
        setError(err?.message || 'Não foi possível entrar com a conta Google.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!email.trim().includes('@')) {
      setError('Escreve primeiro o teu email para recuperar a senha.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setNotice('Enviámos um email para redefinir a tua senha!');
    } catch (err) {
      setError(err?.message || 'Não foi possível enviar o email de recuperação.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (mode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (name.trim()) {
          await updateProfile(cred.user, { displayName: name.trim().slice(0, 80) });
        }
        await onAuthenticated({
          uid: cred.user.uid,
          displayName: name.trim() || cred.user.email?.split('@')[0] || 'Utilizador',
          email: cred.user.email,
          photoURL: cred.user.photoURL || '',
        });
      } else {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        await onAuthenticated(cred.user);
      }
    } catch (err) {
      const code = err?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setError(
          'Ativa "Email/Password" no Firebase Console ou carrega em "Continuar com Google".'
        );
      } else if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        setError('Email ou senha incorretos.');
      } else if (code === 'auth/email-already-in-use') {
        setError('Este email já está registado. Muda para Já tenho conta.');
      } else if (code === 'auth/weak-password') {
        setError('A senha deve ter pelo menos 6 caracteres.');
      } else {
        setError(err?.message || 'Erro ao autenticar.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#1E2A8A] text-white flex flex-col justify-center items-center px-4 py-10 relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#1E2A8A] via-[#111B5C] to-[#0B1026]" />

      <button
        type="button"
        onClick={onBack}
        className="relative z-10 self-start sm:absolute sm:top-5 sm:left-5 mb-4 sm:mb-0 inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-white/90 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Início
      </button>

      <div className="relative z-10 w-full max-w-md bg-[#111827] border border-[#374151] rounded-2xl p-6 sm:p-8 space-y-5 shadow-2xl">
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <LunesLogo className="w-14 h-14" />
          </div>
          <h1 className="font-display font-bold text-2xl text-white">
            {mode === 'login' ? 'Bem-vindo de volta' : 'Criar conta'}
          </h1>
          <p className="text-xs text-[#C7CEE6]">
            {mode === 'login' ? 'Entra na tua conta PORTAL MOZ HOST' : 'Começa a hospedar bots 24/24'}
          </p>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={handleGoogleLogin}
          className="w-full py-3 px-4 rounded-lg bg-white hover:bg-slate-100 text-black font-semibold text-sm flex items-center justify-center gap-3 transition-colors cursor-pointer disabled:opacity-60"
        >
          <GoogleGIcon className="w-5 h-5 shrink-0" />
          <span>Continuar com Google</span>
        </button>

        <div className="relative flex items-center">
          <div className="flex-grow border-t border-[#374151]" />
          <span className="mx-3 text-xs text-[#C7CEE6]/80">ou email e senha</span>
          <div className="flex-grow border-t border-[#374151]" />
        </div>

        {error && (
          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-red-500/15 border border-red-500/40 text-red-200 text-xs leading-relaxed">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-[#22C55E]/15 border border-[#22C55E]/40 text-emerald-100 text-xs leading-relaxed">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#22C55E]" />
            <span>{notice}</span>
          </div>
        )}

        <form onSubmit={handleEmailSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-[#C7CEE6] mb-1.5">Nome</label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-[#C7CEE6]/60 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="O teu nome"
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#1F2937] border border-[#374151] text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#C7CEE6] mb-1.5">Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#C7CEE6]/60 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="o.teu@email.com"
                className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#1F2937] border border-[#374151] text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-medium text-[#C7CEE6]">Senha</label>
              {mode === 'login' && (
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  className="text-[11px] text-[#FFD94D] hover:underline cursor-pointer"
                >
                  Esqueci a senha
                </button>
              )}
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#C7CEE6]/60 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#1F2937] border border-[#374151] text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          {/* Caixa Cloudflare Sucesso igual lunes.host */}
          <div className="rounded-lg bg-[#1F2937] border border-[#374151] px-4 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-[#22C55E] text-white flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </span>
              <span className="text-xs font-semibold text-white">Sucesso!</span>
            </div>
            <div className="text-right leading-tight">
              <p className="text-[10px] font-bold text-[#FF8C42]">CLOUDFLARE</p>
              <p className="text-[9px] text-[#C7CEE6]/70">Privacidade · Termos</p>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
          >
            {busy ? 'A entrar...' : 'Continuar para painel'}
          </button>
        </form>

        <div className="flex items-center justify-center text-xs">
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login');
              setError('');
              setNotice('');
            }}
            className="text-[#FFD94D] hover:underline font-medium cursor-pointer"
          >
            {mode === 'login' ? 'Preciso de conta' : 'Já tenho conta'}
          </button>
        </div>

        <p className="text-[11px] text-center text-[#C7CEE6]/75 leading-relaxed pt-1 border-t border-[#374151]">
          Contas inativas são apagadas após 6 meses.
        </p>
      </div>
    </div>
  );
}
