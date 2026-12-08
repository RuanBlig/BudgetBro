import { useState } from 'react';
import { Briefcase, Phone, User } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { PublicUser } from '../lib/types';
import { ErrorNote, Field, Logo, Spinner } from '../components/ui';

export default function OnboardingFlow() {
  const { user, setUser, signOut } = useAuth();
  const [step, setStep] = useState(0);
  const [mobile, setMobile] = useState('');
  const [isBusinessOwner, setBiz] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const mobileOk = /^(\+27|0)[6-8]\d{8}$/.test(mobile.replace(/\s/g, ''));

  async function finish() {
    setBusy(true); setError('');
    try {
      const r = await api<{ user: PublicUser }>('/api/auth/onboarding', { body: { mobile, isBusinessOwner } });
      setUser(r.user);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const steps = ['Your number', 'Business'];

  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-6">
      <div className="mb-8"><Logo size="lg" /></div>
      <div className="card w-full max-w-lg p-6 sm:p-8">
        <div className="mb-6 flex gap-2">
          {steps.map((s, i) => (
            <div key={s} className="flex-1">
              <div className={`h-1.5 rounded-full ${i <= step ? 'bg-emerald' : 'bg-line'}`} />
              <p className={`mt-1.5 text-[11px] font-semibold uppercase tracking-wide ${i <= step ? 'text-emerald' : 'text-neutral-400'}`}>{s}</p>
            </div>
          ))}
        </div>

        {step === 0 && (
          <div className="space-y-5">
            <div>
              <h1 className="text-2xl font-extrabold">Lekker to meet you, {user?.firstName}!</h1>
              <p className="mt-1 text-neutral-600">Let's set up your cockpit. First, what's your cellphone number?</p>
            </div>
            <Field label="South African mobile number" hint="e.g. 082 123 4567 or +27 82 123 4567">
              <div className="relative">
                <Phone size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
                <input className="input pl-10" inputMode="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="082 123 4567" />
              </div>
            </Field>
            <button className="btn-primary w-full" disabled={!mobileOk} onClick={() => setStep(1)}>Continue</button>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            <div>
              <h1 className="text-2xl font-extrabold">Do you run a business?</h1>
              <p className="mt-1 text-neutral-600">Business owners unlock Business and Combined (Business + Personal) budgets with payroll and SARS tools.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { v: false, icon: User, t: 'Just me', d: 'Personal budgets only' },
                { v: true, icon: Briefcase, t: "I'm a business owner", d: 'Business & Combined budgets' },
              ].map((o) => (
                <button key={o.t} onClick={() => setBiz(o.v)} className={`rounded-2xl border-2 p-4 text-left transition ${isBusinessOwner === o.v ? 'border-emerald bg-emerald/5' : 'border-line hover:border-neutral-300'}`}>
                  <o.icon className={isBusinessOwner === o.v ? 'text-emerald' : 'text-neutral-400'} />
                  <p className="mt-2 font-bold">{o.t}</p>
                  <p className="text-sm text-neutral-600">{o.d}</p>
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button className="btn-ghost" onClick={() => setStep(0)}>Back</button>
              <button className="btn-primary flex-1" disabled={busy} onClick={finish}>{busy && <Spinner />} Take me to my dashboard</button>
            </div>
            <ErrorNote>{error}</ErrorNote>
          </div>
        )}

      </div>
      <button onClick={signOut} className="mt-6 text-sm text-neutral-500 hover:text-ink">Sign out</button>
    </div>
  );
}
