import { useState } from 'react';
import { Calculator, Check } from 'lucide-react';
import { monthlyPaye, TAX_YEAR_LABEL, type PayeResult } from '../lib/paye';
import { zar } from '../lib/format';

interface Props {
  savedGross?: number;
  savedAge?: number;
  /** Called when the user presses Calculate. */
  onCalculate: (gross: number, age: number, result: PayeResult) => void;
  /** Whether the net pay is carried to a personal salary line. */
  hasPersonal: boolean;
}

/** Business-side salary calculator: gross in, PAYE + UIF + SDL worked out, net out. */
export default function PayrollCalculator({ savedGross, savedAge, onCalculate, hasPersonal }: Props) {
  const [gross, setGross] = useState(savedGross ? String(savedGross) : '');
  const [age, setAge] = useState(String(savedAge || 35));
  const [result, setResult] = useState<PayeResult | null>(() => (savedGross ? monthlyPaye(savedGross, savedAge || 35, true) : null));
  const [done, setDone] = useState(Boolean(savedGross));

  const calculate = () => {
    const g = Math.max(0, Number(gross) || 0);
    const a = Math.round(Number(age) || 35);
    const r = monthlyPaye(g, a, true);
    setResult(r);
    setDone(true);
    onCalculate(g, a, r);
  };

  return (
    <div className="mt-3 rounded-xl border border-emerald/30 bg-emerald/5 p-3 text-sm">
      <p className="flex items-center gap-2 font-bold"><Calculator size={16} className="text-emerald" /> Salary calculator</p>
      <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); calculate(); }}>
        <label className="min-w-[150px] flex-1">
          <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-neutral-500">Gross salary / month</span>
          <span className="relative block">
            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-neutral-400">R</span>
            <input type="number" inputMode="decimal" min={0} step="0.01" placeholder="0" autoFocus={!savedGross}
              className="w-full rounded-lg border border-line bg-white py-2 pl-6 pr-2 text-right text-sm focus:border-emerald focus:outline-none"
              value={gross} onChange={(e) => { setGross(e.target.value); setDone(false); }} />
          </span>
        </label>
        <label className="w-20">
          <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-neutral-500">Age</span>
          <input type="number" inputMode="numeric" min={16} className="w-full rounded-lg border border-line bg-white px-2 py-2 text-right text-sm focus:border-emerald focus:outline-none"
            value={age} onChange={(e) => { setAge(e.target.value); setDone(false); }} />
        </label>
        <button type="submit" className="btn-primary py-2">Calculate</button>
      </form>

      {result && result.gross > 0 && (
        <table className="mt-3 w-full [&_td]:py-0.5">
          <tbody>
            <tr><td>Gross salary</td><td className="text-right">{zar(result.gross)}</td></tr>
            <tr className="text-neutral-600"><td>PAYE</td><td className="text-right">-{zar(result.paye)}</td></tr>
            <tr className="text-neutral-600"><td>UIF (employee 1%)</td><td className="text-right">-{zar(result.uifEmployee)}</td></tr>
            <tr className="border-t border-emerald/30 text-base font-extrabold text-emerald-deep"><td className="pt-1.5">Nett salary</td><td className="pt-1.5 text-right">{zar(result.net)}</td></tr>
            <tr><td colSpan={2} className="pt-3 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">Business also pays</td></tr>
            <tr className="text-neutral-600"><td>UIF (employer 1%)</td><td className="text-right">{zar(result.uifEmployer)}</td></tr>
            <tr className="text-neutral-600"><td>SDL (1%)</td><td className="text-right">{zar(result.sdl)}</td></tr>
            <tr className="font-bold"><td>Total cost to business</td><td className="text-right">{zar(result.costToCompany)}</td></tr>
          </tbody>
        </table>
      )}
      {result && result.gross > 0 && (
        <p className={`mt-2 flex items-center gap-1.5 text-xs ${done ? 'text-emerald' : 'text-neutral-500'}`}>
          {done
            ? <><Check size={14} /> Payroll lines updated{hasPersonal ? ' and nett salary carried to your personal Salary (net)' : ''}</>
            : 'Press Calculate to update'}
        </p>
      )}
      <p className="mt-2 text-[11px] text-neutral-500">Estimate using SARS {TAX_YEAR_LABEL} tables. Confirm with your payroll provider or accountant.</p>
    </div>
  );
}
