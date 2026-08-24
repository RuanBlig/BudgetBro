export interface User {
  id: string;
  email: string;
  name: string;
  firstName?: string;
  lastName?: string;
  displayName?: string;
  city?: string;
  phone: string;
  isBusinessOwner: boolean;
  wantsFinancialPlanning: boolean;
  onboardingComplete: boolean;
  passwordHash?: string; // Kept secure on server
}

export type BudgetType = 'personal' | 'business' | 'combined';

export interface Budget {
  id: string;
  userId: string;
  name: string;
  month: string; // e.g., "July"
  year: number; // e.g., 2026
  budgetType: BudgetType;
  createdAt: string;
  notes?: string;
  description?: string;
  businessName?: string;
  personalName?: string;
  tithePercent?: number;
}

export interface Section {
  id: string;
  budgetId: string;
  title: string;
  sortOrder: number;
}

export interface Item {
  id: string;
  sectionId: string;
  budgetId: string;
  label: string;
  amount: number;
  tag: string; // e.g., "Planned", "Actual", "Variable", "Fixed"
  category: string;
  sortOrder: number;
  flagged?: boolean;
  active?: boolean;
}

export interface Goal {
  id: string;
  userId: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string;
  createdAt: string;
}

export interface AIAnalysis {
  summary: string;
  insights: string[];
  recommendations: string[];
}

export interface BudgetTemplate {
  personal: string[];
  business: string[];
}

export const BUDGET_TEMPLATES: BudgetTemplate = {
  personal: [
    "Take-Home Pay",
    "Giving",
    "Fixed Debit Orders",
    "Debt & Loan Repayments",
    "Living Expenses",
    "Personal Expenses",
    "Savings",
    "Financial Planning"
  ],
  business: [
    "Revenue",
    "Cost of Sales",
    "Operating Expenses",
    "Payroll & HR",
    "Tax & Compliance",
    "Capital & Assets",
    "Owner's Draw / Profit"
  ]
};

export const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

export type PolicyCategory = 
  | 'Life Insurance'
  | 'Medical Aid'
  | 'Vehicle & Household'
  | 'Gap Cover'
  | 'Retirement & Investments'
  | 'Income Protection'
  | 'Funeral Cover'
  | 'Business Insurance'
  | 'Other';

export interface PolicyAnalysis {
  summary: string;
  coverScore: number; // 1 to 10
  valueForMoney: 'Excellent' | 'Good' | 'Fair' | 'Needs Review';
  keyCoverages: string[];
  potentialGaps: string[];
  exclusionsOrRisks: string[];
  costOptimizationTips: string[];
  recommendedQuestionsForBroker: string[];
}

export interface PortfolioAnalysis {
  overallHealthScore: number; // 1 to 10
  monthlyTotalPremiums: number;
  totalCoverInForce: number;
  executiveSummary: string;
  strengths: string[];
  criticalGaps: string[];
  savingsOpportunities: string[];
  recommendedNextSteps: string[];
}

export interface Policy {
  id: string;
  userId: string;
  name: string;
  category: PolicyCategory;
  provider: string;
  policyNumber: string;
  premiumAmount: number; // ZAR monthly
  coverAmount: number; // ZAR total cover
  startDate: string;
  renewalDate?: string;
  beneficiaries?: string;
  notes?: string;
  fileName?: string;
  fileType?: string;
  fileData?: string; // base64 payload or representation
  aiAnalysis?: PolicyAnalysis;
  createdAt: string;
  updatedAt: string;
}

