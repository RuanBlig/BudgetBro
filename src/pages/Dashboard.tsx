import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Copy, Pencil, Plus, Trash2, TrendingDown, TrendingUp, PiggyBank, Wallet, Check, X, FileText } from 'lucide-react';
import { listBudgets, duplicateBudget, deleteBudget, saveBudget, type BudgetRow } from '../lib/vault';
import { useAuth } from '../lib/auth';
import { zar } from '../lib/format';
import { BUDGET_TYPE_LABEL, MONTHS } from '../lib/templates';
import { ErrorNote, Modal, PageLoader, Spinner } from '../components/ui';
import CreateBudgetModal from '../components/CreateBudgetModal';

type Row = BudgetRow;

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [budgets, setBudgets] = useState<Row[] | null>(null);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Row | null>(null);
  const [busyId, setBusyId] = useState('');
  const [unreadable, setUnreadable] = useState(0);

  const load = useCallback(() => {
    listBudgets().then((r) => { setBudgets(r.budgets); setUnreadable(r.unreadable); }).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const totals = (budgets || []).reduce(
    (t, b) => ({ income: t.income + b.summary.income, expenses: t.expenses + b.summary.expenses, savings: t.savings + b.summary.savings, remaining: t.remaining + b.summary.remaining }),
    { income: 0, expenses: 0, savings: 0, remaining: 0 },
  );

  async function duplicate(b: Row) {
    setBusyId(b.id);
    try { await duplicateBudget(b); load(); }
    catch (e) { setError((e as Error).message); }
    finally { setBusyId(''); }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setBusyId(toDelete.id);
    try { await deleteBudget(toDelete.id); setToDelete(null); load(); }
    catch (e) { setError((e as Error).message); }
    finally { setBusyId(''); }
  }

  async function saveNotes(b: Row, notes: string) {
    const { summary: _s, ...budget } = b;
    await saveBudget({ ...budget, notes });
    setBudgets((list) => list?.map((x) => (x.id === b.id ? { ...x, notes } : x)) || null);
  }

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-3xl bg-emerald-deep px-6 py-8 text-white sm:px-10">
        <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-extrabold sm:text-4xl">Howzit, {user?.displayName || user?.firstName}!</h1>
            <p className="mt-2 max-w-xl text-emerald-100/80">Welcome back to your BudgetBro cockpit. Let's manage your Randelas.</p>
          </div>
          <button className="btn-gold self-start sm:self-auto" onClick={() => setCreateOpen(true)}><Plus size={18} /> Create Budget</button>
        </div>
        <div className="pointer-events-none absolute -right-10 -top-20 h-64 w-64 rounded-full bg-emerald/40 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-40 h-48 w-48 rounded-full bg-gold/20 blur-3xl" />
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={TrendingUp} label="Income" value={totals.income} tone="emerald" />
        <Stat icon={TrendingDown} label="Expenses" value={totals.expenses} tone="red" />
        <Stat icon={PiggyBank} label="Savings" value={totals.savings} tone="gold" />
        <Stat icon={Wallet} label="Remaining / Disposable" value={totals.remaining} tone={totals.remaining < 0 ? 'red' : 'ink'} />
      </section>

      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-extrabold">My Budgets</h2>
          {budgets && budgets.length > 0 && <span className="text-sm text-neutral-500">{budgets.length} budget{budgets.length === 1 ? '' : 's'}</span>}
        </div>
        <ErrorNote>{error}</ErrorNote>
        {unreadable > 0 && <ErrorNote>{unreadable} budget{unreadable === 1 ? '' : 's'} couldn't be unlocked on this device. Sign out and back in to try again.</ErrorNote>}
        {!budgets && !error && <PageLoader />}
        {budgets && budgets.length === 0 && (
          <div className="card flex flex-col items-center px-6 py-14 text-center">
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-gold/15 text-gold"><FileText /></div>
            <h3 className="mt-4 text-lg font-bold">No budgets yet</h3>
            <p className="mt-1 max-w-sm text-neutral-600">Start with a free blank budget, or let us build one from your bank statement in under a minute.</p>
            <button className="btn-primary mt-5" onClick={() => setCreateOpen(true)}><Plus size={18} /> Create your first budget</button>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {budgets?.map((b) => (
            <BudgetCard key={b.id} b={b} busy={busyId === b.id} onDuplicate={() => duplicate(b)} onDelete={() => setToDelete(b)} onSaveNotes={(n) => saveNotes(b, n)} />
          ))}
        </div>
      </section>

      <CreateBudgetModal open={createOpen} onClose={() => setCreateOpen(false)} onCreated={(id) => navigate(`/budgets/${id}`)} />

      <Modal open={!!toDelete} onClose={() => setToDelete(null)} title="Delete this budget?"
        footer={<>
          <button className="btn-ghost" onClick={() => setToDelete(null)}>Cancel</button>
          <button className="btn bg-red-600 text-white hover:bg-red-700" disabled={busyId === toDelete?.id} onClick={confirmDelete}>{busyId === toDelete?.id && <Spinner />} Yes, delete</button>
        </>}>
        <p className="text-neutral-700"><strong>{toDelete?.name}</strong> and all its line items will be permanently deleted. This can't be undone. Tip: export a JSON backup first if you might want it later.</p>
      </Modal>
    </div>
  );
}

function Stat({ icon: Icon, label, value, tone }: { icon: typeof Wallet; label: string; value: number; tone: 'emerald' | 'red' | 'gold' | 'ink' }) {
  const colors = { emerald: 'bg-emerald/10 text-emerald', red: 'bg-red-50 text-red-600', gold: 'bg-gold/15 text-[#B7791F]', ink: 'bg-canvas text-ink' }[tone];
  return (
    <div className="card p-4 sm:p-5">
      <div className={`mb-3 grid h-9 w-9 place-items-center rounded-xl ${colors}`}><Icon size={18} /></div>
      <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{label}</p>
      <p className={`mt-1 text-lg font-extrabold sm:text-xl ${value < 0 ? 'text-red-600' : ''}`}>{zar(value)}</p>
    </div>
  );
}

function BudgetCard({ b, busy, onDuplicate, onDelete, onSaveNotes }: { b: Row; busy: boolean; onDuplicate: () => void; onDelete: () => void; onSaveNotes: (n: string) => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [notes, setNotes] = useState(b.notes);
  const [saving, setSaving] = useState(false);
  const typeColor = { personal: 'bg-emerald/10 text-emerald', business: 'bg-gold/15 text-[#B7791F]', combined: 'bg-emerald-deep text-white' }[b.type];

  return (
    <article className="card flex flex-col p-5 transition hover:shadow-md">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span className={`badge ${typeColor}`}>{BUDGET_TYPE_LABEL[b.type].replace(' (Business + Personal)', '')}</span>
          <Link to={`/budgets/${b.id}`} className="mt-2 block truncate text-lg font-bold hover:text-emerald">{b.name}</Link>
          <p className="text-sm text-neutral-500">{MONTHS[b.month - 1]} {b.year}</p>
        </div>
        <div className="flex shrink-0 gap-1">
          <button title="Duplicate" onClick={onDuplicate} disabled={busy} className="rounded-lg p-2 text-neutral-500 hover:bg-canvas hover:text-ink">{busy ? <Spinner /> : <Copy size={16} />}</button>
          <button title="Delete" onClick={onDelete} className="rounded-lg p-2 text-neutral-500 hover:bg-red-50 hover:text-red-600"><Trash2 size={16} /></button>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
        <div><dt className="text-xs text-neutral-500">Income</dt><dd className="font-bold">{zar(b.summary.income)}</dd></div>
        <div><dt className="text-xs text-neutral-500">Expenses</dt><dd className="font-bold">{zar(b.summary.expenses)}</dd></div>
        <div><dt className="text-xs text-neutral-500">Left</dt><dd className={`font-bold ${b.summary.remaining < 0 ? 'text-red-600' : 'text-emerald'}`}>{zar(b.summary.remaining)}</dd></div>
      </dl>

      <div className="mt-4 flex-1 rounded-xl bg-canvas/70 p-3">
        {editing ? (
          <div className="space-y-2">
            <textarea className="input min-h-[70px] text-sm" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Add a note..." autoFocus />
            <div className="flex justify-end gap-1">
              <button className="rounded-lg p-1.5 text-neutral-500 hover:bg-white" onClick={() => { setNotes(b.notes); setEditing(false); }}><X size={16} /></button>
              <button className="rounded-lg p-1.5 text-emerald hover:bg-white" disabled={saving} onClick={async () => { setSaving(true); await onSaveNotes(notes).catch(() => {}); setSaving(false); setEditing(false); }}>{saving ? <Spinner /> : <Check size={16} />}</button>
            </div>
          </div>
        ) : (
          <button className="flex w-full items-start justify-between gap-2 text-left text-sm" onClick={() => setEditing(true)}>
            <span className={b.notes ? 'text-neutral-700' : 'italic text-neutral-400'}>{b.notes || 'Add notes...'}</span>
            <Pencil size={14} className="mt-0.5 shrink-0 text-neutral-400" />
          </button>
        )}
      </div>
      <Link to={`/budgets/${b.id}`} className="btn-ghost mt-4 w-full">Open budget</Link>
    </article>
  );
}
