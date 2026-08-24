import express from "express";
import path from "path";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { createServer as createViteServer } from "vite";
import { db } from "./src/server/db.js";
import { extractFromPdf, categoriseTransactions, analyseBudget, parseOldBudget, extractPolicyFromDocument, analyseSinglePolicy, analysePolicyPortfolio } from "./src/server/gemini.js";
import { User, Budget, Section, Item, Goal, Policy, BudgetType } from "./src/types.js";

const app = express();
const PORT = 3000;
const JWT_SECRET = process.env.JWT_SECRET || "budget_bro_super_secret";

// Logger helper
function logReq(req: express.Request, msg: string) {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url} - ${msg}`);
}

// Support raw PDF bodies
app.use("/api/upload/extract", express.raw({ type: "application/pdf", limit: "10mb" }));

// Standard body parsers
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// JWT Authentication Middleware
function authenticateToken(req: any, res: any, next: any) {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];
  
  if (!token) {
    return res.status(401).json({ error: "Access token required" });
  }
  
  jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
    if (err) {
      return res.status(403).json({ error: "Invalid or expired token" });
    }
    req.user = user;
    next();
  });
}

function hashPassword(password: string): string {
  return crypto.createHash("sha256").update(password).digest("hex");
}

// ------------------------------------------------------------------
// API ROUTES
// ------------------------------------------------------------------

// Health Check
app.get("/api/health", (req, res) => {
  res.json({ status: "healthy", time: new Date().toISOString() });
});

// Auth Routes
app.post("/api/auth/signup", (req, res) => {
  const { email, password, name } = req.body;
  if (!email || !password || !name) {
    return res.status(400).json({ error: "All fields are required" });
  }
  
  const existingUser = db.getUserByEmail(email);
  if (existingUser) {
    return res.status(400).json({ error: "Email already registered" });
  }
  
  const passwordHash = hashPassword(password);
  const newUser: User = {
    id: `usr_${Math.random().toString(36).substr(2, 9)}`,
    email,
    name,
    phone: "",
    isBusinessOwner: false,
    wantsFinancialPlanning: false,
    onboardingComplete: false,
    passwordHash
  };
  
  db.createUser(newUser);
  seedDemoPersonalBudget(newUser.id);
  logReq(req, `User signed up: ${email}`);
  
  const token = jwt.sign({ id: newUser.id, email: newUser.email }, JWT_SECRET, { expiresIn: "30d" });
  const { passwordHash: _, ...userWithoutPassword } = newUser as any;
  res.json({ token, user: userWithoutPassword });
});

app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required" });
  }
  
  const user = db.getUserByEmail(email);
  if (!user) {
    return res.status(401).json({ error: "No account found with this email. Please sign up." });
  }
  
  // Upgrade old auto-registered users who don't have passwordHash set
  if (!user.passwordHash) {
    const passwordHash = hashPassword(password);
    db.updateUser(user.id, { passwordHash });
    user.passwordHash = passwordHash;
  } else {
    const passwordHash = hashPassword(password);
    if (user.passwordHash !== passwordHash) {
      return res.status(401).json({ error: "Incorrect password. Please try again." });
    }
  }
  
  const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: "30d" });
  const { passwordHash: _, ...userWithoutPassword } = user as any;
  res.json({ token, user: userWithoutPassword });
});

app.post("/api/auth/reset-password", (req, res) => {
  const { email, name, newPassword } = req.body;
  if (!email || !name || !newPassword) {
    return res.status(400).json({ error: "Email, Associated Name, and New Password are required" });
  }

  const user = db.getUserByEmail(email);
  if (!user) {
    return res.status(404).json({ error: "No user found with this email address" });
  }

  if (user.name.toLowerCase().trim() !== name.toLowerCase().trim()) {
    return res.status(400).json({ error: "The name provided does not match our records for this email" });
  }

  const passwordHash = hashPassword(newPassword);
  db.updateUser(user.id, { passwordHash });

  logReq(req, `User reset password: ${email}`);
  res.json({ success: true, message: "Password reset successfully!" });
});

app.get("/api/auth/me", authenticateToken, (req: any, res) => {
  const user = db.getUserById(req.user.id);
  if (!user) {
    return res.status(404).json({ error: "User not found" });
  }
  const { passwordHash: _, ...userWithoutPassword } = user as any;
  res.json(userWithoutPassword);
});

app.put("/api/auth/onboarding", authenticateToken, (req: any, res) => {
  const { phone, isBusinessOwner, wantsFinancialPlanning } = req.body;
  
  const updated = db.updateUser(req.user.id, {
    phone: phone || "",
    isBusinessOwner: !!isBusinessOwner,
    wantsFinancialPlanning: !!wantsFinancialPlanning,
    onboardingComplete: true
  });
  
  if (!updated) {
    return res.status(404).json({ error: "User not found" });
  }
  
  logReq(req, `User completed onboarding: ${updated.email}`);
  const { passwordHash: _, ...userWithoutPassword } = updated as any;
  res.json(userWithoutPassword);
});

app.put("/api/auth/profile", authenticateToken, (req: any, res) => {
  const { name, firstName, lastName, displayName, city, newPassword, currentPassword } = req.body;
  const user = db.getUserById(req.user.id);
  if (!user) {
    return res.status(404).json({ error: "User not found" });
  }

  const updates: any = {};
  if (firstName !== undefined) updates.firstName = String(firstName).trim();
  if (lastName !== undefined) updates.lastName = String(lastName).trim();
  if (city !== undefined) updates.city = String(city).trim();
  if (displayName !== undefined && String(displayName).trim()) {
    updates.displayName = String(displayName).trim();
    updates.name = String(displayName).trim();
  } else if (name && typeof name === "string" && name.trim()) {
    updates.name = name.trim();
    updates.displayName = name.trim();
  } else if (updates.firstName || updates.lastName) {
    updates.name = `${updates.firstName || ''} ${updates.lastName || ''}`.trim();
    updates.displayName = updates.name;
  }

  if (newPassword && typeof newPassword === "string" && newPassword.trim()) {
    if (newPassword.trim().length < 4) {
      return res.status(400).json({ error: "New password must be at least 4 characters" });
    }
    if (currentPassword && hashPassword(currentPassword) !== user.passwordHash) {
      return res.status(400).json({ error: "Current password is incorrect" });
    }
    updates.passwordHash = hashPassword(newPassword.trim());
  }

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ error: "No changes provided" });
  }

  const updated = db.updateUser(req.user.id, updates);
  if (!updated) {
    return res.status(500).json({ error: "Failed to update profile" });
  }

  logReq(req, `User updated profile: ${updated.email}`);
  const { passwordHash: _, ...userWithoutPassword } = updated as any;
  res.json(userWithoutPassword);
});

// Upgrade Account to Business Plan (R249/mo)
app.post("/api/auth/upgrade-business", authenticateToken, (req: any, res) => {
  const updated = db.updateUser(req.user.id, {
    isBusinessOwner: true
  });
  if (!updated) {
    return res.status(404).json({ error: "User not found" });
  }
  logReq(req, `User upgraded to Business Plan (R249/mo): ${updated.email}`);
  const { passwordHash: _, ...userWithoutPassword } = updated as any;
  res.json({ success: true, user: userWithoutPassword });
});

// Debt Consolidation Lead Route
app.post("/api/debt-consolidation-lead", authenticateToken, (req: any, res) => {
  const { name, phone, email, preferredTime, totalDebt, dtiRatio, notes, budgetId } = req.body;
  if (!phone || !phone.trim()) {
    return res.status(400).json({ error: "Phone number is required" });
  }

  logReq(req, `Debt consolidation lead submitted by ${name || req.user.email} (Phone: ${phone})`);
  
  res.json({
    success: true,
    message: "Thank you! A debt consolidation specialist will contact you shortly to review your options."
  });
});

// Envestpro Financial Planning Lead Route
app.post("/api/envestpro-lead", authenticateToken, (req: any, res) => {
  const { name, firstName, surname, city, phone, email, preferredTime, services, notes } = req.body;
  if (!phone || !phone.trim()) {
    return res.status(400).json({ error: "Phone number is required" });
  }

  logReq(req, `Envestpro lead submitted by ${name || firstName || req.user.email} in ${city || 'N/A'} (Phone: ${phone}, Services: ${Array.isArray(services) ? services.join(', ') : services || 'General Financial Planning'})`);
  
  res.json({
    success: true,
    message: "Thank you! An Envestpro financial planning specialist will contact you shortly."
  });
});

// Helper to seed 1 Demo Personal Budget for new accounts or empty accounts
function seedDemoPersonalBudget(userId: string) {
  const currentDate = new Date();
  const currentMonthStr = currentDate.toLocaleString('default', { month: 'long' });
  const currentYear = currentDate.getFullYear();
  
  const demoBudget: Budget = {
    id: `bud_demo_${Math.random().toString(36).substr(2, 9)}`,
    userId,
    name: "Demo Personal Budget",
    month: currentMonthStr,
    year: currentYear,
    budgetType: "personal",
    createdAt: new Date().toISOString()
  };
  
  db.createBudget(demoBudget);

  const sections = db.getSectionsByBudgetId(demoBudget.id);
  const sampleItems: Item[] = [];

  sections.forEach(sec => {
    const lower = sec.title.toLowerCase();
    if (lower.includes('income')) {
      sampleItems.push({
        id: `item_${Math.random().toString(36).substr(2, 9)}`,
        sectionId: sec.id,
        budgetId: demoBudget.id,
        label: "Primary Salary",
        amount: 35000,
        tag: "Actual",
        category: "General",
        sortOrder: 0,
        flagged: false,
        active: true
      });
    } else if (lower.includes('housing') || lower.includes('home')) {
      sampleItems.push(
        {
          id: `item_${Math.random().toString(36).substr(2, 9)}`,
          sectionId: sec.id,
          budgetId: demoBudget.id,
          label: "Rent / Mortgage",
          amount: 10500,
          tag: "Planned",
          category: "General",
          sortOrder: 0,
          flagged: false,
          active: true
        },
        {
          id: `item_${Math.random().toString(36).substr(2, 9)}`,
          sectionId: sec.id,
          budgetId: demoBudget.id,
          label: "Electricity & Water",
          amount: 2200,
          tag: "Planned",
          category: "General",
          sortOrder: 1,
          flagged: false,
          active: true
        }
      );
    } else if (lower.includes('food') || lower.includes('living')) {
      sampleItems.push({
        id: `item_${Math.random().toString(36).substr(2, 9)}`,
        sectionId: sec.id,
        budgetId: demoBudget.id,
        label: "Groceries & Household",
        amount: 4500,
        tag: "Planned",
        category: "General",
        sortOrder: 0,
        flagged: false,
        active: true
      });
    } else if (lower.includes('transport') || lower.includes('car')) {
      sampleItems.push({
        id: `item_${Math.random().toString(36).substr(2, 9)}`,
        sectionId: sec.id,
        budgetId: demoBudget.id,
        label: "Vehicle & Transport",
        amount: 2800,
        tag: "Planned",
        category: "General",
        sortOrder: 0,
        flagged: false,
        active: true
      });
    } else if (lower.includes('debt') || lower.includes('obligation')) {
      sampleItems.push({
        id: `item_${Math.random().toString(36).substr(2, 9)}`,
        sectionId: sec.id,
        budgetId: demoBudget.id,
        label: "Credit Card / Loan",
        amount: 1800,
        tag: "Planned",
        category: "General",
        sortOrder: 0,
        flagged: false,
        active: true
      });
    } else if (lower.includes('saving') || lower.includes('invest')) {
      sampleItems.push({
        id: `item_${Math.random().toString(36).substr(2, 9)}`,
        sectionId: sec.id,
        budgetId: demoBudget.id,
        label: "Emergency Savings",
        amount: 3000,
        tag: "Planned",
        category: "General",
        sortOrder: 0,
        flagged: false,
        active: true
      });
    }
  });

  if (sampleItems.length > 0) {
    db.saveItemsBatch(sampleItems);
  }

  return demoBudget;
}

// Budget Routes
app.get("/api/budgets", authenticateToken, (req: any, res) => {
  let budgets = db.getBudgetsByUserId(req.user.id);
  if (budgets.length === 0) {
    seedDemoPersonalBudget(req.user.id);
    budgets = db.getBudgetsByUserId(req.user.id);
  }
  res.json(budgets);
});

app.get("/api/budgets/:id", authenticateToken, (req: any, res) => {
  const budget = db.getBudgetById(req.params.id);
  if (!budget || budget.userId !== req.user.id) {
    return res.status(404).json({ error: "Budget not found" });
  }
  
  const sections = db.getSectionsByBudgetId(budget.id);
  const items = db.getItemsByBudgetId(budget.id);
  
  res.json({
    ...budget,
    sections: sections.map(sec => ({
      ...sec,
      items: items.filter(item => item.sectionId === sec.id)
    }))
  });
});

app.post("/api/budgets", authenticateToken, (req: any, res) => {
  const { name, month, year, budgetType } = req.body;
  if (!name || !month || !year || !budgetType) {
    return res.status(400).json({ error: "Name, month, year, and budgetType are required" });
  }
  
  const newBudget: Budget = {
    id: `bud_${Math.random().toString(36).substr(2, 9)}`,
    userId: req.user.id,
    name,
    month,
    year: parseInt(year),
    budgetType: budgetType as BudgetType,
    createdAt: new Date().toISOString()
  };
  
  db.createBudget(newBudget);
  logReq(req, `Created budget ${newBudget.name} (${budgetType})`);
  
  // Return the newly created budget with sections
  const sections = db.getSectionsByBudgetId(newBudget.id);
  res.json({
    ...newBudget,
    sections: sections.map(sec => ({ ...sec, items: [] }))
  });
});

app.put("/api/budgets/:id", authenticateToken, (req: any, res) => {
  const budget = db.getBudgetById(req.params.id);
  if (!budget || budget.userId !== req.user.id) {
    return res.status(404).json({ error: "Budget not found" });
  }
  
  const { name, notes, description, businessName, personalName, tithePercent } = req.body;
  if (name === undefined && notes === undefined && description === undefined && businessName === undefined && personalName === undefined && tithePercent === undefined) {
    return res.status(400).json({ error: "No update fields provided" });
  }
  
  const updates: any = {};
  if (name !== undefined) updates.name = name;
  if (notes !== undefined) updates.notes = notes;
  if (description !== undefined) updates.description = description;
  if (businessName !== undefined) updates.businessName = businessName;
  if (personalName !== undefined) updates.personalName = personalName;
  if (tithePercent !== undefined) updates.tithePercent = tithePercent;
  
  const updated = db.updateBudget(budget.id, updates);
  logReq(req, `Updated budget ${budget.id} to ${JSON.stringify(updates)}`);
  res.json(updated);
});

app.delete("/api/budgets/:id", authenticateToken, (req: any, res) => {
  const budget = db.getBudgetById(req.params.id);
  if (!budget || budget.userId !== req.user.id) {
    return res.status(404).json({ error: "Budget not found" });
  }
  
  db.deleteBudget(budget.id);
  logReq(req, `Deleted budget: ${budget.id}`);
  res.json({ success: true });
});

// Update or Batch Save Budget Items
app.post("/api/budgets/:id/items", authenticateToken, (req: any, res) => {
  const budget = db.getBudgetById(req.params.id);
  if (!budget || budget.userId !== req.user.id) {
    return res.status(404).json({ error: "Budget not found" });
  }
  
  const { items } = req.body;
  if (!Array.isArray(items)) {
    return res.status(400).json({ error: "Items array is required" });
  }
  
  const validatedItems: Item[] = items.map((item: any, idx: number) => ({
    id: item.id || `item_${Math.random().toString(36).substr(2, 9)}`,
    sectionId: item.sectionId,
    budgetId: budget.id,
    label: item.label,
    amount: parseFloat(item.amount) || 0,
    tag: item.tag || "Planned",
    category: item.category || "General",
    sortOrder: typeof item.sortOrder === "number" ? item.sortOrder : idx,
    flagged: item.flagged === true,
    active: item.active !== false
  }));
  
  db.replaceItemsForBudget(budget.id, validatedItems);
  res.json({ success: true, items: validatedItems });
});

// Delete an Item directly
app.delete("/api/items/:id", authenticateToken, (req: any, res) => {
  // Simple check
  db.deleteItem(req.params.id);
  res.json({ success: true });
});

// AI Upload & Statement Processing
app.post("/api/upload/extract", authenticateToken, async (req: any, res) => {
  try {
    let buffer: Buffer;
    if (Buffer.isBuffer(req.body)) {
      buffer = req.body;
    } else if (req.body && typeof req.body.file === "string") {
      const base64Data = req.body.file.replace(/^data:application\/pdf;base64,/, "");
      buffer = Buffer.from(base64Data, "base64");
    } else {
      return res.status(400).json({ error: "Please upload PDF raw binary or base64 JSON." });
    }
    
    logReq(req, `Extracting text from bank statement (buffer size: ${buffer.length} bytes)`);
    const extraction = await extractFromPdf(buffer);
    res.json(extraction);
  } catch (err: any) {
    console.error("Extraction failed:", err);
    res.status(500).json({ error: err.message || "Failed to parse bank statement PDF" });
  }
});

app.post("/api/upload/parse-old-budget", authenticateToken, async (req: any, res) => {
  try {
    const { file, fileType, budgetType } = req.body;
    if (!file || !fileType || !budgetType) {
      return res.status(400).json({ error: "file, fileType and budgetType are required" });
    }
    
    const base64Data = file.replace(/^data:.*;base64,/, "");
    const buffer = Buffer.from(base64Data, "base64");
    
    logReq(req, `Parsing old budget document (mime: ${fileType}, size: ${buffer.length} bytes)`);
    const result = await parseOldBudget(buffer, fileType, budgetType as BudgetType);
    res.json(result);
  } catch (err: any) {
    console.error("Old budget parsing failed:", err);
    res.status(500).json({ error: err.message || "Failed to parse old budget document" });
  }
});

app.post("/api/upload/categorise", authenticateToken, async (req: any, res) => {
  try {
    const { transactions, budgetType, period } = req.body;
    if (!transactions || !budgetType || !period) {
      return res.status(400).json({ error: "transactions, budgetType and period are required" });
    }
    
    logReq(req, `Categorising ${transactions.length} transactions as ${budgetType} for ${period}`);
    const result = await categoriseTransactions(transactions, budgetType, period);
    res.json(result);
  } catch (err: any) {
    console.error("Categorisation failed:", err);
    res.status(500).json({ error: err.message || "Failed to categorise transactions." });
  }
});

// AI Budget Analysis
app.post("/api/budgets/:id/analyse", authenticateToken, async (req: any, res) => {
  try {
    const budget = db.getBudgetById(req.params.id);
    if (!budget || budget.userId !== req.user.id) {
      return res.status(404).json({ error: "Budget not found" });
    }
    
    const sections = db.getSectionsByBudgetId(budget.id);
    const items = db.getItemsByBudgetId(budget.id);
    
    const sectionsWithItems = sections.map(sec => ({
      title: sec.title,
      items: items.filter(i => i.sectionId === sec.id)
    }));
    
    logReq(req, `Analysing budget: ${budget.name}`);
    const analysis = await analyseBudget(budget.name, budget.budgetType, sectionsWithItems);
    res.json(analysis);
  } catch (err: any) {
    console.error("Analysis failed:", err);
    res.status(500).json({ error: err.message || "Failed to analyze budget." });
  }
});

// Goals Routes
app.get("/api/goals", authenticateToken, (req: any, res) => {
  const goals = db.getGoalsByUserId(req.user.id);
  res.json(goals);
});

app.post("/api/goals", authenticateToken, (req: any, res) => {
  const { title, targetAmount, currentAmount, targetDate } = req.body;
  if (!title || !targetAmount) {
    return res.status(400).json({ error: "Title and targetAmount are required" });
  }
  
  const newGoal: Goal = {
    id: `goal_${Math.random().toString(36).substr(2, 9)}`,
    userId: req.user.id,
    title,
    targetAmount: parseFloat(targetAmount),
    currentAmount: parseFloat(currentAmount) || 0,
    targetDate: targetDate || "",
    createdAt: new Date().toISOString()
  };
  
  db.createGoal(newGoal);
  logReq(req, `Goal created: ${title}`);
  res.json(newGoal);
});

app.put("/api/goals/:id", authenticateToken, (req: any, res) => {
  const { title, targetAmount, currentAmount, targetDate } = req.body;
  
  const updates: Partial<Goal> = {};
  if (title !== undefined) updates.title = title;
  if (targetAmount !== undefined) updates.targetAmount = parseFloat(targetAmount);
  if (currentAmount !== undefined) updates.currentAmount = parseFloat(currentAmount);
  if (targetDate !== undefined) updates.targetDate = targetDate;
  
  const updated = db.updateGoal(req.params.id, updates);
  if (!updated) {
    return res.status(404).json({ error: "Goal not found" });
  }
  
  res.json(updated);
});

app.delete("/api/goals/:id", authenticateToken, (req: any, res) => {
  const success = db.deleteGoal(req.params.id);
  if (!success) {
    return res.status(404).json({ error: "Goal not found" });
  }
  res.json({ success: true });
});

// ------------------------------------------------------------------
// POLICIES ROUTES
// ------------------------------------------------------------------

// Get all policies for current user
app.get("/api/policies", authenticateToken, (req: any, res) => {
  const policies = db.getPoliciesByUserId(req.user.id);
  res.json(policies);
});

// Create new policy
app.post("/api/policies", authenticateToken, (req: any, res) => {
  const {
    name,
    category,
    provider,
    policyNumber,
    premiumAmount,
    coverAmount,
    startDate,
    renewalDate,
    beneficiaries,
    notes,
    fileName,
    fileType,
    fileData,
    aiAnalysis
  } = req.body;

  if (!name || !provider) {
    return res.status(400).json({ error: "Policy name and provider are required" });
  }

  const newPolicy: Policy = {
    id: `pol_${Math.random().toString(36).substr(2, 9)}`,
    userId: req.user.id,
    name: name.trim(),
    category: category || "Other",
    provider: provider.trim(),
    policyNumber: policyNumber ? policyNumber.trim() : "UNASSIGNED",
    premiumAmount: typeof premiumAmount === "number" ? premiumAmount : (parseFloat(premiumAmount) || 0),
    coverAmount: typeof coverAmount === "number" ? coverAmount : (parseFloat(coverAmount) || 0),
    startDate: startDate || new Date().toISOString().split("T")[0],
    renewalDate: renewalDate || "",
    beneficiaries: beneficiaries || "",
    notes: notes || "",
    fileName: fileName || "",
    fileType: fileType || "",
    fileData: fileData || "",
    aiAnalysis: aiAnalysis || undefined,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  db.createPolicy(newPolicy);
  logReq(req, `Policy created: ${newPolicy.name} (${newPolicy.provider})`);
  res.json(newPolicy);
});

// Update policy
app.put("/api/policies/:id", authenticateToken, (req: any, res) => {
  const existing = db.getPolicyById(req.params.id);
  if (!existing || existing.userId !== req.user.id) {
    return res.status(404).json({ error: "Policy not found or unauthorized" });
  }

  const {
    name,
    category,
    provider,
    policyNumber,
    premiumAmount,
    coverAmount,
    startDate,
    renewalDate,
    beneficiaries,
    notes,
    fileName,
    fileType,
    fileData,
    aiAnalysis
  } = req.body;

  const updates: Partial<Policy> = {};
  if (name !== undefined) updates.name = name.trim();
  if (category !== undefined) updates.category = category;
  if (provider !== undefined) updates.provider = provider.trim();
  if (policyNumber !== undefined) updates.policyNumber = policyNumber.trim();
  if (premiumAmount !== undefined) updates.premiumAmount = typeof premiumAmount === "number" ? premiumAmount : parseFloat(premiumAmount) || 0;
  if (coverAmount !== undefined) updates.coverAmount = typeof coverAmount === "number" ? coverAmount : parseFloat(coverAmount) || 0;
  if (startDate !== undefined) updates.startDate = startDate;
  if (renewalDate !== undefined) updates.renewalDate = renewalDate;
  if (beneficiaries !== undefined) updates.beneficiaries = beneficiaries;
  if (notes !== undefined) updates.notes = notes;
  if (fileName !== undefined) updates.fileName = fileName;
  if (fileType !== undefined) updates.fileType = fileType;
  if (fileData !== undefined) updates.fileData = fileData;
  if (aiAnalysis !== undefined) updates.aiAnalysis = aiAnalysis;

  const updated = db.updatePolicy(req.params.id, updates);
  res.json(updated);
});

// Delete policy
app.delete("/api/policies/:id", authenticateToken, (req: any, res) => {
  const existing = db.getPolicyById(req.params.id);
  if (!existing || existing.userId !== req.user.id) {
    return res.status(404).json({ error: "Policy not found or unauthorized" });
  }

  const success = db.deletePolicy(req.params.id);
  if (!success) {
    return res.status(404).json({ error: "Policy could not be deleted" });
  }
  logReq(req, `Policy deleted: ${req.params.id}`);
  res.json({ success: true });
});

// Extract metadata from uploaded policy document
app.post("/api/policies/extract-upload", authenticateToken, async (req: any, res) => {
  try {
    const { fileData, fileMimeType, fileName } = req.body;
    if (!fileData) {
      return res.status(400).json({ error: "File data is required" });
    }

    // Clean base64 string if data URL prefix is included
    const cleanBase64 = fileData.replace(/^data:[^;]+;base64,/, "");
    const fileBuffer = Buffer.from(cleanBase64, "base64");
    const mime = fileMimeType || "application/pdf";

    logReq(req, `Extracting policy document: ${fileName || "unnamed document"}`);
    const extractedData = await extractPolicyFromDocument(fileBuffer, mime, fileName);
    res.json(extractedData);
  } catch (err: any) {
    console.error("Policy extraction failed:", err);
    res.status(500).json({ error: err.message || "Failed to extract policy data with AI" });
  }
});

// Analyze single policy
app.post("/api/policies/:id/analyze", authenticateToken, async (req: any, res) => {
  try {
    const policy = db.getPolicyById(req.params.id);
    if (!policy || policy.userId !== req.user.id) {
      return res.status(404).json({ error: "Policy not found" });
    }

    logReq(req, `Analyzing policy: ${policy.name} (${policy.provider})`);
    const analysis = await analyseSinglePolicy(policy);
    
    // Save the analysis on the policy
    const updated = db.updatePolicy(policy.id, { aiAnalysis: analysis });
    res.json({ policy: updated, analysis });
  } catch (err: any) {
    console.error("Policy analysis failed:", err);
    res.status(500).json({ error: err.message || "Failed to analyze policy" });
  }
});

// Analyze full policy portfolio
app.post("/api/policies/analyze-portfolio", authenticateToken, async (req: any, res) => {
  try {
    const user = db.getUserById(req.user.id);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    const policies = db.getPoliciesByUserId(req.user.id);
    if (policies.length === 0) {
      return res.status(400).json({ error: "No policies found to analyze. Please add or upload at least one policy first." });
    }

    logReq(req, `Analyzing portfolio of ${policies.length} policies for ${user.email}`);
    const portfolioAnalysis = await analysePolicyPortfolio(policies, user);
    res.json(portfolioAnalysis);
  } catch (err: any) {
    console.error("Portfolio analysis failed:", err);
    res.status(500).json({ error: err.message || "Failed to analyze policy portfolio" });
  }
});

// ------------------------------------------------------------------
// FRONTEND MIDDLEWARE & FALLBACKS
// ------------------------------------------------------------------

async function startServer() {
  // Hydrate local cache from Firestore on boot
  await db.loadFromFirestore();

  if (process.env.NODE_ENV !== "production") {
    console.log("Starting server in development mode with Vite...");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    console.log("Starting server in production mode...");
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`BudgetBro server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error("Failed to start BudgetBro server:", err);
});
