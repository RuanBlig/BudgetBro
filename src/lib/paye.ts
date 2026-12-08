/**
 * SARS PAYE estimator, 2026/27 tax year (1 March 2026 – 28 February 2027).
 * Source: SARS Budget 2026 tax tables. Estimates only; excludes medical credits,
 * retirement deductions and fringe benefits.
 */
const BRACKETS: [number, number, number][] = [
  // [lower limit, base tax, rate]
  [0, 0, 0.18],
  [245100, 44118, 0.26],
  [383100, 79998, 0.31],
  [530200, 125599, 0.36],
  [695800, 185215, 0.39],
  [887000, 259783, 0.41],
  [1878600, 666339, 0.45],
];
const REBATE_PRIMARY = 17820;
const REBATE_SECONDARY = 9765; // 65+
const REBATE_TERTIARY = 3249; // 75+
const UIF_MONTHLY_CEILING = 17712; // UIF earnings ceiling
export const TAX_YEAR_LABEL = '2026/27';

export function annualTax(taxable: number, age = 30): number {
  if (taxable <= 0) return 0;
  let b = BRACKETS[0];
  for (const br of BRACKETS) if (taxable > br[0]) b = br;
  let tax = b[1] + (taxable - b[0]) * b[2];
  let rebate = REBATE_PRIMARY;
  if (age >= 65) rebate += REBATE_SECONDARY;
  if (age >= 75) rebate += REBATE_TERTIARY;
  return Math.max(0, tax - rebate);
}

export interface PayeResult {
  gross: number;
  paye: number;
  uifEmployee: number;
  uifEmployer: number;
  sdl: number;
  net: number;
  costToCompany: number;
}

/** Monthly estimate for one employee. `sdlApplies` when annual payroll exceeds R500,000. */
export function monthlyPaye(grossMonthly: number, age = 30, sdlApplies = true): PayeResult {
  const gross = Math.max(0, grossMonthly || 0);
  const paye = annualTax(gross * 12, age) / 12;
  const uifBase = Math.min(gross, UIF_MONTHLY_CEILING);
  const uifEmployee = uifBase * 0.01;
  const uifEmployer = uifBase * 0.01;
  const sdl = sdlApplies ? gross * 0.01 : 0;
  return {
    gross,
    paye,
    uifEmployee,
    uifEmployer,
    sdl,
    net: gross - paye - uifEmployee,
    costToCompany: gross + uifEmployer + sdl,
  };
}

// ---- Take-home salary calculator ----
const MED_CREDIT_FIRST_TWO = 376; // per month, main member and first dependant (2026/27)
const MED_CREDIT_ADDITIONAL = 254; // per month, each additional dependant (2026/27)
const RETIREMENT_CAP_RATE = 0.275; // deductible share of remuneration
const RETIREMENT_CAP_ANNUAL = 350000;

export interface SalaryInputs {
  gross: number; // monthly gross salary
  retirement: number; // pension / provident / RA contributions per month
  medical: number; // medical aid contribution per month (paid by you)
  medicalMembers: number; // people on your medical aid, including you
  other: number; // other deductions after tax (union fees, staff loans, etc.)
  age: number;
}

export const EMPTY_SALARY: SalaryInputs = { gross: 0, retirement: 0, medical: 0, medicalMembers: 1, other: 0, age: 35 };

export interface SalaryResult {
  gross: number;
  paye: number;
  medicalCredit: number;
  uif: number;
  retirement: number;
  medical: number;
  other: number;
  net: number;
}

export function medicalCredit(members: number): number {
  const m = Math.max(0, Math.floor(members || 0));
  return Math.min(m, 2) * MED_CREDIT_FIRST_TWO + Math.max(0, m - 2) * MED_CREDIT_ADDITIONAL;
}

/** Monthly take-home pay estimate after PAYE, UIF and the user's own deductions. */
export function takeHome(i: SalaryInputs): SalaryResult {
  const gross = Math.max(0, i.gross || 0);
  const retirement = Math.max(0, i.retirement || 0);
  const medical = Math.max(0, i.medical || 0);
  const other = Math.max(0, i.other || 0);
  const deductibleRetirement = Math.min(retirement, gross * RETIREMENT_CAP_RATE, RETIREMENT_CAP_ANNUAL / 12);
  const taxBeforeCredit = annualTax((gross - deductibleRetirement) * 12, i.age || 35) / 12;
  const credit = medical > 0 ? Math.min(medicalCredit(i.medicalMembers), taxBeforeCredit) : 0;
  const paye = Math.max(0, taxBeforeCredit - credit);
  const uif = Math.min(gross, UIF_MONTHLY_CEILING) * 0.01;
  const net = Math.round((gross - paye - uif - retirement - medical - other) * 100) / 100;
  return { gross, paye, medicalCredit: credit, uif, retirement, medical, other, net };
}
