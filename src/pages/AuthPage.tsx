import { useState, type FormEvent } from 'react';
import { ArrowLeft, Lock, Mail, ShieldCheck, Sparkles, PiggyBank, AlertTriangle } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { login, register, resetPassword } from '../lib/account';
import { AppVersion, ErrorNote, Field, Logo, Spinner, SuccessNote } from '../components/ui';

type Mode = 'signin' | 'signup' | 'forgot' | 'reset';

interface Props {
  initialMode?: Mode;
  resetToken?: string;
  resetEmail?: string;
  onResetComplete?: () => void;
}

export default function AuthPage({ initialMode = 'signin', resetToken, resetEmail = '', onResetComplete }: Props) {
  const { setSession } = useAuth();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState(resetEmail);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState(resetToken || '');

  const go = (m: Mode) => { setMode(m); setError(''); setInfo(''); setPassword(''); setConfirm(''); };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(''); setInfo('');
    if ((mode === 'signup' || mode === 'reset') && password !== confirm) return setError('Passwords do not match.');
    setBusy(true);
    try {
      if (mode === 'signin') {
        const r = await login(email.trim().toLowerCase(), password);
        setSession(r.token, r.user);
      } else if (mode === 'signup') {
        if (password.length < 8) throw new Error('Password must be at least 8 characters.');
        const r = await register({ firstName, lastName, email: email.trim().toLowerCase(), password });
        setSession(r.token, r.user);
      } else if (mode === 'forgot') {
        const r = await api<{ message: string }>('/api/auth/forgot-password', { body: { email } });
        setToken('');
        setMode('reset');
        setInfo(r.message + ' Enter the 6-digit code below, or tap the link in the email.');
      } else {
        if (password.length < 8) throw new Error('Password must be at least 8 characters.');
        const r = await resetPassword({ email: email.trim().toLowerCase(), token: token || undefined, code: token ? undefined : code, password });
        setSession(r.token, r.user);
        onResetComplete?.();
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const titles: Record<Mode, [string, string]> = {
    signin: ['Welcome back', 'Sign in to your BudgetBro cockpit.'],
    signup: ['Create your free account', 'Budgets and exports: all free, forever.'],
    forgot: ['Forgot your password?', "No stress. We'll email you a reset link and a 6-digit code."],
    reset: ['Choose a new password', token ? 'Almost there. Pick something strong.' : 'Enter the code from your email and a new password.'],
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-emerald-deep p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <Logo light size="lg" />
        <div className="max-w-md space-y-6">
          <h1 className="text-4xl font-extrabold leading-tight">Take charge of your <span className="text-gold">Randelas</span>, bru.</h1>
          <p className="text-lg text-emerald-100/80">Personal, business or both. Plan every rand and see exactly what's left, all in one proudly South African cockpit.</p>
          <ul className="space-y-3 text-sm">
            <li className="flex items-center gap-3"><PiggyBank className="text-gold" size={20} /> 100% free budgets and PDF exports</li>
            <li className="flex items-center gap-3"><Sparkles className="text-gold" size={20} /> Turn a bank statement into a budget, free</li>
            <li className="flex items-center gap-3"><ShieldCheck className="text-gold" size={20} /> Encrypted on your device: we can't see your budgets</li>
          </ul>
        </div>
        <p className="text-xs text-emerald-100/60">Works with statements from Capitec, FNB, Standard Bank, Nedbank and Absa.</p>
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-emerald/30 blur-3xl" />
      </aside>

      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden"><Logo /></div>
          {(mode === 'forgot' || mode === 'reset') && (
            <button onClick={() => go('signin')} className="mb-6 inline-flex items-center gap-1.5 text-sm font-semibold text-neutral-600 hover:text-ink"><ArrowLeft size={16} /> Back to sign in</button>
          )}
          <h2 className="text-2xl font-extrabold">{titles[mode][0]}</h2>
          <p className="mb-6 mt-1 text-neutral-600">{titles[mode][1]}</p>

          {(mode === 'signin' || mode === 'signup') && (
            <div className="mb-6 grid grid-cols-2 rounded-xl border border-line bg-white p-1 text-sm font-semibold">
              {(['signin', 'signup'] as const).map((m) => (
                <button key={m} type="button" onClick={() => go(m)} className={`rounded-lg py-2 transition ${mode === m ? 'bg-emerald-deep text-white' : 'text-neutral-600 hover:text-ink'}`}>
                  {m === 'signin' ? 'Sign In' : 'Create Account'}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={submit} className="space-y-4">
            <SuccessNote>{info}</SuccessNote>
            {mode === 'signup' && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="First name"><input className="input" required value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="e.g. Karabo" autoComplete="given-name" /></Field>
                <Field label="Last name"><input className="input" value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="e.g. Mokoena" autoComplete="family-name" /></Field>
              </div>
            )}
            {!(mode === 'reset' && token) && (
              <Field label="Email address">
                <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="karabo@youremail.co.za" autoComplete="email" />
              </Field>
            )}
            {mode === 'reset' && !token && (
              <Field label="6-digit code">
                <input className="input text-center text-xl font-bold tracking-[0.5em]" inputMode="numeric" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="000000" />
              </Field>
            )}
            {mode !== 'forgot' && (
              <Field label={mode === 'reset' ? 'New password' : 'Password'} hint={mode !== 'signin' ? 'At least 8 characters.' : undefined}>
                <input className="input" type="password" required minLength={mode === 'signin' ? 1 : 8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} />
              </Field>
            )}
            {(mode === 'signup' || mode === 'reset') && (
              <Field label="Confirm password">
                <input className="input" type="password" required minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
              </Field>
            )}
            {mode === 'signin' && (
              <div className="text-right">
                <button type="button" onClick={() => go('forgot')} className="text-sm font-semibold text-emerald hover:underline">Forgot Password?</button>
              </div>
            )}
            {(mode === 'forgot' || mode === 'reset') && (
              <div className="flex items-start gap-2 rounded-xl border border-gold/40 bg-gold/10 px-3 py-2.5 text-sm text-[#6b4a0d]">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                <span>Your budgets are encrypted with your password, so nobody (not even us) can open them without it. <strong>Resetting your password starts you with an empty account.</strong> Download your budgets as PDF or JSON when you can, so you can restore them.</span>
              </div>
            )}
            {mode === 'signup' && (
              <p className="flex items-start gap-2 text-xs text-neutral-600">
                <Lock size={14} className="mt-0.5 shrink-0 text-emerald" />
                <span>Your budgets are encrypted on your device with your password. We can't see them, and can't recover them if you forget it.</span>
              </p>
            )}
            <ErrorNote>{error}</ErrorNote>
            <button className="btn-primary w-full py-3" disabled={busy}>
              {busy && <Spinner />}
              {mode === 'signin' && 'Sign In'}
              {mode === 'signup' && 'Create my free account'}
              {mode === 'forgot' && (<><Mail size={16} /> Email me a reset link</>)}
              {mode === 'reset' && 'Save new password'}
            </button>
            {mode === 'reset' && !token && (
              <button type="button" onClick={() => go('forgot')} className="w-full text-center text-sm font-semibold text-neutral-600 hover:text-ink">Didn't get it? Send again</button>
            )}
          </form>
          <AppVersion className="mt-8" />
        </div>
      </section>
    </div>
  );
}
