import type { BudgetType, SectionGroup, SectionRole } from './types';

export interface TemplateSection {
  key: string;
  name: string;
  group: SectionGroup;
  role: SectionRole;
  items: { name: string; kind: 'fixed' | 'variable' }[];
}

const f = (name: string) => ({ name, kind: 'fixed' as const });
const v = (name: string) => ({ name, kind: 'variable' as const });

export const PERSONAL_TEMPLATE: TemplateSection[] = [
  { key: 'p_income', name: 'Take-Home Pay', group: 'personal', role: 'income', items: [f('Salary (net)'), v('Side hustle'), v('Other income')] },
  { key: 'p_giving', name: 'Giving', group: 'personal', role: 'giving', items: [f('Tithe / Offering'), v('Charity & donations')] },
  { key: 'p_debit', name: 'Fixed Debit Orders', group: 'personal', role: 'expense', items: [f('Rent / Bond'), f('Medical aid'), f('Life & funeral cover'), f('Car & home insurance'), f('Cellphone contract'), f('Fibre / Internet')] },
  { key: 'p_debt', name: 'Debt & Loan Repayments', group: 'personal', role: 'debt', items: [f('Vehicle finance'), f('Credit card'), f('Personal loan'), f('Store accounts')] },
  { key: 'p_living', name: 'Living Expenses', group: 'personal', role: 'expense', items: [v('Groceries'), v('Electricity & water'), v('Fuel & transport'), f('School fees')] },
  { key: 'p_personal', name: 'Personal Expenses', group: 'personal', role: 'expense', items: [v('Eating out'), v('Streaming & entertainment'), v('Clothing'), v('Personal care')] },
  { key: 'p_savings', name: 'Savings', group: 'personal', role: 'savings', items: [f('Emergency fund'), f('Tax-free savings account')] },
  { key: 'p_planning', name: 'Financial Planning', group: 'personal', role: 'savings', items: [f('Retirement annuity'), f('Investments / unit trusts')] },
];

export const BUSINESS_TEMPLATE: TemplateSection[] = [
  { key: 'b_revenue', name: 'Revenue', group: 'business', role: 'income', items: [v('Product sales'), v('Services'), v('Other revenue')] },
  { key: 'b_cos', name: 'Cost of Sales', group: 'business', role: 'expense', items: [v('Stock purchases'), v('Direct materials'), v('Courier & delivery')] },
  { key: 'b_opex', name: 'Operating Expenses', group: 'business', role: 'expense', items: [f('Office / shop rent'), v('Utilities'), f('Software & subscriptions'), v('Marketing & advertising'), v('Bank charges')] },
  { key: 'b_payroll', name: 'Payroll & HR', group: 'business', role: 'expense', items: [f('Salaries & wages'), f('UIF (employer 1%)'), f('SDL (1%)')] },
  { key: 'b_tax', name: 'Tax & Compliance', group: 'business', role: 'expense', items: [v('VAT payable'), f('Provisional tax'), f('Accounting & CIPC fees')] },
  { key: 'b_capital', name: 'Capital & Assets', group: 'business', role: 'expense', items: [v('Equipment'), f('Business vehicle')] },
  { key: 'b_owner', name: "Owner's Draw / Profit", group: 'business', role: 'expense', items: [f("Owner's draw"), v('Retained profit')] },
];

export function templateFor(type: BudgetType): TemplateSection[] {
  if (type === 'personal') return PERSONAL_TEMPLATE;
  if (type === 'business') return BUSINESS_TEMPLATE;
  return [...BUSINESS_TEMPLATE, ...PERSONAL_TEMPLATE];
}

export const ALL_SECTIONS = [...PERSONAL_TEMPLATE, ...BUSINESS_TEMPLATE];

export const BUDGET_TYPE_LABEL: Record<BudgetType, string> = {
  personal: 'Personal',
  business: 'Business',
  combined: 'Combined (Business + Personal)',
};

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
