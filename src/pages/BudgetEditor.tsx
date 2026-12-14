import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronDown, ChevronsDownUp, ChevronsUpDown, Braces, FileDown, Flag, LayoutGrid, Columns2, Plus, Trash2, Pencil, Heart, Lock, Check, AlertCircle, ListPlus, ChevronUp } from 'lucide-react';
import { childrenOf, rollUp, summarise, topLevel } from '../lib/calc';
import { zar } from '../lib/format';
import { BUDGET_TYPE_LABEL, MONTHS } from '../lib/templates';
import { exportBudgetJson, exportBudgetPdf } from '../lib/exportPdf';
import { getBudget, newId, saveBudget } from '../lib/vault';
import type { FullBudget, Item, Section, SectionGroup } from '../lib/types';
import { ErrorNote, PageLoader, Spinner } from '../components/ui';
import { PartnerBanner } from '../components/PartnerCards';
import PayrollCalculator from '../components/PayrollCalculator';
import type { PayeResult } from '../lib/paye';
import SalaryCalculator from '../components/SalaryCalculator';

type SaveState = 'saved' | 'pending' | 'saving' | 'error';

export default function BudgetEditor() {
  const { id = '' } = useParams();
  const [budget, setBudget] = useState<FullBudget | null>(null);
  const [error, setError] = useState('');
  const [view, setView] = useState<'document' | 'tabs'>('document');
  const [activeTab, setActiveTab] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const dirty = useRef(false);
  const latest = useRef<FullBudget | null>(null);
  latest.current = budget;

  // Remember which sections are collapsed, per budget, in this browser
  useEffect(() => {
    try { setCollapsed(new Set(JSON.parse(localStorage.getItem(`bb_collapsed_${id}`) || '[]'))); } catch { setCollapsed(new Set()); }
  }, [id]);
  const saveCollapsed = (next: Set<string>) => {
    setCollapsed(next);
    try { localStorage.setItem(`bb_collapsed_${id}`, JSON.stringify([...next])); } catch { /* storage unavailable */ }
  };
  const toggleSection = (sectionId: string) => {
    const next = new Set(collapsed);
    if (next.has(sectionId)) next.delete(sectionId); else next.add(sectionId);
    saveCollapsed(next);
  };

  useEffect(() => {
    getBudget(id).then((b) => { setBudget(b); setActiveTab(b.sections[0]?.id || ''); }).catch((e) => setError(e.message));
  }, [id]);

  // ---- autosave: the whole budget is encrypted on this device and saved shortly after each change ----
  const flush = useCallback(async () => {
    if (!dirty.current || !latest.current) return;
    dirty.current = false;
    setSaveState('saving');
    try {
      await saveBudget(latest.current);
      setSaveState(dirty.current ? 'pending' : 'saved');
    } catch (e) {
      dirty.current = true;
      setSaveState('error');
      setError(`Couldn't save: ${(e as Error).message}`);
    }
  }, []);

  useEffect(() => {
    if (!dirty.current) return;
    const t = setTimeout(flush, 700);
    return () => clearTimeout(t);
  }, [budget, flush]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty.current) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => { window.removeEventListener('beforeunload', warn); flush(); };
  }, [flush]);

  const update = useCallback((fn: (b: FullBudget) => FullBudget) => {
    dirty.current = true;
    setSaveState('pending');
    setError('');
    setBudget((b) => {
      if (!b) return b;
      const next = fn(b);
      return { ...next, items: rollUp(next.items) }; // keep parent lines equal to the sum of their sub-lines
    });
  }, []);

  const planned = useMemo(() => (budget ? summarise(budget.sections, budget.items) : null), [budget]);

  if (error && !budget) return <div className="space-y-4"><BackLink /><ErrorNote>{error}</ErrorNote></div>;
  if (!budget || !planned) return <PageLoader />;

  // ---- edits (all local; autosave writes them) ----
  const patchBudget = (body: Partial<FullBudget>) => update((b) => ({ ...b, ...body }));
  const patchItem = (itemId: string, body: Partial<Item>) => update((b) => ({ ...b, items: b.items.map((i) => (i.id === itemId ? { ...i, ...body } : i)) }));
  const newItem = (b: FullBudget, sectionId: string, name: string, planned = 0): Item => ({
    id: newId(), budgetId: b.id, sectionId, name, planned, actual: 0, kind: 'fixed', active: true, flagged: false,
    order: topLevel(b.items.filter((i) => i.sectionId === sectionId)).length, parentId: null,
  });
  const addItem = (sectionId: string) => update((b) => ({ ...b, items: [...b.items, newItem(b, sectionId, 'New item')] }));

  /** Adds a sub-line under a line. The first sub-line takes over the line's amount so totals don't suddenly change. */
  const addSubItem = (parentId: string) => {
    const next = new Set(collapsed); next.delete(parentId); saveCollapsed(next); // make sure the new sub-line is visible
    update((b) => {
      const parent = b.items.find((i) => i.id === parentId);
      if (!parent || parent.parentId) return b;
      const siblings = childrenOf(b.items, parentId);
      const sub: Item = {
        id: newId(), budgetId: b.id, sectionId: parent.sectionId, name: 'New sub-line',
        planned: siblings.length ? 0 : parent.planned, actual: siblings.length ? 0 : parent.actual,
        kind: parent.kind, active: true, flagged: false, order: siblings.length, parentId,
      };
      return { ...b, items: [...b.items, sub] };
    });
  };

  /** Moves a line one place up or down among its neighbours (lines in the same section, or sub-lines under the same parent). */
  const moveItem = (itemId: string, dir: -1 | 1) => update((b) => {
    const item = b.items.find((i) => i.id === itemId);
    if (!item) return b;
    const siblings = b.items
      .filter((i) => i.sectionId === item.sectionId && (i.parentId || null) === (item.parentId || null))
      .sort((x, y) => x.order - y.order);
    const from = siblings.findIndex((i) => i.id === itemId);
    const to = from + dir;
    if (to < 0 || to >= siblings.length) return b;
    [siblings[from], siblings[to]] = [siblings[to], siblings[from]];
    const order = new Map(siblings.map((i, idx) => [i.id, idx]));
    return { ...b, items: b.items.map((i) => (order.has(i.id) ? { ...i, order: order.get(i.id)! } : i)) };
  });

  /** Deletes a line with its sub-lines. Removing the last sub-line leaves the parent as a normal line at R0. */
  const deleteItem = (itemId: string) => {
    const item = budget.items.find((i) => i.id === itemId);
    const kids = budget.items.filter((i) => i.parentId === itemId).length;
    if (kids && !window.confirm(`Delete "${item?.name}" and its ${kids} sub-line${kids === 1 ? '' : 's'}?`)) return;
    update((b) => {
      const target = b.items.find((i) => i.id === itemId);
      let items = b.items.filter((i) => i.id !== itemId && i.parentId !== itemId);
      const pid = target?.parentId;
      if (pid && !items.some((i) => i.parentId === pid)) items = items.map((i) => (i.id === pid ? { ...i, planned: 0, actual: 0 } : i));
      return { ...b, items };
    });
  };

  /** Saves the calculator and writes its net pay onto the personal salary line (creating the line if needed). */
  const applySalary = (calc: NonNullable<FullBudget['salaryCalc']>, net: number) => update((b) => {
    const section = b.sections.find((s) => s.key === 'p_income');
    if (!section) return { ...b, salaryCalc: calc };
    const lines = b.items.filter((i) => i.sectionId === section.id && !b.items.some((c) => c.parentId === i.id));
    const line = lines.find((i) => /salary/i.test(i.name)) || lines[0];
    const items = line ? b.items.map((i) => (i.id === line.id ? { ...i, planned: net } : i)) : [...b.items, newItem(b, section.id, 'Salary (net)', net)];
    return { ...b, salaryCalc: calc, items };
  });

  /** Business salary calculator: fills the payroll lines and carries the nett salary to the personal salary line. */
  const applyPayroll = (gross: number, age: number, r: PayeResult) => update((b) => {
    const calc = { ...(b.salaryCalc || { retirement: 0, medical: 0, medicalMembers: 1, other: 0 }), gross, age };
    let items = [...b.items];
    const setLine = (sectionId: string, match: RegExp, name: string, amount: number) => {
      const line = items.find((i) => i.sectionId === sectionId && match.test(i.name) && !items.some((c) => c.parentId === i.id));
      if (line) items = items.map((i) => (i.id === line.id ? { ...i, planned: amount } : i));
      else items = [...items, newItem({ ...b, items }, sectionId, name, amount)];
    };
    const payroll = b.sections.find((s) => s.key === 'b_payroll');
    if (payroll) {
      setLine(payroll.id, /salar|wage/i, 'Salaries & wages', r.gross);
      setLine(payroll.id, /uif/i, 'UIF (employer 1%)', r.uifEmployer);
      setLine(payroll.id, /sdl/i, 'SDL (1%)', r.sdl);
    }
    const income = b.sections.find((s) => s.key === 'p_income');
    if (income) setLine(income.id, /salary/i, 'Salary (net)', r.net);
    return { ...b, salaryCalc: calc, items };
  });

  const allCollapsed = budget.sections.length > 0 && budget.sections.every((s) => collapsed.has(s.id));
  const sectionProps = { budget, collapsed, onToggle: toggleSection, onPatchItem: patchItem, onAdd: addItem, onAddSub: addSubItem, onMove: moveItem, onDelete: deleteItem, onPatchBudget: patchBudget, income: planned.income, onApplySalary: applySalary, onApplyPayroll: applyPayroll };
  const groups = (['business', 'personal'] as const).map((g) => ({ g, sections: budget.sections.filter((s) => s.group === g) })).filter((x) => x.sections.length);

  return (
    <div className="space-y-6">
      <BackLink />
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <span className="badge bg-emerald/10 text-emerald">{BUDGET_TYPE_LABEL[budget.type]}</span>
          {editingName ? (
            <NameEditor value={budget.name} onSave={(name) => { patchBudget({ name }); setEditingName(false); }} />
          ) : (
            <h1 className="group mt-2 flex items-center gap-2 text-3xl font-extrabold">
              {budget.name}
              <button onClick={() => setEditingName(true)} className="rounded-lg p-1 text-neutral-400 opacity-60 hover:bg-white hover:text-ink group-hover:opacity-100" aria-label="Rename"><Pencil size={16} /></button>
            </h1>
          )}
          <div className="mt-1 flex items-center gap-2 text-sm text-neutral-600">
            <select className="rounded-lg border border-line bg-white px-2 py-1" value={budget.month} onChange={(e) => patchBudget({ month: Number(e.target.value) })}>
              {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
            <input type="number" className="w-20 rounded-lg border border-line bg-white px-2 py-1" value={budget.year} onChange={(e) => patchBudget({ year: Number(e.target.value) })} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="flex rounded-xl border border-line bg-white p-1">
            <button onClick={() => setView('document')} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold ${view === 'document' ? 'bg-emerald-deep text-white' : 'text-neutral-600'}`}><Columns2 size={15} /> Document</button>
            <button onClick={() => setView('tabs')} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold ${view === 'tabs' ? 'bg-emerald-deep text-white' : 'text-neutral-600'}`}><LayoutGrid size={15} /> Tabbed</button>
          </div>
          {view === 'document' && (
            <button className="btn-ghost" onClick={() => saveCollapsed(allCollapsed ? new Set() : new Set(budget.sections.map((s) => s.id)))}>
              {allCollapsed ? <><ChevronsUpDown size={16} /> Expand all</> : <><ChevronsDownUp size={16} /> Collapse all</>}
            </button>
          )}
          <button className="btn-ghost" onClick={() => exportBudgetPdf(budget)}><FileDown size={16} /> PDF</button>
          <button className="btn-ghost" onClick={() => exportBudgetJson(budget)}><Braces size={16} /> JSON</button>
        </div>
      </div>

      <SaveStatus state={saveState} onRetry={flush} />
      <ErrorNote>{error}</ErrorNote>

      {/* Sections */}
      {view === 'document' ? (
        budget.type === 'combined' ? (
          <div className="grid gap-6 lg:grid-cols-2">
            {groups.map(({ g, sections }) => (
              <div key={g} className="space-y-4">
                <ColumnHeading budget={budget} group={g} />
                {sections.map((s) => <SectionCard key={s.id} section={s} {...sectionProps} />)}
                <GroupTotals budget={budget} group={g} />
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-4">
            <ColumnHeading budget={budget} group={budget.type === 'business' ? 'business' : 'personal'} />
            <div className="grid items-start gap-4 lg:grid-cols-2">
              {budget.sections.map((s) => <SectionCard key={s.id} section={s} {...sectionProps} />)}
            </div>
            <GroupTotals budget={budget} group={budget.type === 'business' ? 'business' : 'personal'} />
          </div>
        )
      ) : (
        <div className="space-y-4">
          <div className="flex gap-1 overflow-x-auto rounded-xl border border-line bg-white p-1">
            {budget.sections.map((s) => (
              <button key={s.id} onClick={() => setActiveTab(s.id)} className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold ${activeTab === s.id ? 'bg-emerald-deep text-white' : 'text-neutral-600 hover:bg-canvas'}`}>
                {budget.type === 'combined' && <span className="mr-1 opacity-60">{s.group === 'business' ? 'B' : 'P'} ·</span>}{s.name}
              </button>
            ))}
          </div>
          {budget.sections.filter((s) => s.id === activeTab).map((s) => (
            <div key={s.id} className="space-y-4">
              <SectionCard section={s} {...sectionProps} collapsed={new Set()} />
              <GroupTotals budget={budget} group={s.group} />
            </div>
          ))}
        </div>
      )}

      {/* Notes */}
      <section className="card p-5">
        <p className="label">Budget notes</p>
        <NotesBox value={budget.notes} onSave={(notes) => patchBudget({ notes })} />
      </section>

    </div>
  );
}

function NameEditor({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  return (
    <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); onSave(v.trim() || value); }}>
      <input className="input max-w-sm text-xl font-bold" value={v} onChange={(e) => setV(e.target.value)} autoFocus onBlur={() => onSave(v.trim() || value)} />
    </form>
  );
}

function NotesBox({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  return <textarea className="input min-h-[90px]" value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onSave(v)} placeholder="Reminders, goals for this month, anything..." />;
}

interface SectionProps {
  section: Section;
  budget: FullBudget;
  collapsed: Set<string>;
  onToggle: (sectionId: string) => void;
  income: number;
  onPatchItem: (id: string, body: Partial<Item>) => void;
  onAdd: (sectionId: string) => void;
  onAddSub: (parentId: string) => void;
  onMove: (id: string, dir: -1 | 1) => void;
  onDelete: (id: string) => void;
  onPatchBudget: (body: Partial<FullBudget>) => void;
  onApplySalary: (calc: NonNullable<FullBudget['salaryCalc']>, net: number) => void;
  onApplyPayroll: (gross: number, age: number, r: PayeResult) => void;
}

function SectionCard({ section, budget, collapsed, onToggle, income, onPatchItem, onAdd, onAddSub, onMove, onDelete, onPatchBudget, onApplySalary, onApplyPayroll }: SectionProps) {
  const sectionItems = budget.items.filter((i) => i.sectionId === section.id);
  const items = topLevel(sectionItems).sort((x, y) => x.order - y.order); // parents already include their sub-lines
  const totalP = items.reduce((t, i) => t + i.planned, 0);
  const roleColor = { income: 'bg-emerald', savings: 'bg-gold', debt: 'bg-red-500', giving: 'bg-pink-500', expense: 'bg-neutral-400' }[section.role];
  const personalIncome = budget.sections.filter((s) => s.group === 'personal' && s.role === 'income').flatMap((s) => topLevel(budget.items.filter((i) => i.sectionId === s.id))).reduce((t, i) => t + i.planned, 0);
  const givingBase = budget.type === 'business' ? income : personalIncome;

  const isCollapsed = collapsed.has(section.id);
  const hasBusiness = budget.sections.some((s) => s.key === 'b_payroll');
  const hasPersonal = budget.sections.some((s) => s.key === 'p_income');

  return (
    <section className="card overflow-hidden break-inside-avoid">
      <button type="button" onClick={() => onToggle(section.id)} aria-expanded={!isCollapsed}
        className={`flex w-full items-center justify-between gap-2 px-4 py-3 text-left hover:bg-canvas/60 ${isCollapsed ? '' : 'border-b border-line'}`}>
        <h3 className="flex items-center gap-2 font-bold">
          <ChevronDown size={16} className={`shrink-0 text-neutral-400 transition-transform ${isCollapsed ? '-rotate-90' : ''}`} />
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${roleColor}`} />{section.name}
          {isCollapsed && <span className="text-xs font-normal text-neutral-400">({items.length})</span>}
        </h3>
        <span className="text-sm font-extrabold">{zar(totalP)}</span>
      </button>
      {!isCollapsed && (<>
      <div className="px-2 py-1">
        <div className="hidden grid-cols-[1fr_130px_auto] gap-2 px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-400 sm:grid">
          <span>Item</span><span className="text-right">Amount</span><span className="w-[76px]" />
        </div>
        {items.map((it, idx) => {
          const kids = childrenOf(sectionItems, it.id);
          const open = !collapsed.has(it.id);
          return (
            <div key={it.id}>
              <ItemRow item={it} subCount={kids.length} canUp={idx > 0} canDown={idx < items.length - 1} onMove={(d) => onMove(it.id, d)} open={open} onToggleSubs={() => onToggle(it.id)} onAddSub={() => onAddSub(it.id)}
                onPatch={(b) => onPatchItem(it.id, b)} onDelete={() => onDelete(it.id)} />
              {kids.length > 0 && open && (
                <div className="ml-4 border-l-2 border-emerald/20 pl-1">
                  {kids.map((k, ki) => <ItemRow key={k.id} item={k} isSub canUp={ki > 0} canDown={ki < kids.length - 1} onMove={(d) => onMove(k.id, d)} onPatch={(b) => onPatchItem(k.id, b)} onDelete={() => onDelete(k.id)} />)}
                  <button onClick={() => onAddSub(it.id)} className="ml-2 inline-flex items-center gap-1 py-1.5 text-xs font-semibold text-emerald hover:underline"><Plus size={13} /> Add sub-line</button>
                </div>
              )}
            </div>
          );
        })}
        {items.length === 0 && <p className="px-2 py-3 text-sm italic text-neutral-400">No items yet.</p>}
        <div className="flex items-center justify-between px-2 py-2">
          <button onClick={() => onAdd(section.id)} className="inline-flex items-center gap-1 text-sm font-semibold text-emerald hover:underline"><Plus size={15} /> Add item</button>
        </div>
      </div>

      {section.key === 'p_income' && !hasBusiness && (
        <div className="border-t border-line px-4 pb-4">
          <SalaryCalculator saved={budget.salaryCalc} onApply={onApplySalary} />
        </div>
      )}

      {(section.role === 'giving' || section.key === 'p_debt' || section.key === 'b_payroll') && (
        <div className="border-t border-line px-4 pb-4">
          {section.role === 'giving' && <GivingControl percent={budget.givingPercent} base={givingBase} current={totalP} onChange={(givingPercent) => onPatchBudget({ givingPercent })} />}
          {section.key === 'p_debt' && <PartnerBanner partner="finfix" budgetId={budget.id} />}
          {section.key === 'b_payroll' && <PayrollCalculator savedGross={budget.salaryCalc?.gross} savedAge={budget.salaryCalc?.age} onCalculate={onApplyPayroll} hasPersonal={hasPersonal} />}
        </div>
      )}
      </>)}
    </section>
  );
}

function GivingControl({ percent, base, current, onChange }: { percent: number; base: number; current: number; onChange: (n: number) => void }) {
  const [v, setV] = useState(percent);
  useEffect(() => setV(percent), [percent]);
  const target = (base * v) / 100;
  return (
    <div className="mt-3 rounded-xl bg-pink-50 p-3">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="flex items-center gap-1.5 font-bold"><Heart size={15} className="text-pink-500" /> Giving / Tithe %</span>
        <span className="flex items-center gap-1">
          <input type="number" min={0} max={100} step={0.5} className="w-16 rounded-lg border border-line bg-white px-2 py-1 text-right text-sm" value={v} onChange={(e) => setV(Number(e.target.value))} onBlur={() => onChange(v)} />%
        </span>
      </div>
      <input type="range" min={0} max={30} step={0.5} value={v} onChange={(e) => setV(Number(e.target.value))} onMouseUp={() => onChange(v)} onTouchEnd={() => onChange(v)} onKeyUp={() => onChange(v)} className="mt-2 w-full accent-pink-500" />
      <p className="text-xs text-neutral-600">Target: <strong>{zar(target)}</strong> of {zar(base)} income. Planned giving: <strong>{zar(current)}</strong>{current < target ? ` (${zar(target - current)} short)` : ''}.</p>
    </div>
  );
}

interface ItemRowProps {
  item: Item;
  onPatch: (b: Partial<Item>) => void;
  onDelete: () => void;
  /** Sub-line rows are indented and can't have sub-lines of their own. */
  isSub?: boolean;
  subCount?: number;
  open?: boolean;
  onToggleSubs?: () => void;
  onAddSub?: () => void;
  onMove?: (dir: -1 | 1) => void;
  canUp?: boolean;
  canDown?: boolean;
}

function ItemRow({ item, onPatch, onDelete, isSub, subCount = 0, open, onToggleSubs, onAddSub, onMove, canUp, canDown }: ItemRowProps) {
  const isParent = subCount > 0;
  const [name, setName] = useState(item.name);
  const [planned, setPlanned] = useState(String(item.planned || ''));
  // Pick up changes made elsewhere (e.g. the salary calculator filling this line)
  useEffect(() => setPlanned(String(item.planned || '')), [item.planned]);
  useEffect(() => setName(item.name), [item.name]);

  return (
    <div className={`grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1 rounded-lg px-2 py-1 hover:bg-canvas/60 sm:grid-cols-[1fr_130px_auto] ${item.flagged ? 'bg-gold/10' : ''}`}>
      <div className="flex min-w-0 items-center">
        {onMove && (
          <div className="mr-0.5 flex shrink-0 flex-col">
            <button type="button" title="Move up" aria-label="Move up" disabled={!canUp} onClick={() => onMove(-1)} className="rounded px-0.5 text-neutral-300 hover:text-emerald disabled:opacity-30 disabled:hover:text-neutral-300"><ChevronUp size={14} /></button>
            <button type="button" title="Move down" aria-label="Move down" disabled={!canDown} onClick={() => onMove(1)} className="rounded px-0.5 text-neutral-300 hover:text-emerald disabled:opacity-30 disabled:hover:text-neutral-300"><ChevronDown size={14} /></button>
          </div>
        )}
        {isParent && (
          <button type="button" onClick={onToggleSubs} aria-expanded={open} aria-label={open ? 'Hide sub-lines' : 'Show sub-lines'} className="shrink-0 rounded-md p-1 text-neutral-400 hover:text-ink">
            <ChevronDown size={14} className={`transition-transform ${open ? '' : '-rotate-90'}`} />
          </button>
        )}
        <input className={`min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 py-1 text-sm hover:border-line focus:border-emerald focus:bg-white focus:outline-none ${isParent ? 'font-semibold' : ''} ${isSub ? 'text-neutral-700' : ''}`}
          value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== item.name && onPatch({ name: name.trim() })} />
        {isParent && !open && <span className="shrink-0 text-xs text-neutral-400">({subCount})</span>}
      </div>
      <div className="row-span-2 flex items-center justify-end gap-0.5 sm:order-last sm:row-span-1">
        {!isSub && onAddSub && <button title="Add sub-line" aria-label="Add sub-line" onClick={onAddSub} className="rounded-md p-1 text-neutral-300 hover:text-emerald"><ListPlus size={14} /></button>}
        <button title="Flag" onClick={() => onPatch({ flagged: !item.flagged })} className={`rounded-md p-1 ${item.flagged ? 'text-[#B7791F]' : 'text-neutral-300 hover:text-neutral-500'}`}><Flag size={14} fill={item.flagged ? 'currentColor' : 'none'} /></button>
        <button title="Delete" onClick={onDelete} className="rounded-md p-1 text-neutral-300 hover:text-red-600"><Trash2 size={14} /></button>
      </div>
      <div className="flex gap-2 sm:contents">
        {isParent ? (
          <div className="flex-1 py-1 pr-2 text-right text-sm font-semibold" title="Total of the sub-lines">{zar(item.planned)}</div>
        ) : (
          <MoneyInput label="Amount" value={planned} onChange={setPlanned} onCommit={() => Number(planned || 0) !== item.planned && onPatch({ planned: Number(planned || 0) })} />
        )}
      </div>
    </div>
  );
}

function MoneyInput({ label, value, onChange, onCommit, over }: { label: string; value: string; onChange: (v: string) => void; onCommit: () => void; over?: boolean }) {
  return (
    <label className="relative flex-1">
      <span className="sr-only">{label}</span>
      <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-xs text-neutral-400">R</span>
      <input type="number" inputMode="decimal" step="0.01" min={0} placeholder="0.00" aria-label={label}
        className={`w-full rounded-md border border-line bg-white py-1 pl-5 pr-2 text-right text-sm focus:border-emerald focus:outline-none ${over ? 'text-red-600' : ''}`}
        value={value} onChange={(e) => onChange(e.target.value)} onBlur={onCommit} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
    </label>
  );
}

function GroupTotals({ budget, group }: { budget: FullBudget; group: SectionGroup }) {
  const sections = budget.sections.filter((s) => s.group === group);
  const ids = new Set(sections.map((s) => s.id));
  const items = budget.items.filter((i) => ids.has(i.sectionId));
  const p = summarise(sections, items, 'planned');
  const label = group === 'business' ? 'Business' : 'Personal';
  const incomeLabel = group === 'business' ? 'Revenue' : 'Income';
  const rows: [string, number][] = [
    [incomeLabel, p.income],
    ['Savings & planning', p.savings],
  ];
  return (
    <section className="overflow-hidden rounded-2xl bg-emerald-deep text-white">
      <div className="flex items-baseline justify-between px-4 pt-4">
        <h3 className="font-bold">{label} totals</h3>
      </div>
      <div className="px-4 pb-4 pt-2">
        <div className="flex items-end justify-between gap-3 border-b border-white/15 pb-3">
          <span className="text-sm text-emerald-100/80">Total {label.toLowerCase()} expenses</span>
          <span className="text-2xl font-extrabold text-gold">{zar(p.expenses)}</span>
        </div>
        <table className="mt-2 w-full text-sm [&_td]:py-1">
          <tbody>
            {rows.map(([l, pv]) => (
              <tr key={l}><td className="text-emerald-100/80">{l}</td><td className="text-right">{zar(pv)}</td></tr>
            ))}
            <tr className="border-t border-white/15 font-bold">
              <td className="pt-2">Left over</td>
              <td className={`pt-2 text-right ${p.remaining < 0 ? 'text-red-300' : 'text-emerald-300'}`}>{zar(p.remaining)}</td>
              </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Side heading with that side's left-over total: green when positive, red when negative. */
function ColumnHeading({ budget, group }: { budget: FullBudget; group: SectionGroup }) {
  const sections = budget.sections.filter((s) => s.group === group);
  const ids = new Set(sections.map((s) => s.id));
  const sum = summarise(sections, budget.items.filter((i) => ids.has(i.sectionId)));
  const left = sum.remaining;
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1 border-b-2 border-emerald-deep pb-2">
      <h2 className="text-lg font-extrabold uppercase tracking-wide">{group === 'business' ? 'Business' : 'Personal'}</h2>
      <div className="flex items-end gap-5 text-right leading-tight sm:gap-8">
        <p>
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-neutral-500">Total expenses</span>
          <span className="text-xl font-extrabold text-ink">{zar(sum.expenses)}</span>
        </p>
        <p>
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-neutral-500">{left < 0 ? 'Short by' : 'Left over'}</span>
          <span className={`text-xl font-extrabold ${left < 0 ? 'text-red-600' : 'text-emerald'}`}>{zar(Math.abs(left))}</span>
        </p>
      </div>
    </div>
  );
}

function SaveStatus({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  return (
    <p className="flex items-center gap-1.5 text-xs text-neutral-500">
      <Lock size={13} className="text-emerald" /> Encrypted on your device
      <span className="mx-1 text-neutral-300">·</span>
      {state === 'saved' && <><Check size={13} className="text-emerald" /> Saved</>}
      {(state === 'pending' || state === 'saving') && <><Spinner size={12} /> Saving...</>}
      {state === 'error' && <><AlertCircle size={13} className="text-red-600" /> <span className="text-red-600">Not saved</span> <button onClick={onRetry} className="font-semibold text-emerald hover:underline">Retry</button></>}
    </p>
  );
}

function BackLink() {
  return <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-semibold text-neutral-600 hover:text-ink"><ArrowLeft size={16} /> Back to my budgets</Link>;
}
