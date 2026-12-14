import type { BudgetSummary, Item, Section } from './types';

/**
 * Sub-lines: a parent line's amount is always the sum of its sub-lines.
 * Totals count top-level lines only (parents already include their sub-lines), so nothing is counted twice.
 */
export const topLevel = (items: Item[]) => items.filter((i) => !i.parentId);
export const childrenOf = (items: Item[], parentId: string) => items.filter((i) => i.parentId === parentId).sort((a, b) => a.order - b.order);

/** Recomputes every parent line's amounts from its sub-lines. Lines without sub-lines are left as they are. */
export function rollUp(items: Item[]): Item[] {
  const sums = new Map<string, { planned: number; actual: number }>();
  for (const i of items) {
    if (!i.parentId) continue;
    const t = sums.get(i.parentId) || { planned: 0, actual: 0 };
    t.planned += Number(i.planned) || 0;
    t.actual += Number(i.actual) || 0;
    sums.set(i.parentId, t);
  }
  return items.map((i) => {
    const t = sums.get(i.id);
    if (!t) return i;
    const planned = Math.round(t.planned * 100) / 100;
    const actual = Math.round(t.actual * 100) / 100;
    return planned === i.planned && actual === i.actual ? i : { ...i, planned, actual };
  });
}

/** Totals across all items using planned amounts. */
export function summarise(sections: Section[], items: Item[], field: 'planned' | 'actual' = 'planned'): BudgetSummary {
  const roleOf = new Map(sections.map((s) => [s.id, s.role]));
  const s: BudgetSummary = { income: 0, expenses: 0, savings: 0, debt: 0, remaining: 0 };
  for (const it of topLevel(rollUp(items))) {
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
