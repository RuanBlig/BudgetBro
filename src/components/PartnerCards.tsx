import { useState, type FormEvent } from 'react';
import { HandCoins, TrendingUp, ArrowRight } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { ErrorNote, Field, Modal, Spinner, SuccessNote } from './ui';

type Partner = 'finfix';

const COPY: Record<Partner, { title: string; blurb: string; cta: string; endpoint: string; consent: string }> = {
  finfix: {
    title: 'FinFix Debt Consolidation',
    blurb: 'Juggling too many repayments? FinFix can look at combining them into one manageable monthly payment.',
    cta: 'Get a free debt review',
    endpoint: '/api/debt-consolidation-lead',
    consent: 'I agree that BudgetBro may share my details with FinFix so they can contact me about debt consolidation.',
  },
};

export function PartnerBanner({ partner, budgetId }: { partner: Partner; budgetId: string }) {
  const [open, setOpen] = useState(false);
  const c = COPY[partner];
  const Icon = partner === 'finfix' ? HandCoins : TrendingUp;
  return (
    <>
      <div className={`mt-3 flex flex-col gap-3 rounded-xl border p-3 sm:flex-row sm:items-center ${partner === 'finfix' ? 'border-gold/40 bg-gold/10' : 'border-emerald/30 bg-emerald/5'}`}>
        <Icon className={partner === 'finfix' ? 'shrink-0 text-[#B7791F]' : 'shrink-0 text-emerald'} size={22} />
        <div className="flex-1 text-sm">
          <p className="font-bold">{c.title} <span className="ml-1 text-[10px] font-semibold uppercase text-neutral-500">Partner</span></p>
          <p className="text-neutral-600">{c.blurb}</p>
        </div>
        <button className="btn-ghost shrink-0 text-xs" onClick={() => setOpen(true)}>{c.cta} <ArrowRight size={14} /></button>
      </div>
      {open && <LeadModal partner={partner} budgetId={budgetId} onClose={() => setOpen(false)} />}
    </>
  );
}

function LeadModal({ partner, budgetId, onClose }: { partner: Partner; budgetId: string; onClose: () => void }) {
  const { user } = useAuth();
  const c = COPY[partner];
  const [name, setName] = useState(`${user?.firstName || ''} ${user?.lastName || ''}`.trim());
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.mobile || '');
  const [message, setMessage] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await api(c.endpoint, { body: { name, email, phone, message, consent, budgetId } });
      setDone(true);
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  return (
    <Modal open onClose={onClose} title={c.title}>
      {done ? (
        <div className="space-y-4">
          <SuccessNote>Sorted! FinFix will be in touch soon.</SuccessNote>
          <button className="btn-primary w-full" onClick={onClose}>Done</button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <p className="text-sm text-neutral-600">{c.blurb}</p>
          <Field label="Full name"><input className="input" required value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Email"><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
            <Field label="Mobile"><input className="input" required value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
          </div>
          <Field label="Anything we should know? (optional)"><textarea className="input min-h-[70px]" value={message} onChange={(e) => setMessage(e.target.value)} /></Field>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-emerald" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span className="text-neutral-600">{c.consent}</span>
          </label>
          <ErrorNote>{error}</ErrorNote>
          <button className="btn-primary w-full" disabled={busy || !consent}>{busy && <Spinner />} {c.cta}</button>
        </form>
      )}
    </Modal>
  );
}
