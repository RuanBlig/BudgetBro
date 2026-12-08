import { useEffect, useRef, useState, type DragEvent } from 'react';
import { FilePlus2, FileUp, Landmark, Sparkles, Trash2, UploadCloud, CheckCircle2, Gift, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { createBudget, importBackup } from '../lib/vault';
import { useAuth } from '../lib/auth';
import { zar } from '../lib/format';
import { ALL_SECTIONS, BUDGET_TYPE_LABEL, MONTHS } from '../lib/templates';
import type { BudgetType, ParsedPreview, Transaction } from '../lib/types';
import { ErrorNote, Field, Modal, Spinner } from './ui';

type Tab = 'blank' | 'statement' | 'old';
type Stage = 'form' | 'working' | 'preview';

interface Props { open: boolean; onClose: () => void; onCreated: (id: string) => void }

const today = new Date();

const PRIVACY_NOTE = (
  <p className="flex items-start gap-2 rounded-xl bg-canvas/70 px-3 py-2.5 text-xs text-neutral-600">
    <ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald" />
    <span>Your file is read once by our AI and deleted straight away. We never store it. Only the budget totals are kept, encrypted on your device.</span>
  </p>
);


export default function CreateBudgetModal({ open, onClose, onCreated }: Props) {
  const { user } = useAuth();
  const biz = Boolean(user?.isBusinessOwner);
  const [tab, setTab] = useState<Tab>('blank');
  const [stage, setStage] = useState<Stage>('form');
  const [name, setName] = useState('');
  const [type, setType] = useState<BudgetType>('personal');
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [year, setYear] = useState(today.getFullYear());
  const [personalPdf, setPersonalPdf] = useState<File | null>(null);
  const [businessPdf, setBusinessPdf] = useState<File | null>(null);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [oldFile, setOldFile] = useState<File | null>(null);
  const [progress, setProgress] = useState('');
  const [preview, setPreview] = useState<ParsedPreview | null>(null);
  const [txStats, setTxStats] = useState<{ total: number; kept: number } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Keeps the extracted transactions so the user can tweak dates without re-reading the statement.
  const [extracted, setExtracted] = useState<Transaction[] | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab('blank'); setStage('form'); setName(''); setType('personal'); setMonth(today.getMonth() + 1); setYear(today.getFullYear());
    setPersonalPdf(null); setBusinessPdf(null); setDateFrom(''); setDateTo(''); setOldFile(null); setPreview(null); setTxStats(null); setError(''); setExtracted(null);
  }, [open]);

  // Default the type to match which statements were uploaded
  useEffect(() => {
    if (tab !== 'statement') return;
    if (personalPdf && businessPdf) setType('combined');
    else if (businessPdf) setType('business');
    else if (personalPdf) setType('personal');
    setExtracted(null);
  }, [personalPdf, businessPdf, tab]);

  const types: BudgetType[] = biz ? ['personal', 'business', 'combined'] : ['personal'];
  const oldIsJson = oldFile?.name.toLowerCase().endsWith('.json');

  async function createBlank() {
    if (!name.trim()) return setError('Please give your budget a name.');
    setBusy(true); setError('');
    try {
      const b = await createBudget({ name, type, month, year });
      onCreated(b.id); onClose();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  function startStatement() {
    setError('');
    if (!personalPdf && !businessPdf) return setError('Please upload at least one bank statement PDF.');
    if (dateFrom && dateTo && dateFrom > dateTo) return setError('"Date From" must be before "Date To".');
    if (!name.trim()) return setError('Please give your budget a name.');
    if (extracted) return categorise(extracted);
    runStatement();
  }

  async function runStatement() {
    setStage('working'); setError('');
    try {
      setProgress('Reading your statement' + (personalPdf && businessPdf ? 's' : '') + '...');
      const form = new FormData();
      if (personalPdf) form.append('personal', personalPdf);
      if (businessPdf) form.append('business', businessPdf);
      const ex = await api<{ transactions: Transaction[] }>('/api/upload/extract', { form });
      setExtracted(ex.transactions);
      await categorise(ex.transactions);
    } catch (e) {
      setError((e as Error).message);
      setStage('form');
    }
  }

  async function categorise(all: Transaction[]) {
    setStage('working'); setError('');
    try {
      const kept = all.filter((t) => (!dateFrom || t.date >= dateFrom) && (!dateTo || t.date <= dateTo));
      setTxStats({ total: all.length, kept: kept.length });
      if (!kept.length) throw new Error(`We found ${all.length} transactions, but none fall inside your date range. Adjust the dates and tap the button again.`);
      setProgress(`Sorting ${kept.length} transactions into budget categories...`);
      const cat = await api<{ preview: ParsedPreview }>('/api/upload/categorise', { body: { transactions: kept, type } });
      setPreview(cat.preview);
      setStage('preview');
    } catch (e) {
      setError((e as Error).message);
      setStage('form');
    }
  }

  async function startOld() {
    setError('');
    if (!oldFile) return setError('Please choose a file.');
    if (oldIsJson) {
      setBusy(true);
      try {
        const data = JSON.parse(await oldFile.text());
        const b = await importBackup(data);
        onCreated(b.id); onClose();
      } catch (e) {
        setError(e instanceof SyntaxError ? 'That JSON file could not be read.' : (e as Error).message);
      } finally { setBusy(false); }
      return;
    }
    runOld();
  }

  async function runOld() {
    setStage('working'); setError('');
    try {
      setProgress('Reading your old budget...');
      const form = new FormData();
      form.append('file', oldFile!);
      const r = await api<{ preview: ParsedPreview }>('/api/upload/parse-old-budget', { form });
      setPreview(r.preview);
      if (r.preview.suggestedName && !name) setName(r.preview.suggestedName);
      if (r.preview.suggestedType) setType(r.preview.suggestedType);
      setStage('preview');
    } catch (e) {
      setError((e as Error).message);
      setStage('form');
    }
  }

  async function savePreview() {
    if (!preview) return;
    if (!name.trim()) return setError('Please give your budget a name.');
    setBusy(true); setError('');
    try {
      const b = await createBudget({ name, type, month, year }, preview);
      onCreated(b.id); onClose();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  const removePreviewItem = (key: string, idx: number) =>
    setPreview((p) => p && { ...p, sections: p.sections.map((s) => (s.key === key ? { ...s, items: s.items.filter((_, i) => i !== idx) } : s)) });

  const tabs: { id: Tab; label: string; badge: string; icon: typeof FilePlus2 }[] = [
    { id: 'blank', label: 'Blank Budget', badge: 'FREE', icon: FilePlus2 },
    { id: 'statement', label: 'From Bank Statement', badge: 'FREE', icon: Landmark },
    { id: 'old', label: 'Upload Old Budget', badge: 'FREE', icon: FileUp },
  ];

  const basics = (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Field label="Budget name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={`e.g. ${MONTHS[month - 1]} ${year} household`} /></Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="Budget type" hint={!biz ? 'Business and Combined budgets unlock when you mark yourself as a business owner in your profile.' : undefined}>
          <select className="input" value={type} onChange={(e) => setType(e.target.value as BudgetType)}>
            {types.map((t) => <option key={t} value={t}>{BUDGET_TYPE_LABEL[t]}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Month">
        <select className="input" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
          {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </select>
      </Field>
      <Field label="Year">
        <select className="input" value={year} onChange={(e) => setYear(Number(e.target.value))}>
          {[year - 2, year - 1, year, year + 1, year + 2].filter((v, i, a) => a.indexOf(v) === i).map((y) => <option key={y}>{y}</option>)}
        </select>
      </Field>
    </div>
  );

  return (
    <>
      <Modal open={open} onClose={stage === 'working' ? () => {} : onClose} title="Create Budget" wide>
        {stage === 'form' && (
          <div className="space-y-5">
            <div className="flex items-start gap-3 rounded-2xl border border-gold/40 bg-gold/10 p-4">
              <Gift className="mt-0.5 shrink-0 text-[#B7791F]" size={20} />
              <p className="text-sm"><strong>BudgetBro is 100% free!</strong> Build a budget by hand, or let our AI read a bank statement or old budget for you, at no cost.</p>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              {tabs.map((t) => (
                <button key={t.id} onClick={() => { setTab(t.id); setError(''); }} className={`flex items-center gap-3 rounded-xl border-2 p-3 text-left transition ${tab === t.id ? 'border-emerald bg-emerald/5' : 'border-line hover:border-neutral-300'}`}>
                  <t.icon size={20} className={tab === t.id ? 'text-emerald' : 'text-neutral-400'} />
                  <span className="min-w-0">
                    <span className="block text-sm font-bold">{t.label}</span>
                    <span className={`badge mt-1 ${t.badge === 'FREE' ? 'bg-emerald text-white' : 'bg-gold text-emerald-deep'}`}>{t.badge}</span>
                  </span>
                </button>
              ))}
            </div>

            {tab === 'blank' && (
              <div className="space-y-4">
                {basics}
                <ErrorNote>{error}</ErrorNote>
                <button className="btn-primary w-full" disabled={busy} onClick={createBlank}>{busy && <Spinner />} Create free budget</button>
              </div>
            )}

            {tab === 'statement' && (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <DropZone label="Personal Bank Statement (PDF)" accept="application/pdf,.pdf" file={personalPdf} onFile={setPersonalPdf} />
                  {biz
                    ? <DropZone label="Business Bank Statement (PDF)" accept="application/pdf,.pdf" file={businessPdf} onFile={setBusinessPdf} />
                    : <div className="grid place-items-center rounded-2xl border-2 border-dashed border-line p-4 text-center text-xs text-neutral-500">Business statements unlock when you mark yourself as a business owner in your profile.</div>}
                </div>
                <div className="rounded-2xl border border-line p-4">
                  <p className="text-sm font-bold">Statement Date Range Filter</p>
                  <p className="mb-3 text-xs text-neutral-500">Got a 2 or 3 month statement? Pick the dates for this budget so other months don't inflate it.</p>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Date From"><input type="date" className="input" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} /></Field>
                    <Field label="Date To"><input type="date" className="input" value={dateTo} onChange={(e) => setDateTo(e.target.value)} /></Field>
                  </div>
                </div>
                {basics}
                {PRIVACY_NOTE}
                <ErrorNote>{error}</ErrorNote>
                <button className="btn-dark w-full py-3" onClick={startStatement}><Sparkles size={16} className="text-gold" /> {extracted ? 'Re-run with these dates' : 'Parse statement for free'}</button>
              </div>
            )}

            {tab === 'old' && (
              <div className="space-y-4">
                <DropZone label="Old budget file (.json, .pdf, .csv, .txt)" accept=".json,.pdf,.csv,.txt,application/json,application/pdf,text/csv,text/plain" file={oldFile} onFile={setOldFile} />
                <div className="grid gap-2 text-sm sm:grid-cols-2">
                  <div className="rounded-xl bg-emerald/5 p-3"><span className="badge bg-emerald text-white">100% Free</span><p className="mt-1 text-neutral-700">BudgetBro JSON backup restores</p></div>
                  <div className="rounded-xl bg-emerald/5 p-3"><span className="badge bg-emerald text-white">100% Free</span><p className="mt-1 text-neutral-700">PDF, CSV or TXT budgets read by AI</p></div>
                </div>
                {oldFile && !oldIsJson && basics}
                {oldFile && !oldIsJson && PRIVACY_NOTE}
                <ErrorNote>{error}</ErrorNote>
                <button className={oldIsJson ? 'btn-primary w-full py-3' : 'btn-dark w-full py-3'} disabled={busy || !oldFile} onClick={startOld}>
                  {busy && <Spinner />}
                  {oldIsJson ? 'Restore backup (free)' : (<><Sparkles size={16} className="text-gold" /> Parse budget for free</>)}
                </button>
              </div>
            )}
          </div>
        )}

        {stage === 'working' && (
          <div className="flex flex-col items-center py-14 text-center">
            <div className="relative grid h-16 w-16 place-items-center rounded-2xl bg-emerald-deep text-gold"><Sparkles /><span className="absolute -right-1 -top-1 h-4 w-4 animate-ping rounded-full bg-gold" /></div>
            <p className="mt-5 text-lg font-bold">{progress}</p>
            <p className="mt-1 text-sm text-neutral-500">This usually takes 20 to 60 seconds. Please keep this window open.</p>
          </div>
        )}

        {stage === 'preview' && preview && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-2xl bg-emerald/5 p-4">
              <CheckCircle2 className="mt-0.5 shrink-0 text-emerald" />
              <div className="text-sm">
                <p className="font-bold">Here's your categorised budget. Check it, then save.</p>
                {txStats && <p className="text-neutral-600">{txStats.kept} of {txStats.total} transactions used{dateFrom || dateTo ? ' (filtered to your date range)' : ''}. Remove anything that doesn't belong.</p>}
              </div>
            </div>
            {basics}
            <div className="max-h-[40vh] space-y-3 overflow-y-auto pr-1">
              {preview.sections.length === 0 && <p className="text-sm text-neutral-500">Nothing could be categorised. You can still save and add items by hand.</p>}
              {preview.sections.map((s) => {
                const meta = ALL_SECTIONS.find((x) => x.key === s.key);
                return (
                  <div key={s.key} className="rounded-xl border border-line">
                    <p className="border-b border-line bg-canvas/60 px-3 py-2 text-sm font-bold">{meta?.name || s.key} <span className="font-normal text-neutral-500">({meta?.group})</span></p>
                    {s.items.map((it, i) => (
                      <div key={i} className="flex items-center justify-between gap-2 px-3 py-1.5 text-sm">
                        <span className="truncate">{it.name}</span>
                        <span className="flex items-center gap-2 font-semibold">{zar(it.planned)}
                          <button onClick={() => removePreviewItem(s.key, i)} className="rounded p-1 text-neutral-400 hover:bg-red-50 hover:text-red-600" aria-label="Remove"><Trash2 size={14} /></button>
                        </span>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
            <ErrorNote>{error}</ErrorNote>
            <button className="btn-primary w-full py-3" disabled={busy} onClick={savePreview}>{busy && <Spinner />} Save budget</button>
          </div>
        )}
      </Modal>
    </>
  );
}

function DropZone({ label, accept, file, onFile }: { label: string; accept: string; file: File | null; onFile: (f: File | null) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const onDrop = (e: DragEvent) => {
    e.preventDefault(); setOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f) onFile(f);
  };
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      onClick={() => ref.current?.click()}
      className={`cursor-pointer rounded-2xl border-2 border-dashed p-5 text-center transition ${over ? 'border-emerald bg-emerald/5' : file ? 'border-emerald/50 bg-emerald/5' : 'border-line hover:border-neutral-400'}`}
    >
      <input ref={ref} type="file" accept={accept} className="hidden" onChange={(e) => onFile(e.target.files?.[0] || null)} />
      <UploadCloud className={`mx-auto ${file ? 'text-emerald' : 'text-neutral-400'}`} />
      <p className="mt-2 text-sm font-bold">{label}</p>
      {file ? (
        <p className="mt-1 flex items-center justify-center gap-2 text-xs text-emerald-deep">
          <span className="truncate">{file.name}</span>
          <button className="text-neutral-500 hover:text-red-600" onClick={(e) => { e.stopPropagation(); onFile(null); if (ref.current) ref.current.value = ''; }}>Remove</button>
        </p>
      ) : (
        <p className="mt-1 text-xs text-neutral-500">Drag and drop, or tap to choose</p>
      )}
    </div>
  );
}
