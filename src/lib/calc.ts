import type { BudgetSummary, Item, Section } from './types';

/** Totals across all items using planned amounts. */
export function summarise(sections: Section[], items: Item[], field: 'planned' | 'actual' = 'planned'): BudgetSummary {
  const roleOf = new Map(sections.map((s) => [s.id, s.role]));
  const s: BudgetSummary = { income: 0, expenses: 0, savings: 0, debt: 0, remaining: 0 };
  for (const it of items) {
    const amt = Number(it[field]) || 0;
    const role = roleOf.get(it.sectionId);
    if (role === 'income') s.income += amt;
    else if (role === 'savings') s.savings += amt;
    else if (role === 'debt') { s.debt += amt; s.expenses += amt; }
    else if (role) s.expenses += amt;
  }
  s.remaining = s.income - s.expenses - s.savings;
  return s;
}

export type DebtRisk = { ratio: number; level: 'Low' | 'Moderate' | 'High' | 'No income' };

/** Debt-to-income: below 30% Low, 30–45% Moderate, above 45% High. */
export function debtRisk(summary: BudgetSummary): DebtRisk {
  if (summary.income <= 0) return { ratio: 0, level: summary.debt > 0 ? 'High' : 'No income' };
  const ratio = summary.debt / summary.income;
  return { ratio, level: ratio < 0.3 ? 'Low' : ratio <= 0.45 ? 'Moderate' : 'High' };
}
