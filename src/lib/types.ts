export type BudgetType = 'personal' | 'business' | 'combined';
export type SectionGroup = 'personal' | 'business';
export type SectionRole = 'income' | 'expense' | 'savings' | 'debt' | 'giving';

export interface PublicUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  displayName: string;
  city: string;
  mobile: string;
  isBusinessOwner: boolean;
  envestproOptIn: boolean;
  onboarded: boolean;
  createdAt: string;
}

export interface Budget {
  id: string;
  userId: string;
  name: string;
  type: BudgetType;
  month: number; // 1-12
  year: number;
  notes: string;
  givingPercent: number;
  /** Saved take-home pay calculator inputs; its result fills the personal salary line. */
  salaryCalc?: { gross: number; retirement: number; medical: number; medicalMembers: number; other: number; age: number } | null;
  createdAt: string;
  updatedAt: string;
}

export interface Section {
  id: string;
  budgetId: string;
  key: string;
  name: string;
  group: SectionGroup;
  role: SectionRole;
  order: number;
}

export interface Item {
  id: string;
  budgetId: string;
  sectionId: string;
  name: string;
  planned: number;
  actual: number;
  kind: 'fixed' | 'variable';
  active: boolean;
  flagged: boolean;
  order: number;
  /** Set on a sub-line: the id of the line it sits under (one level only). */
  parentId?: string | null;
}

export interface Goal {
  id: string;
  userId: string;
  name: string;
  type: 'savings' | 'debt';
  target: number;
  current: number;
  targetDate: string;
  createdAt: string;
}

export interface BudgetSummary {
  income: number;
  expenses: number;
  savings: number;
  debt: number;
  remaining: number;
}

export interface FullBudget extends Budget {
  sections: Section[];
  items: Item[];
}

/** Preview produced by AI parsing, before the user saves it as a budget. */
export interface PreviewItem { name: string; planned: number; actual: number; kind?: 'fixed' | 'variable'; flagged?: boolean; children?: PreviewItem[] }
export interface PreviewSection { key: string; items: PreviewItem[] }
export interface ParsedPreview {
  suggestedName?: string;
  suggestedType?: BudgetType;
  sections: PreviewSection[];
}

export interface Transaction {
  date: string; // YYYY-MM-DD
  description: string;
  amount: number; // positive number
  direction: 'debit' | 'credit';
  account: 'personal' | 'business';
}
