/**
 * Encrypted storage for budgets and goals. Everything is encrypted here, in the browser,
 * before it's sent; the server only ever stores and returns sealed blobs.
 */
import { api } from './api';
import { dataKey, decryptJson, encryptJson, type Sealed } from './crypto';
import { childrenOf, rollUp, summarise, topLevel } from './calc';
import { templateFor } from './templates';
import type { Budget, BudgetSummary, BudgetType, FullBudget, Goal, Item, ParsedPreview, PreviewItem, Section } from './types';

interface VaultRecord extends Sealed { id: string; createdAt: string; updatedAt: string }

export const newId = () => crypto.randomUUID();
const now = () => new Date().toISOString();

async function listDecrypted<T>(collection: 'budgets' | 'goals'): Promise<{ items: T[]; unreadable: number }> {
  const { records } = await api<{ records: VaultRecord[] }>(`/api/${collection}`);
  const key = dataKey();
  let unreadable = 0;
  const items: T[] = [];
  for (const r of records) {
    try { items.push(await decryptJson<T>(key, r)); } catch { unreadable++; }
  }
  return { items, unreadable };
}

async function put(collection: 'budgets' | 'goals', id: string, value: unknown) {
  const sealed = await encryptJson(dataKey(), value);
  await api(`/api/${collection}/${id}`, { method: 'PUT', body: sealed });
}

// ---------- budgets ----------
export type BudgetRow = FullBudget & { summary: BudgetSummary };

export async function listBudgets(): Promise<{ budgets: BudgetRow[]; unreadable: number }> {
  const { items, unreadable } = await listDecrypted<FullBudget>('budgets');
  const budgets = items
    .map((b) => ({ ...b, summary: summarise(b.sections, b.items) }))
    .sort((a, b) => b.year - a.year || b.month - a.month || b.updatedAt.localeCompare(a.updatedAt));
  return { budgets, unreadable };
}

export async function getBudget(id: string): Promise<FullBudget> {
  const { record } = await api<{ record: VaultRecord }>(`/api/budgets/${id}`);
  const b = await decryptJson<FullBudget>(dataKey(), record);
  return { ...b, items: rollUp(b.items) };
}

/** Turns a section's lines into preview lines, keeping sub-lines under their parent. */
function toPreviewLines(items: Item[], sectionId: string): PreviewItem[] {
  const inSection = items.filter((i) => i.sectionId === sectionId);
  return topLevel(inSection).sort((x, y) => x.order - y.order).map((i) => {
    const kids = childrenOf(inSection, i.id);
    return { name: i.name, planned: i.planned, actual: i.actual, flagged: i.flagged, ...(kids.length ? { children: kids.map((k) => ({ name: k.name, planned: k.planned, actual: k.actual, flagged: k.flagged })) } : {}) };
  });
}

/** Creates the budget lines (and any sub-lines) for one section from preview lines. */
function linesFromPreview(budgetId: string, sectionId: string, lines: PreviewItem[], startOrder = 0): Item[] {
  const out: Item[] = [];
  const make = (l: PreviewItem, order: number, parentId: string | null): Item => ({
    id: newId(), budgetId, sectionId, name: String(l.name || 'Item').slice(0, 80),
    planned: Number(l.planned) || 0, actual: Number(l.actual) || 0, kind: 'fixed', active: true, flagged: Boolean(l.flagged), order, parentId,
  });
  lines.forEach((l, ii) => {
    const parent = make(l, startOrder + ii, null);
    out.push(parent);
    (l.children || []).forEach((c, ci) => out.push(make(c, ci, parent.id)));
  });
  return out;
}

export async function saveBudget(b: FullBudget): Promise<FullBudget> {
  const next = { ...b, updatedAt: now() };
  await put('budgets', b.id, next);
  return next;
}

export async function deleteBudget(id: string) {
  await api(`/api/budgets/${id}`, { method: 'DELETE' });
}

type BudgetBasics = { name: string; type: BudgetType; month: number; year: number; notes?: string; givingPercent?: number; salaryCalc?: Budget['salaryCalc'] };

/** New budget from the template. With a preview (AI parse or backup), lines come from it instead of the defaults. */
export function buildBudget(data: BudgetBasics, preview?: ParsedPreview): FullBudget {
  const ts = now();
  const id = newId();
  const sections: Section[] = [];
  const items: Item[] = [];
  templateFor(data.type).forEach((t, si) => {
    const section: Section = { id: newId(), budgetId: id, key: t.key, name: t.name, group: t.group, role: t.role, order: si };
    sections.push(section);
    const lines: PreviewItem[] = preview ? preview.sections.find((p) => p.key === t.key)?.items || [] : t.items.map((i) => ({ name: i.name, planned: 0, actual: 0 }));
    items.push(...linesFromPreview(id, section.id, lines));
  });
  return {
    id, userId: '', name: data.name.trim() || 'My budget', type: data.type,
    month: Math.min(12, Math.max(1, data.month || new Date().getMonth() + 1)), year: data.year || new Date().getFullYear(),
    notes: data.notes || '', givingPercent: data.givingPercent ?? 10, salaryCalc: data.salaryCalc ?? null,
    createdAt: ts, updatedAt: ts, sections, items: rollUp(items),
  };
}

/** Adds the lines from a preview into an existing budget's matching sections (step 2 of a combined budget). */
export async function addPreviewToBudget(b: FullBudget, preview: ParsedPreview): Promise<FullBudget> {
  const items = [...b.items];
  for (const ps of preview.sections) {
    const section = b.sections.find((s) => s.key === ps.key);
    if (!section) continue;
    const order = topLevel(items.filter((i) => i.sectionId === section.id)).length;
    items.push(...linesFromPreview(b.id, section.id, ps.items, order));
  }
  return saveBudget({ ...b, items: rollUp(items) });
}

export async function createBudget(data: BudgetBasics, preview?: ParsedPreview): Promise<FullBudget> {
  return saveBudget(buildBudget(data, preview));
}

export async function duplicateBudget(b: FullBudget): Promise<FullBudget> {
  const preview: ParsedPreview = {
    sections: b.sections.map((s) => ({ key: s.key, items: toPreviewLines(b.items, s.id) })),
  };
  return createBudget({ name: `${b.name} (copy)`, type: b.type, month: b.month, year: b.year, notes: b.notes, givingPercent: b.givingPercent, salaryCalc: b.salaryCalc }, preview);
}

/** Restores a BudgetBro JSON backup (free). */
export async function importBackup(data: unknown): Promise<FullBudget> {
  const d = data as { app?: string; budget?: Budget; sections?: Section[]; items?: Item[] };
  if (!d || d.app !== 'BudgetBro' || !d.budget || !Array.isArray(d.sections) || !Array.isArray(d.items)) throw new Error('This does not look like a BudgetBro backup file.');
  if (!['personal', 'business', 'combined'].includes(d.budget.type)) throw new Error('This backup has an unknown budget type.');
  const preview: ParsedPreview = {
    sections: d.sections.map((s) => ({ key: s.key, items: toPreviewLines(d.items!, s.id) })),
  };
  const b = d.budget;
  return createBudget({ name: b.name || 'Restored budget', type: b.type, month: b.month, year: b.year, notes: b.notes, givingPercent: b.givingPercent, salaryCalc: b.salaryCalc }, preview);
}

// ---------- goals ----------
export async function listGoals() {
  const { items, unreadable } = await listDecrypted<Goal>('goals');
  return { goals: items.sort((a, b) => a.createdAt.localeCompare(b.createdAt)), unreadable };
}
export async function saveGoal(g: Goal): Promise<Goal> {
  await put('goals', g.id, g);
  return g;
}
export async function deleteGoal(id: string) {
  await api(`/api/goals/${id}`, { method: 'DELETE' });
}
