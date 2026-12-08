/**
 * All Gemini calls live here, server-side only. GEMINI_API_KEY never reaches the browser.
 */
import { GoogleGenAI } from '@google/genai';
import { templateFor } from '../lib/templates';
import type { BudgetType, ParsedPreview, PreviewSection, Transaction } from '../lib/types';

/**
 * Models to try, in order. Google restricts older models (e.g. gemini-2.5-*) on new projects,
 * so if one is unavailable for this key we fall through to the next and remember what worked.
 * Set GEMINI_MODEL to force a specific model.
 */
const MODELS = [...new Set([process.env.GEMINI_MODEL, 'gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash'].filter(Boolean) as string[])];
let workingModel: string | null = null;

/** Not configured: nothing was attempted. */
export class AiUnavailableError extends Error {}

/** A Gemini call failed. `message` is safe to show users; details go to the server log. */
export class AiError extends Error {
  constructor(message: string, public status = 502) { super(message); }
}

let client: GoogleGenAI | null = null;
function ai(): GoogleGenAI {
  if (!process.env.GEMINI_API_KEY) throw new AiUnavailableError('Document parsing is not set up yet (GEMINI_API_KEY missing on the server).');
  if (!client) {
    client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, ...(process.env.GEMINI_BASE_URL ? { httpOptions: { baseUrl: process.env.GEMINI_BASE_URL } } : {}) });
  }
  return client;
}

export const aiConfigured = () => Boolean(process.env.GEMINI_API_KEY);
export const aiModel = () => workingModel || MODELS[0];

type Part = { text: string } | { inlineData: { mimeType: string; data: string } };

const statusOf = (err: unknown): number => {
  const e = err as { status?: number; code?: number; message?: string };
  if (typeof e?.status === 'number') return e.status;
  if (typeof e?.code === 'number') return e.code;
  const m = /"code":\s*(\d{3})|\b(4\d\d|5\d\d)\b/.exec(e?.message || '');
  return m ? Number(m[1] || m[2]) : 0;
};

async function generate(model: string, parts: Part[]) {
  return ai().models.generateContent({
    model,
    contents: [{ role: 'user', parts }],
    // Gemini 3 models are tuned for the default temperature; older ones do better low for extraction.
    config: { responseMimeType: 'application/json', ...(model.startsWith('gemini-2') ? { temperature: 0.1 } : {}) },
  });
}

async function askJson<T>(parts: Part[]): Promise<T> {
  const order = workingModel ? [workingModel, ...MODELS.filter((m) => m !== workingModel)] : MODELS;
  let lastErr: unknown;
  for (const model of order) {
    try {
      const res = await generate(model, parts);
      if (workingModel !== model) console.log(`[gemini] using model ${model}`);
      workingModel = model;
      const raw = (res.text || '').trim().replace(/^```(?:json)?/i, '').replace(/```$/, '');
      try {
        return JSON.parse(raw) as T;
      } catch {
        throw new AiError("The AI couldn't read this document properly. Please try again, or try a clearer PDF.");
      }
    } catch (err) {
      if (err instanceof AiError || err instanceof AiUnavailableError) throw err;
      lastErr = err;
      const status = statusOf(err);
      console.error(`[gemini] ${model} failed (${status || 'no status'}):`, (err as Error).message?.slice(0, 500));
      if (status === 404 || /not found|no longer available|not supported/i.test((err as Error).message || '')) continue; // try the next model
      break;
    }
  }
  const status = statusOf(lastErr);
  if (status === 400 && /api key/i.test((lastErr as Error)?.message || '')) throw new AiError('Document parsing is misconfigured (invalid Gemini API key). Please contact support.', 503);
  if (status === 401 || status === 403) throw new AiError('Document parsing is misconfigured (the Gemini API key was rejected). Please contact support.', 503);
  if (status === 429) throw new AiError('Our document reader is busy right now. Please try again in a minute.', 503);
  if (status === 404) throw new AiError('Document parsing is temporarily unavailable (AI model not available). Please contact support.', 503);
  throw new AiError('The AI service had a problem reading your document. Please try again in a minute.', 502);
}

function sectionGuide(type: BudgetType, only?: 'personal' | 'business') {
  return templateFor(type)
    .filter((s) => !only || s.group === only)
    .map((s) => `- ${s.key}: ${s.name} (${s.group}, ${s.role}). Typical lines: ${s.items.map((i) => i.name).join(', ')}`)
    .join('\n');
}

const num = (v: unknown) => {
  const n = typeof v === 'string' ? Number(v.replace(/[^\d.-]/g, '')) : Number(v);
  return Number.isFinite(n) ? Math.abs(Math.round(n * 100) / 100) : 0;
};

// ---------- 1. Bank statement PDF -> transactions ----------
export async function extractTransactions(pdf: Buffer, account: 'personal' | 'business'): Promise<Transaction[]> {
  const prompt = `You are reading a South African bank statement (Capitec, FNB, Standard Bank, Nedbank, Absa or similar).
Extract EVERY transaction line. Ignore opening/closing balance lines and running balance columns.
Return JSON: {"transactions":[{"date":"YYYY-MM-DD","description":"string","amount":number,"direction":"debit"|"credit"}]}
- amount is always a positive number in Rand.
- direction "credit" = money in, "debit" = money out (including bank fees).
- If the year is not printed next to the date, infer it from the statement period.`;
  const out = await askJson<{ transactions: Partial<Transaction>[] }>([
    { inlineData: { mimeType: 'application/pdf', data: pdf.toString('base64') } },
    { text: prompt },
  ]);
  return (out.transactions || [])
    .filter((t) => t && t.date && t.description)
    .map((t) => ({
      date: String(t.date).slice(0, 10),
      description: String(t.description).slice(0, 200),
      amount: num(t.amount),
      direction: t.direction === 'credit' ? 'credit' : 'debit',
      account,
    }));
}

// ---------- 2. Transactions -> budget preview ----------
export async function categoriseTransactions(transactions: Transaction[], type: BudgetType, only?: 'personal' | 'business'): Promise<ParsedPreview> {
  // "only" = one step of a combined budget: sort this statement into that side's sections and nothing else.
  const valid = new Set(templateFor(type).filter((s) => !only || s.group === only).map((s) => s.key));
  const assignments: { i: number; section: string; item: string }[] = [];

  for (let start = 0; start < transactions.length; start += 250) {
    const chunk = transactions.slice(start, start + 250);
    const list = chunk.map((t, i) => `${start + i}|${t.account}|${t.direction}|${t.amount}|${t.description}`).join('\n');
    const prompt = `Categorise these South African bank transactions into a ${type} budget.
Sections (use the key):
${sectionGuide(type, only)}${only ? `\nThese are all from the user's ${only} bank account. Use only the sections above.` : ''}

Rules:
- Personal-account transactions go to personal sections (p_*), business-account ones to business sections (b_*) when both exist.
- Credits (money in) usually go to the income section (p_income or b_revenue). Refunds can be ignored.
- Use "ignore" for transfers between the user's own accounts, reversals and balance lines.
- "item" is a short, friendly budget line name (e.g. "Groceries", "Vehicle finance", "Netflix", "SARS VAT"). Group similar merchants under one item (e.g. Checkers, Pick n Pay, Woolworths Food -> "Groceries").

Transactions (index|account|direction|amount|description):
${list}

Return JSON: {"assignments":[{"i":number,"section":"key or ignore","item":"string"}]}`;
    const out = await askJson<{ assignments: { i: number; section: string; item: string }[] }>([{ text: prompt }]);
    assignments.push(...(out.assignments || []));
  }

  const totals = new Map<string, Map<string, number>>();
  for (const a of assignments) {
    const t = transactions[a.i];
    if (!t || !valid.has(a.section)) continue;
    const item = (a.item || 'Other').trim().slice(0, 60);
    const sec = totals.get(a.section) ?? new Map<string, number>();
    sec.set(item, (sec.get(item) || 0) + t.amount);
    totals.set(a.section, sec);
  }
  const sections: PreviewSection[] = [...totals.entries()].map(([key, items]) => ({
    key,
    items: [...items.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([name, amt]) => ({ name, planned: Math.round(amt * 100) / 100, actual: Math.round(amt * 100) / 100 })),
  }));
  return { sections };
}

// ---------- 3. Old budget (PDF / CSV / TXT) -> budget preview ----------
export async function parseOldBudget(file: Buffer, mimeType: string, filename: string): Promise<ParsedPreview> {
  const isPdf = mimeType === 'application/pdf' || filename.toLowerCase().endsWith('.pdf');
  const guide = `${sectionGuide('combined')}`;
  const prompt = `This is a household or business budget the user made before (file: ${filename}).
Map every budget line into BudgetBro sections. Available sections (use the key):
${guide}

Decide whether it is a "personal", "business" or "combined" budget. Only use business sections (b_*) if the document has business lines.
Return JSON: {"suggestedName":"string","suggestedType":"personal"|"business"|"combined","sections":[{"key":"section key","items":[{"name":"string","planned":number,"actual":number,"kind":"fixed"|"variable"}]}]}
Amounts are monthly Rand values (positive numbers). If only one amount column exists, put it in "planned" and use 0 for "actual".`;
  const parts: Part[] = isPdf
    ? [{ inlineData: { mimeType: 'application/pdf', data: file.toString('base64') } }, { text: prompt }]
    : [{ text: `${prompt}\n\n--- FILE CONTENT ---\n${file.toString('utf8').slice(0, 120_000)}` }];
  const out = await askJson<ParsedPreview>(parts);
  const type: BudgetType = ['personal', 'business', 'combined'].includes(out.suggestedType as string) ? (out.suggestedType as BudgetType) : 'personal';
  const valid = new Set(templateFor(type).map((s) => s.key));
  return {
    suggestedName: (out.suggestedName || 'Imported budget').slice(0, 80),
    suggestedType: type,
    sections: (out.sections || [])
      .filter((s) => valid.has(s.key))
      .map((s) => ({
        key: s.key,
        items: (s.items || []).filter((i) => i && i.name).map((i) => ({ name: String(i.name).slice(0, 60), planned: num(i.planned), actual: num(i.actual), kind: i.kind === 'variable' ? 'variable' : 'fixed' })),
      })),
  };
}
