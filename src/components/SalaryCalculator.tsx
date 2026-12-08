import { useEffect, useRef, useState } from 'react';
import { Calculator, Check } from 'lucide-react';
import { EMPTY_SALARY, TAX_YEAR_LABEL, takeHome, type SalaryInputs } from '../lib/paye';
import { zar } from '../lib/format';

interface Props {
  saved?: SalaryInputs | null;
  /** Called (debounced) after the user changes a value: save inputs and carry net pay to the salary line. */
  onApply: (calc: SalaryInputs, net: number) => void;
}

const FIELDS: { key: keyof SalaryInputs; label: string; hint?: string; money?: boolean }[] = [
  { key: 'gross', label: 'Gross salary / month', money: true },
  { key: 'retirement', label: 'Pension, provident or RA', hint: 'Reduces your tax', money: true },
  { key: 'medical', label: 'Medical aid (your portion)', money: true },
  { key: 'medicalMembers', label: 'People on medical aid', hint: 'Including you' },
  { key: 'other', label: 'Other payslip deductions', hint: 'Union fees, staff loans...', money: true },
  { key: 'age', label: 'Your age' },
];

export default function SalaryCalculator({ saved, onApply }: Props) {
  const [open, setOpen] = useState(!saved?.gross);
  const [form, setForm] = useState<Record<keyof SalaryInputs, string>>(() => toForm(saved || EMPTY_SALARY));
  const [synced, setSynced] = useState(Boolean(saved?.gross));
  const dirty = useRef(false);

  const inputs = fromForm(form);
  const r = takeHome(inputs);

  // Carry the result over shortly after the user stops typing.
  useEffect(() => {
    if (!dirty.current) return;
    setSynced(false);
    const t = setTimeout(() => {
      dirty.current = false;
      onApply(inputs, inputs.gross > 0 ? r.net : 0);
      setSynced(true);
    }, 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form]);

  const set = (k: keyof SalaryInputs) => (e: React.ChangeEvent<HTMLInputElement>) => {
    dirty.current = true;
    setForm({ ...form, [k]: e.target.value });
  };

  return (
    <div className="mt-3 rounded-xl border border-emerald/30 bg-emerald/5">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-bold">
        <Calculator size={16} className="text-emerald" /> Salary calculator
        {inputs.gross > 0 && !open && <span className="font-normal text-neutral-600">· take-home {zar(r.net)}</span>}
        <span className="ml-auto text-xs text-emerald">{open ? 'Hide' : 'Open'}</span>
      </button>
      {open && (
        <div className="space-y-3 border-t border-emerald/20 p-3 text-sm">
          <p className="text-xs text-neutral-600">Enter your payslip figures. Your take-home pay goes straight onto your <strong>Salary (net)</strong> line.</p>
          <div className="grid grid-cols-2 gap-2">
            {FIELDS.map((f) => (
              <label key={f.key} className="block">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-neutral-500">{f.label}</span>
                <span className="relative block">
                  {f.money && <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-neutral-400">R</span>}
                  <input type="number" inputMode="decimal" min={0} step={f.money ? '0.01' : '1'} placeholder="0"
                    className={`w-full rounded-lg border border-line bg-white py-2 pr-2 text-right text-sm focus:border-emerald focus:outline-none ${f.money ? 'pl-6' : 'pl-2'}`}
                    value={form[f.key]} onChange={set(f.key)} />
                </span>
                {f.hint && <span className="mt-0.5 block text-[11px] text-neutral-500">{f.hint}</span>}
              </label>
            ))}
          </div>

          {inputs.gross > 0 && (
            <table className="w-full text-sm [&_td]:py-0.5">
              <tbody>
                <tr><td>Gross salary</td><td className="text-right">{zar(r.gross)}</td></tr>
                <tr className="text-neutral-600"><td>PAYE{r.medicalCredit > 0 ? ` (after ${zar(r.medicalCredit)} medical credit)` : ''}</td><td className="text-right">-{zar(r.paye)}</td></tr>
                <tr className="text-neutral-600"><td>UIF (1%)</td><td className="text-right">-{zar(r.uif)}</td></tr>
                {r.retirement > 0 && <tr className="text-neutral-600"><td>Pension / RA</td><td className="text-right">-{zar(r.retirement)}</td></tr>}
                {r.medical > 0 && <tr className="text-neutral-600"><td>Medical aid</td><td className="text-right">-{zar(r.medical)}</td></tr>}
                {r.other > 0 && <tr className="text-neutral-600"><td>Other deductions</td><td className="text-right">-{zar(r.other)}</td></tr>}
                <tr className="border-t border-emerald/30 text-base font-extrabold text-emerald-deep"><td className="pt-1.5">Take-home pay</td><td className="pt-1.5 text-right">{zar(r.net)}</td></tr>
              </tbody>
            </table>
          )}
          {inputs.gross > 0 && (
            <p className={`flex items-center gap-1.5 text-xs ${synced ? 'text-emerald' : 'text-neutral-500'}`}>
              {synced ? <><Check size={14} /> Carried over to your Salary (net) line</> : 'Updating your Salary (net) line...'}
            </p>
          )}
          <p className="text-[11px] text-neutral-500">Estimate using SARS {TAX_YEAR_LABEL} tables. Your actual payslip may differ slightly (e.g. bonuses, fringe benefits, travel allowance).</p>
        </div>
      )}
    </div>
  );
}

function toForm(s: SalaryInputs): Record<keyof SalaryInputs, string> {
  const v = (n: number) => (n ? String(n) : '');
  return { gross: v(s.gross), retirement: v(s.retirement), medical: v(s.medical), medicalMembers: String(s.medicalMembers ?? 1), other: v(s.other), age: String(s.age || 35) };
}

function fromForm(f: Record<keyof SalaryInputs, string>): SalaryInputs {
  const n = (x: string) => Math.max(0, Number(x) || 0);
  return { gross: n(f.gross), retirement: n(f.retirement), medical: n(f.medical), medicalMembers: Math.round(n(f.medicalMembers)), other: n(f.other), age: Math.round(n(f.age)) || 35 };
}
