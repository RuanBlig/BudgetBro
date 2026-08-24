import { GoogleGenAI, Type } from "@google/genai";
import { Item, BudgetType, AIAnalysis, Policy, PolicyAnalysis, PortfolioAnalysis, User } from "../types.js";

// Initialize Gemini client with aistudio-build header
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

// Primary model and resilient fallback candidates for temporary capacity spikes (e.g. 503 Unavailable)
const PRIMARY_MODEL = "gemini-3.7-flash";
const FALLBACK_MODELS = ["gemini-3.7-flash", "gemini-flash-latest", "gemini-3.1-pro-preview"];

/**
 * Helper to execute Gemini requests with automatic retry on 503/429 and graceful model fallback
 */
async function generateContentWithRetry(params: {
  contents: any;
  config?: any;
  models?: string[];
}): Promise<any> {
  const modelsToTry = params.models || FALLBACK_MODELS;
  let lastError: any = null;

  for (const model of modelsToTry) {
    let attempts = 0;
    const maxAttempts = 2;

    while (attempts < maxAttempts) {
      try {
        attempts++;
        const response = await ai.models.generateContent({
          model,
          contents: params.contents,
          config: params.config,
        });

        if (response && response.text) {
          return response;
        }
      } catch (err: any) {
        lastError = err;
        const errMsg = (err?.message || '').toLowerCase();
        const errStatus = err?.status || err?.code || '';
        const isTemporary = 
          errMsg.includes('503') || 
          errMsg.includes('unavailable') || 
          errMsg.includes('high demand') ||
          errMsg.includes('resource_exhausted') ||
          errMsg.includes('429') ||
          errMsg.includes('rate limit') ||
          errStatus === 503 ||
          errStatus === 429 ||
          errStatus === 'UNAVAILABLE';

        console.warn(`[Gemini API] Error with model ${model} (attempt ${attempts}/${maxAttempts}): ${err?.message || err}`);

        if (isTemporary && attempts < maxAttempts) {
          // Wait briefly with jitter before retry
          const delay = 1000 * attempts + Math.random() * 500;
          await new Promise(res => setTimeout(res, delay));
          continue;
        }

        // If not recoverable or max attempts reached for this model, break and try the fallback model
        break;
      }
    }
  }

  throw lastError || new Error("Gemini AI service is temporarily busy. Please try again in a few moments.");
}

export interface ExtractedTransaction {
  date: string;
  description: string;
  amount: number;
}

export interface ExtractResult {
  transactions: ExtractedTransaction[];
  period: {
    startDate: string;
    endDate: string;
  };
}

export async function extractFromPdf(pdfBuffer: Buffer): Promise<ExtractResult> {
  const base64Pdf = pdfBuffer.toString("base64");
  
  const prompt = `You are an expert bank statement analyzer for the South African market. 
  Extract all transactions and the date range from the attached bank statement PDF.
  
  For each transaction, extract:
  1. date: formatted as YYYY-MM-DD. If the year is not written on each transaction line, infer the year from the statement period or header.
  2. description: a clean, readable name of the merchant, person, or category (e.g. "Woolworths", "Salary", "Rent", "SAPS", "Capitec Transfer").
  3. amount: a number in ZAR. Income/deposits must be POSITIVE numbers. Expenses/payments/withdrawals/debits must be NEGATIVE numbers.
  
  Also extract the overall period (startDate and endDate as YYYY-MM-DD).
  
  Return the output as a JSON object matching this schema:
  {
    "transactions": [
      { "date": "YYYY-MM-DD", "description": "Woolworths", "amount": -342.50 }
    ],
    "period": { "startDate": "YYYY-MM-DD", "endDate": "YYYY-MM-DD" }
  }`;

  const response = await generateContentWithRetry({
    contents: [
      {
        inlineData: {
          mimeType: "application/pdf",
          data: base64Pdf
        }
      },
      { text: prompt }
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          transactions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                date: { type: Type.STRING },
                description: { type: Type.STRING },
                amount: { type: Type.NUMBER }
              },
              required: ["date", "description", "amount"]
            }
          },
          period: {
            type: Type.OBJECT,
            properties: {
              startDate: { type: Type.STRING },
              endDate: { type: Type.STRING }
            },
            required: ["startDate", "endDate"]
          }
        },
        required: ["transactions", "period"]
      }
    }
  });

  if (!response.text) {
    throw new Error("Failed to extract data from bank statement PDF.");
  }

  return JSON.parse(response.text.trim());
}

export async function categoriseTransactions(
  transactions: ExtractedTransaction[],
  budgetType: BudgetType,
  period: string
): Promise<any> {
  const sectionsText = budgetType === 'personal'
    ? "Take-Home Pay, Giving, Fixed Debit Orders, Debt & Loan Repayments, Living Expenses, Personal Expenses, Savings, Financial Planning"
    : budgetType === 'business'
    ? "Revenue, Cost of Sales, Operating Expenses, Payroll & HR, Tax & Compliance, Capital & Assets, Owner's Draw / Profit"
    : "Business sections (Revenue, Cost of Sales, Operating Expenses, Payroll & HR, Tax & Compliance, Capital & Assets, Owner's Draw / Profit) AND Personal sections (Take-Home Pay, Giving, Fixed Debit Orders, Debt & Loan Repayments, Living Expenses, Personal Expenses, Savings, Financial Planning)";

  const prompt = `You are a professional South African accountant and financial planner. 
  Take the following bank transactions and categorise them into appropriate budget sections for a "${budgetType}" budget during the period "${period}".
  
  The valid section titles you MUST categorise transactions into are:
  ${sectionsText}
  
  For combined budgets, you must separate business and personal transactions into their respective sections listed above.
  
  Format the output as a JSON object containing an array of categorizedItems. 
  Do NOT add any responseSchema or extra wrap, return ONLY the JSON matching the requested structure.
  
  Each item must have:
  1. sectionTitle: MUST be exactly one of the valid section titles listed above.
  2. label: Clean merchant or item description (e.g. "Woolworths Spend" or "Salary Deposit").
  3. amount: The absolute positive value of the transaction amount (the editor handles debit/credit visually, so output positive amounts).
  4. tag: Choose one from ["Planned", "Actual", "Variable", "Fixed"].
  5. category: A short sub-category name (e.g. "Groceries", "Entertainment", "Utility", "Salary").
  
  Transactions:
  ${JSON.stringify(transactions, null, 2)}
  
  Expected JSON structure:
  {
    "categorizedItems": [
      {
        "sectionTitle": "Living Expenses",
        "label": "Woolworths Food",
        "amount": 342.50,
        "tag": "Actual",
        "category": "Groceries"
      }
    ]
  }`;

  const response = await generateContentWithRetry({
    contents: prompt,
    config: {
      responseMimeType: "application/json"
    }
  });

  if (!response.text) {
    throw new Error("Failed to categorise transactions.");
  }

  return JSON.parse(response.text.trim());
}

export async function analyseBudget(
  budgetName: string,
  budgetType: BudgetType,
  sections: { title: string; items: Item[] }[]
): Promise<AIAnalysis> {
  const budgetSummaryText = sections.map(sec => {
    const itemsText = sec.items.map(i => `- ${i.label}: R${i.amount.toFixed(2)} [${i.tag}] (${i.category})`).join("\n");
    return `Section: ${sec.title}\n${itemsText || "(No items)"}`;
  }).join("\n\n");

  const prompt = `You are "BudgetBro", an elite, street-smart financial advisor specializing in South African personal and business finance.
  Analyze the following "${budgetType}" budget named "${budgetName}".
  
  Provide a highly professional and practical review:
  1. summary: A clear, concise, and engaging overview of their financial health, income vs expenses, savings rate, or business profitability. Mention ZAR (R) values.
  2. insights: An array of 3-5 deep, South Africa-specific insights (e.g., assessing debt-to-income, living costs relative to typical averages, tax considerations, cash flow bottlenecks).
  3. recommendations: An array of 3-5 highly actionable, tactical recommendations to optimize their budget, save money, increase profit, or tackle high-interest debt.
  
  Budget Data:
  ${budgetSummaryText}
  
  Return the output as a JSON object matching this schema:
  {
    "summary": "Your budget summary goes here...",
    "insights": [
      "Insight 1...",
      "Insight 2..."
    ],
    "recommendations": [
      "Recommendation 1...",
      "Recommendation 2..."
    ]
  }`;

  const response = await generateContentWithRetry({
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          insights: {
            type: Type.ARRAY,
            items: { type: Type.STRING }
          },
          recommendations: {
            type: Type.ARRAY,
            items: { type: Type.STRING }
          }
        },
        required: ["summary", "insights", "recommendations"]
      }
    }
  });

  if (!response.text) {
    throw new Error("Failed to generate budget analysis.");
  }

  return JSON.parse(response.text.trim());
}

export async function parseOldBudget(
  fileBuffer: Buffer,
  fileMimeType: string,
  budgetType: BudgetType
): Promise<any> {
  const base64File = fileBuffer.toString("base64");
  
  const sectionsText = budgetType === 'personal'
    ? "Take-Home Pay, Giving, Fixed Debit Orders, Debt & Loan Repayments, Living Expenses, Personal Expenses, Savings, Financial Planning"
    : budgetType === 'business'
    ? "Revenue, Cost of Sales, Operating Expenses, Payroll & HR, Tax & Compliance, Capital & Assets, Owner's Draw / Profit"
    : "Business sections (Revenue, Cost of Sales, Operating Expenses, Payroll & HR, Tax & Compliance, Capital & Assets, Owner's Draw / Profit) AND Personal sections (Take-Home Pay, Giving, Fixed Debit Orders, Debt & Loan Repayments, Living Expenses, Personal Expenses, Savings, Financial Planning)";

  const prompt = `You are an expert financial advisor and accountant. 
  Extract all budget sections, items, and planned amounts from the attached old budget document.
  
  The budgetType is "${budgetType}". You MUST categorise items into these standard categories if possible:
  ${sectionsText}

  Format the output as a JSON object containing an array of "categorizedItems".
  Each item must have:
  1. sectionTitle: MUST be exactly one of the standard section titles listed above. Map the original document's section to the closest matching one here.
  2. label: Clean description of the item or line-item (e.g. "Rent", "Groceries", "Sipho Salary").
  3. amount: The absolute positive value of the budget amount (e.g. 1500.00). Do not include currency symbols.
  4. tag: "Planned"
  5. category: A short sub-category name (e.g. "Rent", "Groceries", "Salary", "Fuel").
  
  Return ONLY the JSON matching this structure:
  {
    "categorizedItems": [
      {
        "sectionTitle": "Living Expenses",
        "label": "Groceries",
        "amount": 1500.00,
        "tag": "Planned",
        "category": "Food"
      }
    ]
  }`;

  const response = await generateContentWithRetry({
    contents: [
      {
        inlineData: {
          mimeType: fileMimeType,
          data: base64File
        }
      },
      { text: prompt }
    ],
    config: {
      responseMimeType: "application/json"
    }
  });

  if (!response.text) {
    throw new Error("Failed to parse old budget document.");
  }

  return JSON.parse(response.text.trim());
}

export interface ExtractedPolicyData {
  name: string;
  category: string;
  provider: string;
  policyNumber: string;
  premiumAmount: number;
  coverAmount: number;
  startDate: string;
  renewalDate?: string;
  beneficiaries?: string;
  notes?: string;
  keyCoverages?: string[];
  potentialGaps?: string[];
}

export async function extractPolicyFromDocument(
  fileBuffer: Buffer,
  fileMimeType: string,
  fileName?: string
): Promise<ExtractedPolicyData> {
  const base64File = fileBuffer.toString("base64");

  const prompt = `You are a certified South African financial advisor and insurance specialist.
Analyze the attached policy schedule or document (${fileName || "uploaded document"}).
Extract the key policy information accurately into JSON format.

Categories to choose from:
- "Life Insurance"
- "Medical Aid"
- "Vehicle & Household"
- "Gap Cover"
- "Retirement & Investments"
- "Income Protection"
- "Funeral Cover"
- "Business Insurance"
- "Other"

Common South African providers include: Discovery, Sanlam, Old Mutual, OUTsurance, Momentum, Santam, Bonitas, Liberty, Hollard, 1Life, King Price, Auto & General, MiWay, Dialdirect, Medihelp, Fedhealth, etc.

Extract:
1. name: descriptive name of the policy/plan (e.g. "Discovery Classic Comprehensive", "Sanlam Matrix Life Cover", "OUTsurance Comprehensive Car & Home", "Momentum Gap Cover").
2. category: one of the exact category strings listed above.
3. provider: insurance company / underwriter name.
4. policyNumber: policy or account number. If not visible, return "PENDING-VERIFICATION".
5. premiumAmount: monthly premium in South African Rand (ZAR) as a positive number. (If annual premium is stated, divide by 12 or convert to monthly).
6. coverAmount: sum insured / death benefit / maximum cover in ZAR as a number. If not applicable (e.g. standard medical aid plan without fixed death cover), provide 0 or the major limit.
7. startDate: YYYY-MM-DD format (infer or default to today's date if omitted).
8. renewalDate: YYYY-MM-DD format (if stated).
9. beneficiaries: names or description of nominated beneficiaries or dependants if listed.
10. notes: short summary of key terms, excess/deductibles, excess waivers, or plan options.
11. keyCoverages: array of 3-5 key benefits included (e.g., "Full hospital network cover", "R2,000,000 Life & Severe Illness", "Car hire included").
12. potentialGaps: array of 1-3 noticeable caveats or exclusions (e.g., "High basic excess of R5,000", "Co-payment on MRI scans").

Return ONLY valid JSON matching this schema:
{
  "name": "string",
  "category": "string",
  "provider": "string",
  "policyNumber": "string",
  "premiumAmount": 0.00,
  "coverAmount": 0.00,
  "startDate": "YYYY-MM-DD",
  "renewalDate": "YYYY-MM-DD",
  "beneficiaries": "string",
  "notes": "string",
  "keyCoverages": ["string"],
  "potentialGaps": ["string"]
}`;

  const response = await generateContentWithRetry({
    contents: [
      {
        inlineData: {
          mimeType: fileMimeType,
          data: base64File
        }
      },
      { text: prompt }
    ],
    config: {
      responseMimeType: "application/json"
    }
  });

  if (!response.text) {
    throw new Error("Failed to extract details from the policy document.");
  }

  return JSON.parse(response.text.trim());
}

export async function analyseSinglePolicy(policy: Policy): Promise<PolicyAnalysis> {
  const prompt = `You are a top-tier South African Certified Financial Planner (CFP®) working with Envestpro & BudgetBro.
Provide a comprehensive, objective, and actionable policy assessment for this user's policy:

Policy Details:
- Name: ${policy.name}
- Category: ${policy.category}
- Provider: ${policy.provider}
- Policy Number: ${policy.policyNumber}
- Monthly Premium: R${policy.premiumAmount.toLocaleString('en-ZA', { minimumFractionDigits: 2 })}
- Sum Insured / Cover Amount: R${policy.coverAmount.toLocaleString('en-ZA', { minimumFractionDigits: 2 })}
- Start Date: ${policy.startDate}
- Renewal Date: ${policy.renewalDate || 'N/A'}
- Beneficiaries / Dependants: ${policy.beneficiaries || 'None listed'}
- Notes / Context: ${policy.notes || 'None'}

Evaluate this policy specifically against South African market benchmarks, inflation, tax implications (e.g. Section 10D / 11F, capital gains, estate duty), and common pitfalls.

Provide your output as a JSON object with:
1. summary: A sharp, insightful 2-3 sentence overview of this policy's adequacy and role in a financial safety net.
2. coverScore: A rating from 1 to 10 on the overall protection quality vs cost.
3. valueForMoney: One of "Excellent", "Good", "Fair", or "Needs Review".
4. keyCoverages: List 3 to 5 strong points and essential protections this policy offers.
5. potentialGaps: List 2 to 4 potential coverage gaps, underinsurance risks, or inflation erosion points.
6. exclusionsOrRisks: List 2 to 3 common South African exclusions, waiting periods, or claim rejection triggers (e.g., failure to update tracker certificate, non-disclosure, territorial limits).
7. costOptimizationTips: List 2 to 3 practical ways the user could optimize the premium or get rewards (e.g., Vitality/Multiply integration, excess adjustments, annual price reviews).
8. recommendedQuestionsForBroker: List 2 to 3 crisp questions the user should ask their insurance broker or provider to confirm adequate coverage.

Format as JSON:
{
  "summary": "string",
  "coverScore": 8.5,
  "valueForMoney": "Good",
  "keyCoverages": ["string"],
  "potentialGaps": ["string"],
  "exclusionsOrRisks": ["string"],
  "costOptimizationTips": ["string"],
  "recommendedQuestionsForBroker": ["string"]
}`;

  const response = await generateContentWithRetry({
    contents: [{ text: prompt }],
    config: {
      responseMimeType: "application/json"
    }
  });

  if (!response.text) {
    throw new Error("Failed to analyze policy.");
  }

  return JSON.parse(response.text.trim());
}

export async function analysePolicyPortfolio(policies: Policy[], user: User): Promise<PortfolioAnalysis> {
  const totalPremiums = policies.reduce((sum, p) => sum + (p.premiumAmount || 0), 0);
  const totalCover = policies.reduce((sum, p) => sum + (p.coverAmount || 0), 0);

  const policySummary = policies.map((p, i) => 
    `${i+1}. [${p.category}] ${p.name} (${p.provider}) - Premium: R${p.premiumAmount}/mo, Cover: R${p.coverAmount}, Policy #: ${p.policyNumber}`
  ).join("\n");

  const prompt = `You are a senior Wealth Manager and Financial Risk Consultant for Envestpro & BudgetBro in South Africa.
Analyze this user's overall insurance & policy portfolio:

Client Context:
- Name: ${user.name}
- Account Type: ${user.isBusinessOwner ? 'Business Owner & Individual' : 'Individual'}
- Total Monthly Insurance/Policy Spend: R${totalPremiums.toLocaleString('en-ZA', { minimumFractionDigits: 2 })}
- Total Cover in Force: R${totalCover.toLocaleString('en-ZA', { minimumFractionDigits: 2 })}

Current Policies in Portfolio (${policies.length} total):
${policySummary || 'No policies uploaded yet.'}

Provide a rigorous holistic portfolio audit:
1. Evaluate whether the mix covers key life pillars (Life cover, Disability/Income Protection, Severe Illness / Dread Disease, Medical Aid + Gap Cover, Short-Term Asset Insurance, Retirement/Investment).
2. Check for over-insurance or duplicate cover (e.g. funeral cover overlapping with life policy, redundant roadside assistance).
3. Check for severe unhedged vulnerabilities (e.g., no Gap Cover when hospitalized, lacking income replacement if unable to work, inadequate life cover for family debts).
4. Provide immediate actionable next steps and potential savings opportunities.

Return JSON in this structure:
{
  "overallHealthScore": 8,
  "monthlyTotalPremiums": ${totalPremiums},
  "totalCoverInForce": ${totalCover},
  "executiveSummary": "string (2-3 sentences summarizing the overall strength and blindspots)",
  "strengths": ["string", "string"],
  "criticalGaps": ["string", "string"],
  "savingsOpportunities": ["string", "string"],
  "recommendedNextSteps": ["string", "string"]
}`;

  const response = await generateContentWithRetry({
    contents: [{ text: prompt }],
    config: {
      responseMimeType: "application/json"
    }
  });

  if (!response.text) {
    throw new Error("Failed to analyze policy portfolio.");
  }

  const result = JSON.parse(response.text.trim());
  result.monthlyTotalPremiums = totalPremiums;
  result.totalCoverInForce = totalCover;
  return result;
}
