import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Plus, Sparkles, Save, ChevronUp, ChevronDown, Trash2, 
  ArrowLeft, CheckCircle, FileText, AlertCircle, Edit3, Heart, Check, X,
  HelpCircle, BarChart3, BookOpen, Lightbulb, Download,
  Flag, Eye, EyeOff, Calculator, ShieldAlert, PhoneCall, Loader2, Star, Trophy
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { Budget, Section, Item, BudgetType } from '../types.js';
import { formatZAR, getAuthHeader } from '../utils.js';
import { FinFixLogo } from './FinFixLogo.js';
import { EnvestproLogo } from './EnvestproLogo.js';

const finfixHeroImg = '/src/assets/images/finfix_hero_couple_1786282681698.jpg';
const finfixLogoPng = '/src/assets/images/FinFix-Logo.png';
const envestproInvertedLogo = '/src/assets/images/envestpro-primary-logo_inverted.svg';

interface BudgetEditorProps {
  budgetId: string;
  user: any;
  onBack: () => void;
}

export default function BudgetEditor({ budgetId, user, onBack }: BudgetEditorProps) {
  const [budget, setBudget] = useState<any | null>(null);
  const [sections, setSections] = useState<Section[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  // Combined mode layout mode (document style side-by-side or tabbed lists)
  const [layoutMode, setLayoutMode] = useState<'document' | 'tabs'>('tabs');
  const [businessName, setBusinessName] = useState('BliaGroup (Pty) Ltd');
  const [personalName, setPersonalName] = useState('Ruan');
  const [tithePercent, setTithePercent] = useState(5);
  const [openAddForms, setOpenAddForms] = useState<{ [sectionId: string]: boolean }>({});

  // Combined mode tabs
  const [activeTab, setActiveTab] = useState<'business' | 'personal'>('business');

  // New item forms state (per section)
  const [newItemForm, setNewItemForm] = useState<{ [sectionId: string]: { label: string; amount: string; tag: string; category: string } }>({});

  // Editing state
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editTag, setEditTag] = useState('');
  const [editCategory, setEditCategory] = useState('');

  // AI Analysis sidebar state
  const [showAiAnalysis, setShowAiAnalysis] = useState(false);
  const [showDisclaimerModal, setShowDisclaimerModal] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<any | null>(null);
  const [analysisError, setAnalysisError] = useState('');

  // SARS payroll calculator state
  const [directorSalary, setDirectorSalary] = useState<string>('');
  const [showPayrollCalc, setShowPayrollCalc] = useState(false);
  const [appliedCalc, setAppliedCalc] = useState(false);

  // Rename Budget state
  const [isEditingName, setIsEditingName] = useState(false);
  const [editedName, setEditedName] = useState('');

  // Debt Risk Check Modal & Lead State
  const [showDebtRiskModal, setShowDebtRiskModal] = useState(false);
  const [leadFirstName, setLeadFirstName] = useState(user?.firstName || user?.name?.split(' ')[0] || '');
  const [leadSurname, setLeadSurname] = useState(user?.lastName || user?.name?.split(' ').slice(1).join(' ') || '');
  const [leadCity, setLeadCity] = useState(user?.city || '');
  const [leadPhone, setLeadPhone] = useState(user?.phone || '');
  const [leadEmail, setLeadEmail] = useState(user?.email || '');
  const [leadTime, setLeadTime] = useState('Morning (09:00 - 12:00)');
  const [leadNotes, setLeadNotes] = useState('');
  const [submittingLead, setSubmittingLead] = useState(false);
  const [leadSent, setLeadSent] = useState(false);
  const [leadError, setLeadError] = useState<string | null>(null);

  // Envestpro Financial Planning Modal & Lead State
  const [showEnvestproModal, setShowEnvestproModal] = useState(false);
  const [envestproFirstName, setEnvestproFirstName] = useState(user?.firstName || user?.name?.split(' ')[0] || '');
  const [envestproSurname, setEnvestproSurname] = useState(user?.lastName || user?.name?.split(' ').slice(1).join(' ') || '');
  const [envestproCity, setEnvestproCity] = useState(user?.city || '');
  const [envestproPhone, setEnvestproPhone] = useState(user?.phone || '');
  const [envestproEmail, setEnvestproEmail] = useState(user?.email || '');
  const [envestproServices, setEnvestproServices] = useState<string[]>([
    'Savings & Investments',
    'Medical Aid & Gap Cover',
    'Life & Disability Cover',
    'Retirement Planning'
  ]);
  const [envestproTime, setEnvestproTime] = useState('Morning (09:00 - 12:00)');
  const [envestproNotes, setEnvestproNotes] = useState('');
  const [envestproSent, setEnvestproSent] = useState(false);
  const [envestproError, setEnvestproError] = useState<string | null>(null);
  const [envestproSubmitting, setEnvestproSubmitting] = useState(false);
  const [envestproConsent, setEnvestproConsent] = useState(true);

  const handleUpdateBizName = (val: string) => {
    setBusinessName(val);
  };

  const handleSaveBizName = async (val: string) => {
    localStorage.setItem(`budget_biz_name_${budgetId}`, val);
    setSaveStatus('saving');
    try {
      const res = await fetch(`/api/budgets/${budgetId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeader()
        },
        body: JSON.stringify({ businessName: val.trim() })
      });
      if (res.ok) {
        setSaveStatus('saved');
        setTimeout(() => setSaveStatus('idle'), 2000);
      } else {
        setSaveStatus('error');
      }
    } catch (err) {
      console.error(err);
      setSaveStatus('error');
    }
  };

  const handleUpdatePersName = (val: string) => {
    setPersonalName(val);
  };

  const handleSavePersName = async (val: string) => {
    localStorage.setItem(`budget_pers_name_${budgetId}`, val);
    setSaveStatus('saving');
    try {
      const res = await fetch(`/api/budgets/${budgetId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeader()
        },
        body: JSON.stringify({ personalName: val.trim() })
      });
      if (res.ok) {
        setSaveStatus('saved');
        setTimeout(() => setSaveStatus('idle'), 2000);
      } else {
        setSaveStatus('error');
      }
    } catch (err) {
      console.error(err);
      setSaveStatus('error');
    }
  };

  const handleUpdateTithePercent = (val: number) => {
    setTithePercent(val);
  };

  const handleSaveTithePercent = async (val: number) => {
    localStorage.setItem(`budget_tithe_${budgetId}`, val.toString());
    setSaveStatus('saving');
    try {
      const res = await fetch(`/api/budgets/${budgetId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeader()
        },
        body: JSON.stringify({ tithePercent: val })
      });
      if (res.ok) {
        setSaveStatus('saved');
        setTimeout(() => setSaveStatus('idle'), 2000);
      } else {
        setSaveStatus('error');
      }
    } catch (err) {
      console.error(err);
      setSaveStatus('error');
    }
  };

  const fetchBudgetData = async () => {
    try {
      const res = await fetch(`/api/budgets/${budgetId}`, {
        headers: getAuthHeader()
      });
      if (res.ok) {
        const data = await res.json();
        setBudget(data);
        setEditedName(data.name);
        setSections(data.sections || []);
        
        // Extract flat list of items from populated sections
        const flatItems: Item[] = [];
        data.sections?.forEach((sec: any) => {
          if (sec.items) {
            flatItems.push(...sec.items);
          }
        });
        setItems(flatItems);

        if (data.budgetType === 'combined') {
          setLayoutMode('document');
        } else {
          setLayoutMode('tabs');
        }

        // Load saved custom attributes
        if (data.businessName) {
          setBusinessName(data.businessName);
        } else {
          const savedBiz = localStorage.getItem(`budget_biz_name_${budgetId}`);
          if (savedBiz) setBusinessName(savedBiz);
        }

        if (data.personalName) {
          setPersonalName(data.personalName);
        } else {
          const savedPers = localStorage.getItem(`budget_pers_name_${budgetId}`);
          if (savedPers) setPersonalName(savedPers);
        }

        if (data.tithePercent !== undefined) {
          setTithePercent(data.tithePercent);
        } else {
          const savedTithe = localStorage.getItem(`budget_tithe_${budgetId}`);
          if (savedTithe) setTithePercent(parseFloat(savedTithe) || 0);
        }
      } else {
        console.error("Budget data fetch failed");
      }
    } catch (err) {
      console.error("Failed to fetch budget details", err);
    } finally {
      setLoading(false);
    }
  };

  const handleRenameBudget = async () => {
    if (!editedName.trim() || editedName === budget.name) {
      setIsEditingName(false);
      return;
    }

    try {
      const res = await fetch(`/api/budgets/${budgetId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeader()
        },
        body: JSON.stringify({ name: editedName.trim() })
      });

      if (res.ok) {
        const updatedBudget = await res.json();
        setBudget((prev: any) => ({ ...prev, name: updatedBudget.name }));
        setIsEditingName(false);
      } else {
        console.error("Failed to rename budget");
      }
    } catch (err) {
      console.error("Error renaming budget", err);
    }
  };

  useEffect(() => {
    fetchBudgetData();
  }, [budgetId]);

  // Handle section grouping for Combined budgets
  const getVisibleSections = () => {
    if (!budget) return [];
    
    if (budget.budgetType !== 'combined') {
      return sections;
    }
    
    // Always filter out Tax & Compliance and Giving sections for Combined
    const nonTaxSections = sections.filter(sec => 
      !sec.title.toLowerCase().includes('tax & compliance') && 
      !sec.title.toLowerCase().includes('tax &') &&
      sec.sortOrder !== 4 &&
      !sec.title.toLowerCase().includes('giving')
    );
    
    // Combined budget logic:
    // Business sections: sortOrder 0 to 6
    // Personal sections: sortOrder 10 to 16
    if (activeTab === 'business') {
      return nonTaxSections.filter(sec => sec.sortOrder >= 0 && sec.sortOrder <= 6);
    } else {
      return nonTaxSections.filter(sec => sec.sortOrder >= 10 && sec.sortOrder <= 16);
    }
  };

  // Section item totals
  const getSectionTotals = (sectionId: string) => {
    const secItems = items.filter(i => i.sectionId === sectionId);
    const activeSecItems = secItems.filter(i => i.active !== false);
    const planned = activeSecItems.filter(i => i.tag === 'Planned').reduce((sum, i) => sum + Math.abs(i.amount), 0);
    const actual = activeSecItems.filter(i => i.tag === 'Actual').reduce((sum, i) => sum + Math.abs(i.amount), 0);
    const total = activeSecItems.reduce((sum, i) => sum + Math.abs(i.amount), 0);
    return { planned, actual, total };
  };

  const handleToggleFlag = (itemId: string) => {
    const updatedItems = items.map(i => {
      if (i.id === itemId) {
        return { ...i, flagged: !i.flagged };
      }
      return i;
    });
    setItems(updatedItems);
    saveBudgetItems(updatedItems);
  };

  const handleToggleActive = (itemId: string) => {
    const updatedItems = items.map(i => {
      if (i.id === itemId) {
        return { ...i, active: i.active === false ? true : false };
      }
      return i;
    });
    setItems(updatedItems);
    saveBudgetItems(updatedItems);
  };

  // Add Item
  const handleAddItem = (sectionId: string) => {
    const form = newItemForm[sectionId] || { label: '', amount: '', tag: 'Planned', category: 'General' };
    if (!form.label || !form.amount) return;

    const newItem: Item = {
      id: `item_temp_${Math.random().toString(36).substr(2, 9)}`,
      sectionId,
      budgetId,
      label: form.label,
      amount: parseFloat(form.amount) || 0,
      tag: form.tag || 'Planned',
      category: form.category || 'General',
      sortOrder: items.filter(i => i.sectionId === sectionId).length
    };

    setItems(prev => [...prev, newItem]);
    
    // Clear form
    setNewItemForm(prev => ({
      ...prev,
      [sectionId]: { label: '', amount: '', tag: 'Planned', category: 'General' }
    }));
    
    // Auto trigger batch save
    saveBudgetItems([...items, newItem]);
  };

  // Delete Item (Optimistic UI)
  const handleDeleteItem = (itemId: string) => {
    const updatedItems = items.filter(i => i.id !== itemId);
    setItems(updatedItems);
    
    // Make API call
    fetch(`/api/items/${itemId}`, {
      method: 'DELETE',
      headers: getAuthHeader()
    }).catch(err => console.error("Failed to delete item", err));
    
    // Save state
    saveBudgetItems(updatedItems);
  };

  // Update batch items helper
  const saveBudgetItems = async (itemsList: Item[]) => {
    setSaveStatus('saving');
    try {
      const res = await fetch(`/api/budgets/${budgetId}/items`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeader()
        },
        body: JSON.stringify({ items: itemsList })
      });

      if (res.ok) {
        const data = await res.json();
        // Replace temp IDs with real database IDs
        setItems(data.items);
        setSaveStatus('saved');
        setTimeout(() => setSaveStatus('idle'), 2000);
      } else {
        setSaveStatus('error');
      }
    } catch (err) {
      setSaveStatus('error');
    }
  };

  // Item Sorting / Ordering Controls (Robust & device-friendly Index Swapping)
  const handleMoveItem = (sectionId: string, itemIdx: number, direction: 'up' | 'down') => {
    const secItems = items.filter(i => i.sectionId === sectionId).sort((a, b) => a.sortOrder - b.sortOrder);
    const targetIdx = direction === 'up' ? itemIdx - 1 : itemIdx + 1;

    if (targetIdx < 0 || targetIdx >= secItems.length) return;

    // Swap sortOrders of these two elements
    const itemA = secItems[itemIdx];
    const itemB = secItems[targetIdx];
    const tempOrder = itemA.sortOrder;
    
    itemA.sortOrder = itemB.sortOrder;
    itemB.sortOrder = tempOrder;

    // Reconstruct list
    const otherItems = items.filter(i => i.sectionId !== sectionId);
    const updatedItems = [...otherItems, ...secItems];
    setItems(updatedItems);
    saveBudgetItems(updatedItems);
  };

  // Inline edit handlers
  const startEditing = (item: Item) => {
    setEditingItemId(item.id);
    setEditLabel(item.label);
    setEditAmount(item.amount.toString());
    setEditTag(item.tag);
    setEditCategory(item.category);
  };

  const handleSaveEdit = (itemId: string) => {
    const updatedItems = items.map(i => {
      if (i.id === itemId) {
        return {
          ...i,
          label: editLabel,
          amount: parseFloat(editAmount) || 0,
          tag: editTag,
          category: editCategory
        };
      }
      return i;
    });

    setItems(updatedItems);
    setEditingItemId(null);
    saveBudgetItems(updatedItems);
  };

  // Initiate AI Budget Analysis with disclaimer check
  const handleInitiateAnalysis = () => {
    setShowDisclaimerModal(true);
  };

  // Run Gemini On-Demand AI Budget Analysis
  const runBudgetAnalysis = async () => {
    setAnalyzing(true);
    setAnalysisError('');
    setShowAiAnalysis(true);

    try {
      const res = await fetch(`/api/budgets/${budgetId}/analyse`, {
        method: 'POST',
        headers: getAuthHeader()
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to generate analysis');
      }

      const data = await res.json();
      setAnalysisResult(data);
    } catch (err: any) {
      setAnalysisError(err.message || 'Failed to run AI analysis. Please try again.');
    } finally {
      setAnalyzing(false);
    }
  };

  if (loading) {
    return <div className="text-center py-20 text-neutral-400 font-medium">Loading Budget Editor...</div>;
  }

  if (!budget) {
    return (
      <div className="max-w-md mx-auto text-center py-16 space-y-4">
        <AlertCircle className="h-10 w-10 text-red-500 mx-auto" />
        <h3 className="text-lg font-bold">Budget not found</h3>
        <button onClick={onBack} className="px-4 py-2 bg-neutral-900 text-white rounded-xl text-sm">
          Return Dashboard
        </button>
      </div>
    );
  }

  // Define placeholders/templates depending on budget section
  const getSectionTemplates = (title: string) => {
    const t = title.toLowerCase();
    if (t.includes('take-home pay') || t.includes('revenue')) {
      return [
        { label: "Salary/Sales Revenue", amount: 25000, category: "Core", tag: "Planned" },
        { label: "Side Hustle/Other", amount: 4500, category: "Other", tag: "Planned" }
      ];
    }
    if (t.includes('living expenses') || t.includes('operating')) {
      return [
        { label: "Groceries (Woolworths)", amount: 3500, category: "Food", tag: "Planned" },
        { label: "Petrol/Transport", amount: 1800, category: "Fuel", tag: "Planned" }
      ];
    }
    if (t.includes('debit') || t.includes('payroll')) {
      return [
        { label: "Rent / Salaries", amount: 8500, category: "Fixed", tag: "Planned" },
        { label: "Medical Aid", amount: 2400, category: "Health", tag: "Planned" }
      ];
    }
    if (t.includes('financial planning')) {
      return [
        { label: "Medical Aid (Discovery / Bonitas)", amount: 2800, category: "Healthcare", tag: "Planned" },
        { label: "Life & Disability Cover", amount: 950, category: "Insurance", tag: "Planned" },
        { label: "Tax-Free Savings (TFSA)", amount: 3000, category: "Savings", tag: "Planned" },
        { label: "Retirement Annuity (RA)", amount: 1500, category: "Retirement", tag: "Planned" },
        { label: "Gap Cover", amount: 350, category: "Healthcare", tag: "Planned" }
      ];
    }
    return [
      { label: "Sample Budget Entry", amount: 1500, category: "General", tag: "Planned" }
    ];
  };

  // Dynamically find section by keyword/sortOrder
  const getSec = (key: string) => {
    const k = key.toLowerCase();
    if (k === 'revenue') return sections.find(s => s.title.toLowerCase().includes('revenue') || s.sortOrder === 0);
    if (k === 'cost_of_sales') return sections.find(s => s.title.toLowerCase().includes('cost of sales') || s.sortOrder === 1);
    if (k === 'operating') return sections.find(s => s.title.toLowerCase().includes('operating') || s.sortOrder === 2);
    if (k === 'payroll') return sections.find(s => s.title.toLowerCase().includes('payroll') || s.sortOrder === 3);
    if (k === 'tax') return sections.find(s => s.title.toLowerCase().includes('tax') || s.sortOrder === 4);
    if (k === 'capital') return sections.find(s => s.title.toLowerCase().includes('capital') || s.sortOrder === 5);
    if (k === 'draw') return sections.find(s => s.title.toLowerCase().includes('draw') || s.title.toLowerCase().includes('profit') || s.sortOrder === 6);
    
    if (k === 'take_home') return sections.find(s => s.title.toLowerCase().includes('take-home') || s.sortOrder === 10);
    if (k === 'giving') return sections.find(s => s.title.toLowerCase().includes('giving') || s.sortOrder === 11);
    if (k === 'fixed_debit') return sections.find(s => s.title.toLowerCase().includes('fixed debit') || s.sortOrder === 12);
    if (k === 'debt') return sections.find(s => s.title.toLowerCase().includes('debt') || s.title.toLowerCase().includes('loan') || s.sortOrder === 13);
    if (k === 'living') return sections.find(s => s.title.toLowerCase().includes('living') || s.sortOrder === 14);
    if (k === 'personal') return sections.find(s => s.title.toLowerCase().includes('personal') || s.sortOrder === 15);
    if (k === 'savings') return sections.find(s => s.title.toLowerCase().includes('savings') || s.sortOrder === 16);
    if (k === 'financial_planning' || k === 'financial planning') return sections.find(s => s.title.toLowerCase().includes('financial planning') || s.sortOrder === 17);
    return null;
  };

  interface TaxCalculation {
    gross: number;
    paye: number;
    sdl: number;
    uifEmployee: number;
    uifEmployer: number;
    totalUif: number;
    netSalary: number;
    costToCompany: number;
  }

  const calculateSarsTaxes = (monthlyGrossStr: string): TaxCalculation => {
    const monthlyGross = parseFloat(monthlyGrossStr) || 0;
    if (monthlyGross <= 0) {
      return {
        gross: 0,
        paye: 0,
        sdl: 0,
        uifEmployee: 0,
        uifEmployer: 0,
        totalUif: 0,
        netSalary: 0,
        costToCompany: 0
      };
    }

    // South African Tax Brackets for 2024 / 2025 or 2025 / 2026
    const annualGross = monthlyGross * 12;
    let annualTax = 0;

    if (annualGross <= 237100) {
      annualTax = annualGross * 0.18;
    } else if (annualGross <= 370500) {
      annualTax = 42678 + (annualGross - 237100) * 0.26;
    } else if (annualGross <= 512800) {
      annualTax = 77362 + (annualGross - 370500) * 0.31;
    } else if (annualGross <= 673000) {
      annualTax = 121475 + (annualGross - 512800) * 0.36;
    } else if (annualGross <= 857900) {
      annualTax = 179147 + (annualGross - 673000) * 0.39;
    } else if (annualGross <= 1817000) {
      annualTax = 251258 + (annualGross - 857900) * 0.41;
    } else {
      annualTax = 644489 + (annualGross - 1817000) * 0.45;
    }

    // Subtract Primary Rebate (age under 65 = R17,235)
    const primaryRebate = 17235;
    annualTax = Math.max(0, annualTax - primaryRebate);

    // Monthly PAYE
    const monthlyPaye = annualTax / 12;

    // UIF - 1% capped at R17,712 gross
    const uifCapLimit = 17712;
    const uifGrossSubject = Math.min(monthlyGross, uifCapLimit);
    const uifEmployee = uifGrossSubject * 0.01;
    const uifEmployer = uifGrossSubject * 0.01;
    const totalUif = uifEmployee + uifEmployer;

    // SDL - 1% of gross paid by employer
    const sdl = monthlyGross * 0.01;

    // Net salary & Cost to Company
    const netSalary = monthlyGross - monthlyPaye - uifEmployee;
    const costToCompany = monthlyGross + uifEmployer + sdl;

    return {
      gross: monthlyGross,
      paye: monthlyPaye,
      sdl,
      uifEmployee,
      uifEmployer,
      totalUif,
      netSalary,
      costToCompany
    };
  };

  const handleApplyPayrollCalculations = (calc: TaxCalculation) => {
    const payrollSection = getSec('payroll');
    const takeHomeSection = getSec('take_home');

    if (!payrollSection) return;

    // Filter out previous auto-calculated items to avoid duplicates
    let updatedItems = items.filter(i => {
      const label = i.label.toLowerCase();
      const isAutoPayroll = label.includes('director gross salary') || 
                            label.includes('uif employer contribution') || 
                            label.includes('sars sdl levy') ||
                            label.includes('sars paye liability') ||
                            label.includes('director net salary');
      return !isAutoPayroll;
    });

    const newItemsToAdd: Item[] = [];

    // 1. Director Gross Salary (Payroll)
    newItemsToAdd.push({
      id: `item_temp_gross_${Math.random().toString(36).substr(2, 9)}`,
      sectionId: payrollSection.id,
      budgetId,
      label: 'Director Gross Salary',
      amount: calc.gross,
      tag: 'Planned',
      category: 'Director',
      sortOrder: updatedItems.filter(i => i.sectionId === payrollSection.id).length
    });

    // 2. UIF Employer Contribution (Payroll)
    if (calc.uifEmployer > 0) {
      newItemsToAdd.push({
        id: `item_temp_uif_er_${Math.random().toString(36).substr(2, 9)}`,
        sectionId: payrollSection.id,
        budgetId,
        label: 'UIF Employer Contribution',
        amount: calc.uifEmployer,
        tag: 'Planned',
        category: 'Compliance',
        sortOrder: updatedItems.filter(i => i.sectionId === payrollSection.id).length + 1
      });
    }

    // 3. SARS SDL Levy (Payroll)
    if (calc.sdl > 0) {
      newItemsToAdd.push({
        id: `item_temp_sdl_${Math.random().toString(36).substr(2, 9)}`,
        sectionId: payrollSection.id,
        budgetId,
        label: 'SARS SDL Levy',
        amount: calc.sdl,
        tag: 'Planned',
        category: 'Compliance',
        sortOrder: updatedItems.filter(i => i.sectionId === payrollSection.id).length + 2
      });
    }

    // 4. SARS PAYE Liability (Payroll - as a reference, not added to total Cost to Company)
    if (calc.paye > 0) {
      newItemsToAdd.push({
        id: `item_temp_paye_${Math.random().toString(36).substr(2, 9)}`,
        sectionId: payrollSection.id,
        budgetId,
        label: 'SARS PAYE Liability',
        amount: calc.paye,
        tag: 'Planned',
        category: 'Tax PAYE',
        sortOrder: updatedItems.filter(i => i.sectionId === payrollSection.id).length + 3
      });
    }

    // 5. Director Net Take-Home (Personal Take Home)
    if (takeHomeSection && calc.netSalary > 0) {
      newItemsToAdd.push({
        id: `item_temp_net_${Math.random().toString(36).substr(2, 9)}`,
        sectionId: takeHomeSection.id,
        budgetId,
        label: 'Director Net Salary (Take-home)',
        amount: calc.netSalary,
        tag: 'Planned',
        category: 'Salary Draw',
        sortOrder: updatedItems.filter(i => i.sectionId === takeHomeSection.id).length
      });
    }

    const finalItems = [...updatedItems, ...newItemsToAdd];
    setItems(finalItems);
    saveBudgetItems(finalItems);
  };

  const renderSarsPayrollCalculator = () => {
    const payrollSec = getSec('payroll');
    if (!payrollSec) return null;

    const calc = calculateSarsTaxes(directorSalary);

    return (
      <div className="bg-neutral-50 border border-neutral-200/65 rounded-2xl p-5 mt-4 space-y-4">
        <div className="flex justify-between items-center pb-2.5 border-b border-neutral-200/50">
          <div className="flex items-center space-x-2">
            <div className="p-1.5 bg-emerald-100 text-emerald-700 rounded-lg">
              <Calculator className="h-4 w-4 text-emerald-600" />
            </div>
            <div>
              <h5 className="text-xs font-black text-neutral-800 uppercase tracking-wider">SARS Payroll Calculator</h5>
              <p className="text-[10px] text-neutral-400">Calculate Director PAYE, SDL and UIF contributions (SA Tax rates)</p>
            </div>
          </div>
          <button
            onClick={() => setShowPayrollCalc(!showPayrollCalc)}
            className="text-xs text-emerald-600 hover:text-emerald-700 font-bold hover:underline cursor-pointer focus:outline-none"
          >
            {showPayrollCalc ? 'Collapse' : 'Expand'}
          </button>
        </div>

        {showPayrollCalc && (
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-neutral-600 uppercase tracking-wider block">
                Director Gross Monthly Salary (ZAR)
              </label>
              <div className="relative rounded-xl shadow-xs">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                  <span className="text-neutral-400 font-mono text-xs font-bold">R</span>
                </div>
                <input
                  type="number"
                  placeholder="e.g. 45000"
                  value={directorSalary}
                  onChange={e => {
                    setDirectorSalary(e.target.value);
                    setAppliedCalc(false);
                  }}
                  className="w-full pl-8 pr-4 py-2.5 bg-white border border-[#E5E1DA] rounded-xl text-xs font-mono font-bold focus:outline-none focus:border-emerald-500 text-neutral-800"
                />
              </div>

              {/* Quick Options */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {['15000', '25000', '50000', '75000', '100000'].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      setDirectorSalary(val);
                      setAppliedCalc(false);
                    }}
                    className={`px-2 py-1 text-[10px] font-mono font-bold rounded-lg border transition-all cursor-pointer ${
                      directorSalary === val
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-neutral-600 border-neutral-200 hover:border-neutral-400'
                    }`}
                  >
                    R {parseInt(val).toLocaleString()}
                  </button>
                ))}
              </div>
            </div>

            {calc.gross > 0 && (
              <div className="space-y-3.5 animate-fadeIn">
                <div className="bg-white border border-neutral-200/50 rounded-xl p-3.5 space-y-2.5 font-mono text-xs">
                  {/* Gross Monthly */}
                  <div className="flex justify-between items-center text-neutral-700">
                    <span className="font-semibold">Gross Monthly Salary</span>
                    <span className="font-bold text-neutral-900">{formatZAR(calc.gross)}</span>
                  </div>

                  {/* Deductions Header */}
                  <div className="border-t border-dashed border-neutral-100 pt-2 pb-1 text-[10px] text-neutral-400 uppercase font-sans font-bold">
                    Employee Deductions
                  </div>

                  {/* PAYE */}
                  <div className="flex justify-between items-center text-neutral-600 pl-2">
                    <span className="flex items-center gap-1">SARS PAYE (Income Tax) <span className="text-[9px] text-neutral-400 font-sans font-normal">(under 65 rebate applied)</span></span>
                    <span className="font-bold text-rose-600">- {formatZAR(calc.paye)}</span>
                  </div>

                  {/* Employee UIF */}
                  <div className="flex justify-between items-center text-neutral-600 pl-2">
                    <span className="flex items-center gap-1">UIF Employee Contribution <span className="text-[9px] text-neutral-400 font-sans font-normal">(1% capped at R17,712)</span></span>
                    <span className="font-bold text-rose-600">- {formatZAR(calc.uifEmployee)}</span>
                  </div>

                  {/* Net Take Home */}
                  <div className="flex justify-between items-center bg-emerald-50/50 border-y border-dashed border-emerald-100 py-2 my-1 px-1">
                    <span className="font-bold text-emerald-800">Net Take-Home Salary</span>
                    <span className="font-black text-emerald-700">{formatZAR(calc.netSalary)}</span>
                  </div>

                  {/* Employer Header */}
                  <div className="pt-2 pb-1 text-[10px] text-neutral-400 uppercase font-sans font-bold">
                    Employer Contributions / Levies
                  </div>

                  {/* Employer UIF */}
                  <div className="flex justify-between items-center text-neutral-600 pl-2">
                    <span className="flex items-center gap-1">UIF Employer Contribution <span className="text-[9px] text-neutral-400 font-sans font-normal">(1%)</span></span>
                    <span className="font-bold text-neutral-700">+ {formatZAR(calc.uifEmployer)}</span>
                  </div>

                  {/* SDL */}
                  <div className="flex justify-between items-center text-neutral-600 pl-2">
                    <span className="flex items-center gap-1">Skills Development Levy (SDL) <span className="text-[9px] text-neutral-400 font-sans font-normal">(1%)</span></span>
                    <span className="font-bold text-neutral-700">+ {formatZAR(calc.sdl)}</span>
                  </div>

                  {/* Cost To Company */}
                  <div className="flex justify-between items-center border-t border-neutral-200 pt-2 bg-neutral-50 px-1 py-1 rounded">
                    <span className="font-bold text-neutral-800">Total Cost to Company (CTC)</span>
                    <span className="font-black text-neutral-900">{formatZAR(calc.costToCompany)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    handleApplyPayrollCalculations(calc);
                    setAppliedCalc(true);
                  }}
                  className={`w-full py-2.5 rounded-xl font-bold text-xs transition-all shadow-sm flex items-center justify-center space-x-2 cursor-pointer ${
                    appliedCalc
                      ? 'bg-[#1A1A1A] text-white border border-[#1A1A1A]'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  }`}
                >
                  {appliedCalc ? (
                    <>
                      <CheckCircle className="h-4 w-4 text-emerald-400 animate-bounce" />
                      <span>Applied to Budget Successfully!</span>
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4 text-white" />
                      <span>Apply Calculations to Budget</span>
                    </>
                  )}
                </button>
                <p className="text-[9px] text-neutral-400 text-center italic leading-relaxed">
                  * Applying will auto-populate Gross Salary, PAYE, UIF, and SDL directly in the Business Director Compensation section, and Net Salary in Personal Take-Home.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  // Document Style section block renderer
  const renderDocumentSection = (sectionKey: string, customLabel: string = 'Add Item', placeholderText: string = 'e.g. Rent') => {
    const sec = getSec(sectionKey);
    if (!sec) return null;

    const secItems = items.filter(i => i.sectionId === sec.id).sort((a, b) => a.sortOrder - b.sortOrder);
    const { total } = getSectionTotals(sec.id);
    const isAdding = openAddForms[sec.id] || false;
    const form = newItemForm[sec.id] || { label: '', amount: '', tag: 'Planned', category: 'General' };

    return (
      <div key={sec.id} className="space-y-2">
        <div className="flex justify-between items-center text-[11px] font-black text-neutral-500 uppercase tracking-wider border-b border-[#EEECE9] pb-1 pt-3">
          <div className="flex items-center gap-2">
            <span>{sec.title}</span>
          </div>
          <span className="font-mono font-bold text-neutral-800">{formatZAR(total)}</span>
        </div>

        {/* FinFix Debt Consolidation High-Impact Ad Banner */}
        {sectionKey === 'debt' && renderFinFixAd()}

        {/* Envestpro Financial Planning Ad Banner */}
        {(sectionKey === 'financial_planning' || sectionKey === 'savings') && renderEnvestproAd()}

        {/* List of items */}
        <div className="space-y-1">
          {secItems.map((item) => (
            <div
              key={item.id}
              className="group flex justify-between items-center bg-[#F8F6F3] hover:bg-[#F3EFE9] rounded-lg px-2.5 py-1.5 text-xs transition-all border border-[#EEECE9]/40"
            >
              {editingItemId === item.id ? (
                /* Edit inputs */
                <div className="flex gap-2 w-full items-center">
                  <input
                    type="text"
                    value={editLabel}
                    onChange={e => setEditLabel(e.target.value)}
                    className="px-2 py-1 border border-[#E5E1DA] rounded bg-white text-xs w-1/2 focus:outline-none"
                    placeholder="Label"
                  />
                  <input
                    type="number"
                    value={editAmount}
                    onChange={e => setEditAmount(e.target.value)}
                    className="px-2 py-1 border border-[#E5E1DA] rounded font-mono bg-white text-xs w-1/4 focus:outline-none"
                    placeholder="Amount"
                  />
                  <button
                    onClick={() => handleSaveEdit(item.id)}
                    className="p-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded cursor-pointer"
                  >
                    <Check className="h-3 w-3" />
                  </button>
                  <button
                    onClick={() => setEditingItemId(null)}
                    className="p-1 bg-white border border-[#E5E1DA] text-neutral-400 rounded cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                /* Row view */
                <>
                  <div className={`flex items-center space-x-2 transition-all ${item.active === false ? 'opacity-40 line-through text-neutral-400' : ''}`}>
                    {item.flagged && <Flag className="h-3.5 w-3.5 text-amber-500 fill-amber-500 mr-0.5 animate-pulse" />}
                    <span className="font-medium text-neutral-800">{item.label}</span>
                    <span className="text-[8px] font-bold px-1 py-0.25 bg-white border border-neutral-200 text-neutral-400 rounded uppercase font-mono">
                      {item.tag}
                    </span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className={`font-bold text-neutral-800 font-mono ${item.active === false ? 'opacity-40 line-through text-neutral-400' : ''}`}>{formatZAR(item.amount)}</span>
                    <div className="opacity-0 group-hover:opacity-100 flex gap-1.5 transition-opacity items-center">
                      <button
                        onClick={() => handleToggleFlag(item.id)}
                        className={`p-0.5 hover:text-amber-500 cursor-pointer ${item.flagged ? 'text-amber-500' : 'text-neutral-400'}`}
                        title={item.flagged ? "Unflag Expense" : "Flag Expense"}
                      >
                        <Flag className={`h-3.5 w-3.5 ${item.flagged ? 'fill-amber-500' : ''}`} />
                      </button>
                      <button
                        onClick={() => handleToggleActive(item.id)}
                        className={`p-0.5 hover:text-emerald-600 cursor-pointer ${item.active === false ? 'text-rose-500' : 'text-neutral-400'}`}
                        title={item.active === false ? "Enable Line Item" : "Disable Line Item (Exclude from budget)"}
                      >
                        {item.active === false ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        onClick={() => startEditing(item)}
                        className="p-0.5 text-neutral-400 hover:text-emerald-600 cursor-pointer"
                        title="Edit Item"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteItem(item.id)}
                        className="p-0.5 text-neutral-400 hover:text-rose-600 cursor-pointer"
                        title="Delete Item"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>

        {/* Add Item form */}
        {isAdding ? (
          <div className="bg-[#F8F6F3]/50 border border-dashed border-emerald-300 rounded-xl p-3 space-y-2 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder={placeholderText}
                value={form.label}
                onChange={e => setNewItemForm(prev => ({
                  ...prev,
                  [sec.id]: { ...form, label: e.target.value }
                }))}
                className="px-2 py-1.5 border border-[#E5E1DA] rounded bg-white text-xs focus:outline-none"
              />
              <input
                type="number"
                placeholder="Amount (R)"
                value={form.amount}
                onChange={e => setNewItemForm(prev => ({
                  ...prev,
                  [sec.id]: { ...form, amount: e.target.value }
                }))}
                className="px-2 py-1.5 border border-[#E5E1DA] rounded bg-white text-xs font-mono focus:outline-none"
              />
            </div>
            <div className="flex justify-between items-center">
              <select
                value={form.tag}
                onChange={e => setNewItemForm(prev => ({
                  ...prev,
                  [sec.id]: { ...form, tag: e.target.value }
                }))}
                className="px-1 py-1 border border-[#E5E1DA] rounded text-xs bg-white text-neutral-600 focus:outline-none"
              >
                <option value="Planned">Planned</option>
                <option value="Actual">Actual</option>
                <option value="Fixed">Fixed</option>
                <option value="Variable">Variable</option>
              </select>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setOpenAddForms(prev => ({ ...prev, [sec.id]: false }))}
                  className="px-2.5 py-1 text-xs text-neutral-500 hover:text-neutral-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleAddItem(sec.id)}
                  className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-semibold cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setOpenAddForms(prev => ({ ...prev, [sec.id]: true }))}
            className="w-full py-1 border border-dashed border-emerald-600/20 hover:border-emerald-500/50 text-emerald-700/80 hover:text-emerald-700 text-[10px] font-bold rounded-lg bg-emerald-50/5 hover:bg-emerald-50/10 transition-all flex items-center justify-center gap-1 cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            <span>{customLabel}</span>
          </button>
        )}
      </div>
    );
  };

  // Calculations
  const revenueSec = getSec('revenue');
  const revenueItems = revenueSec ? items.filter(i => i.sectionId === revenueSec.id) : [];
  const totalRevenue = revenueItems.filter(i => i.active !== false).reduce((sum, i) => sum + i.amount, 0);

  const costOfSalesSec = getSec('cost_of_sales');
  const costOfSalesItems = costOfSalesSec ? items.filter(i => i.sectionId === costOfSalesSec.id) : [];
  const totalCostOfSales = costOfSalesItems.filter(i => i.active !== false).reduce((sum, i) => sum + Math.abs(i.amount), 0);

  const operatingSec = getSec('operating');
  const operatingItems = operatingSec ? items.filter(i => i.sectionId === operatingSec.id) : [];
  const totalOperating = operatingItems.filter(i => i.active !== false).reduce((sum, i) => sum + Math.abs(i.amount), 0);

  const taxSec = getSec('tax');
  const taxItems = taxSec ? items.filter(i => i.sectionId === taxSec.id) : [];
  const totalTax = taxItems.filter(i => i.active !== false).reduce((sum, i) => sum + Math.abs(i.amount), 0);

  const capitalSec = getSec('capital');
  const capitalItems = capitalSec ? items.filter(i => i.sectionId === capitalSec.id) : [];
  const totalCapital = capitalItems.filter(i => i.active !== false).reduce((sum, i) => sum + Math.abs(i.amount), 0);

  const totalBusinessExpenses = totalOperating + totalCostOfSales + totalCapital + totalTax;

  const payrollSec = getSec('payroll');
  const payrollItems = payrollSec ? items.filter(i => i.sectionId === payrollSec.id) : [];
  const totalCostToCompany = payrollItems
    .filter(i => i.active !== false && !i.label.toLowerCase().includes('paye'))
    .reduce((sum, i) => sum + Math.abs(i.amount), 0);

  const businessRetained = totalRevenue - totalBusinessExpenses - totalCostToCompany;

  const drawSec = getSec('draw');
  const drawItems = drawSec ? items.filter(i => i.sectionId === drawSec.id) : [];
  const totalDraw = drawItems.filter(i => i.active !== false).reduce((sum, i) => sum + Math.abs(i.amount), 0);

  const unallocatedStaysInBiz = businessRetained - totalDraw;

  // Personal Calculations
  const takeHomeSec = getSec('take_home');
  const takeHomeItems = takeHomeSec ? items.filter(i => i.sectionId === takeHomeSec.id) : [];
  
  let grossSalary = 0;
  let personalDeductions = 0;
  takeHomeItems.forEach(item => {
    if (item.active === false) return;
    const isDeduction = item.label.toLowerCase().includes('less') || 
                        item.label.toLowerCase().includes('paye') || 
                        item.label.toLowerCase().includes('uif') || 
                        item.amount < 0;
    const absAmt = Math.abs(item.amount);
    if (isDeduction) {
      personalDeductions += absAmt;
    } else {
      grossSalary += absAmt;
    }
  });
  const netTakeHome = grossSalary - personalDeductions;

  const titheAmount = netTakeHome * (tithePercent / 100);

  const fixedDebitSec = getSec('fixed_debit');
  const fixedDebitItems = fixedDebitSec ? items.filter(i => i.sectionId === fixedDebitSec.id) : [];
  const totalFixedDebit = fixedDebitItems.filter(i => i.active !== false).reduce((sum, i) => sum + i.amount, 0);

  const debtSec = getSec('debt');
  const debtItems = debtSec ? items.filter(i => i.sectionId === debtSec.id) : [];
  const totalDebt = debtItems.filter(i => i.active !== false).reduce((sum, i) => sum + i.amount, 0);

  const totalFixedObligations = totalFixedDebit + totalDebt;

  const livingSec = getSec('living');
  const livingItems = livingSec ? items.filter(i => i.sectionId === livingSec.id) : [];
  const totalLiving = livingItems.filter(i => i.active !== false).reduce((sum, i) => sum + i.amount, 0);

  const personalSec = getSec('personal');
  const personalItems = personalSec ? items.filter(i => i.sectionId === personalSec.id) : [];
  const totalPersonal = personalItems.filter(i => i.active !== false).reduce((sum, i) => sum + i.amount, 0);

  const savingsSec = getSec('savings');
  const savingsItems = savingsSec ? items.filter(i => i.sectionId === savingsSec.id) : [];
  const totalSavings = savingsItems.filter(i => i.active !== false).reduce((sum, i) => sum + i.amount, 0);

  const totalLivingBudget = totalLiving + totalPersonal + totalSavings;

  const givingSec = getSec('giving');
  const givingItems = givingSec ? items.filter(i => i.sectionId === givingSec.id) : [];
  const totalGiving = givingItems.filter(i => i.active !== false).reduce((sum, i) => sum + i.amount, 0);

  const trulyDisposableCash = netTakeHome - titheAmount - totalFixedObligations - totalLivingBudget;

  const freeCashTakeHome = netTakeHome - titheAmount - totalFixedObligations - totalLivingBudget;

  const combinedDirectorLoan = 
    items
      .filter(i => i.active !== false && (i.label.toLowerCase().includes('director loan') || i.label.toLowerCase().includes('loan repayment')))
      .reduce((sum, i) => sum + i.amount, 0);

  // Debt Risk Assessment Calculations
  const activeDebtItems = debtItems.filter(i => i.active !== false);
  const incomeForDti = netTakeHome > 0 ? netTakeHome : (totalRevenue > 0 ? totalRevenue : 0);
  const dtiRatio = incomeForDti > 0 ? Math.round((totalDebt / incomeForDti) * 100) : (totalDebt > 0 ? 100 : 0);

  let riskLevel: 'Low' | 'Moderate' | 'High' = 'Low';
  let badgeColor = 'bg-emerald-100 text-emerald-800 border-emerald-200';
  let riskTitle = `Low Debt Risk (${dtiRatio}%)`;
  let riskText = `Your monthly debt obligations account for ${dtiRatio}% of your net income (${formatZAR(totalDebt)} / month). Your repayments are in a healthy range.`;
  let needConsolidation = false;
  let estSavings = 0;

  if (totalDebt === 0) {
    riskTitle = 'Low Debt Risk (0%)';
    riskText = 'You currently have no active debt or loan repayments recorded in this budget.';
  } else if (dtiRatio >= 40) {
    riskLevel = 'High';
    badgeColor = 'bg-rose-100 text-rose-800 border-rose-200';
    riskTitle = `High Debt Risk (${dtiRatio}%)`;
    riskText = `Critical debt burden: ${dtiRatio}% of your monthly net income goes directly to servicing debt (${formatZAR(totalDebt)} per month).`;
    needConsolidation = true;
    estSavings = Math.round(totalDebt * 0.35);
  } else if (dtiRatio >= 20) {
    riskLevel = 'Moderate';
    badgeColor = 'bg-amber-100 text-amber-800 border-amber-200';
    riskTitle = `Moderate Debt Risk (${dtiRatio}%)`;
    riskText = `Debt repayments consume ${dtiRatio}% of your monthly income across ${activeDebtItems.length} account${activeDebtItems.length > 1 ? 's' : ''} (${formatZAR(totalDebt)} per month).`;
    needConsolidation = true;
    estSavings = Math.round(totalDebt * 0.25);
  }

  // Calculate Auto Debt Risk Score out of 10
  let autoRiskScoreNum = 1.0;
  if (totalDebt > 0) {
    if (dtiRatio >= 50) {
      autoRiskScoreNum = Math.min(10.0, Math.round((7.0 + (dtiRatio - 50) * 0.06) * 10) / 10);
    } else if (dtiRatio >= 20) {
      autoRiskScoreNum = Math.round((4.0 + (dtiRatio - 20) * 0.09) * 10) / 10;
    } else {
      autoRiskScoreNum = Math.max(1.5, Math.round((1.5 + dtiRatio * 0.12) * 10) / 10);
    }
  }
  const autoRiskScoreStr = autoRiskScoreNum.toFixed(1);

  const renderFinFixAd = () => {
    return (
      <div className="my-3 overflow-hidden rounded-xl border border-[#00E0C6]/30 shadow-md relative bg-[#0F2027] text-white">
        {/* Background Hero Image with Moody Overlay */}
        <div className="absolute inset-0 z-0 overflow-hidden">
          <img
            src={finfixHeroImg}
            alt="FinFix Debt Free Life"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center filter brightness-40"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0D1B22]/95 via-[#112730]/90 to-[#16333F]/85" />
        </div>

        {/* Clean Inline Container Content */}
        <div className="relative z-10 p-5 grid grid-cols-1 md:grid-cols-3 items-center gap-4 sm:gap-6">
          {/* 2/3 Section: Logo + H1 + H2/Subheadline */}
          <div className="md:col-span-2 space-y-2">
            <div className="flex items-center gap-3">
              <img
                src={finfixLogoPng}
                alt="FinFix Group"
                referrerPolicy="no-referrer"
                className="h-9 sm:h-11 w-auto object-contain filter drop-shadow-[0_2px_10px_rgba(0,0,0,0.5)]"
              />
            </div>

            <div className="space-y-1">
              <h4 className="text-xl sm:text-2xl font-extrabold text-white leading-tight tracking-tight">
                Let's help you live<br />
                <span className="text-[#00E0C6]">a debt-free life</span>
              </h4>
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed font-medium">
                Get peace of mind and lower your monthly repayments with expert debt consolidation.
              </p>
            </div>
          </div>

          {/* 1/3 Section: User Risk Score + CTA Button */}
          <div className="md:col-span-1 flex flex-col items-center justify-center gap-2.5 pt-3 md:pt-0 border-t md:border-t-0 border-white/10">
            {/* User Risk Score Badge */}
            <div className={`w-full sm:w-auto px-4 py-2 rounded-xl border text-center backdrop-blur-md flex flex-col items-center justify-center gap-0.5 ${
              riskLevel === 'High' ? 'border-rose-500/50 bg-rose-950/70 text-rose-300' :
              riskLevel === 'Moderate' ? 'border-[#F5A623]/50 bg-amber-950/70 text-[#F5A623]' :
              'border-emerald-500/50 bg-emerald-950/70 text-emerald-300'
            }`}>
              <span className="text-base font-mono font-bold uppercase tracking-wider text-slate-300">
                Auto Risk Score:
              </span>
              <div className="text-xl sm:text-2xl font-black font-mono leading-none pt-0.5">
                {autoRiskScoreStr} <span className="text-xs text-slate-400 font-normal">/ 10</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setLeadPhone(user?.phone || '');
                setLeadFirstName(user?.firstName || user?.name?.split(' ')[0] || '');
                setLeadSurname(user?.lastName || user?.name?.split(' ').slice(1).join(' ') || '');
                setLeadCity(user?.city || '');
                setLeadEmail(user?.email || '');
                setLeadSent(false);
                setLeadError(null);
                setShowDebtRiskModal(true);
              }}
              className="w-full sm:w-auto px-6 py-2.5 bg-gradient-to-r from-[#159B96] to-[#00E0C6] hover:from-[#00E0C6] hover:to-[#159B96] text-[#0D1B22] font-black text-xs rounded-lg shadow-sm transition-all transform active:scale-95 cursor-pointer flex items-center justify-center gap-2 uppercase tracking-wider whitespace-nowrap"
            >
              <span>Learn More</span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  const handleSendLeadInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    setLeadError(null);

    if (!leadFirstName.trim()) {
      setLeadError('Please enter your first name');
      return;
    }
    if (!leadSurname.trim()) {
      setLeadError('Please enter your surname');
      return;
    }
    if (!leadCity.trim()) {
      setLeadError('Please enter your city');
      return;
    }
    if (!leadPhone || !leadPhone.trim()) {
      setLeadError('Please enter a valid phone number');
      return;
    }

    setSubmittingLead(true);
    try {
      const res = await fetch('/api/debt-consolidation-lead', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeader()
        },
        body: JSON.stringify({
          firstName: leadFirstName.trim(),
          surname: leadSurname.trim(),
          name: `${leadFirstName.trim()} ${leadSurname.trim()}`.trim(),
          city: leadCity.trim(),
          phone: leadPhone.trim(),
          email: leadEmail.trim(),
          preferredTime: leadTime,
          totalDebt,
          dtiRatio,
          notes: leadNotes.trim(),
          budgetId
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit request');
      }

      setLeadSent(true);
    } catch (err: any) {
      setLeadError(err.message || 'An error occurred while sending your info');
    } finally {
      setSubmittingLead(false);
    }
  };

  const renderEnvestproAd = () => {
    return (
      <div className="my-3 overflow-hidden rounded-xl border border-[#E0A458]/30 shadow-md relative bg-[#1B2A52] text-white">
        {/* Decorative Subtle Radial Accent */}
        <div className="absolute -right-12 -top-12 w-48 h-48 bg-[#E0A458]/10 rounded-full blur-2xl pointer-events-none" />

        {/* Clean Inline Container Content */}
        <div className="relative z-10 p-5 grid grid-cols-1 md:grid-cols-3 items-center gap-4 sm:gap-6">
          {/* 2/3 Section: Logo + H1 + H2/Subheadline */}
          <div className="md:col-span-2 space-y-2">
            <div className="flex items-center gap-3">
              <img
                src={envestproInvertedLogo}
                alt="Envestpro Financial Services"
                className="h-9 sm:h-11 w-auto object-contain"
              />
            </div>

            <div className="space-y-1">
              <h4 className="text-xl sm:text-2xl font-extrabold text-white leading-snug tracking-tight">
                Personalised <span className="text-[#E0A458]">Financial Planning</span> & Cover
              </h4>
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed font-medium">
                Expert advice for savings, medical aid, gap cover, and life protection tailored to your family goals.
              </p>
            </div>
          </div>

          {/* 1/3 Section: CTA Button */}
          <div className="md:col-span-1 flex flex-col items-stretch sm:items-center md:items-end justify-center gap-2.5 pt-3 md:pt-0 border-t md:border-t-0 border-white/10">
            <button
              type="button"
              onClick={() => {
                setEnvestproFirstName(user?.firstName || user?.name?.split(' ')[0] || '');
                setEnvestproSurname(user?.lastName || user?.name?.split(' ').slice(1).join(' ') || '');
                setEnvestproCity(user?.city || '');
                setEnvestproPhone(user?.phone || '');
                setEnvestproEmail(user?.email || '');
                setEnvestproSent(false);
                setEnvestproError(null);
                setShowEnvestproModal(true);
              }}
              className="w-full sm:w-auto px-6 py-2.5 bg-[#E0A458] hover:bg-[#d09347] text-[#1B2A52] font-black text-xs rounded-lg shadow-sm transition-all transform active:scale-95 cursor-pointer flex items-center justify-center gap-2 uppercase tracking-wider whitespace-nowrap"
            >
              <span>Learn More</span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  const handleEnvestproSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnvestproError(null);

    if (!envestproFirstName.trim()) {
      setEnvestproError('Please enter your first name');
      return;
    }
    if (!envestproSurname.trim()) {
      setEnvestproError('Please enter your surname');
      return;
    }
    if (!envestproCity.trim()) {
      setEnvestproError('Please enter your city');
      return;
    }
    if (!envestproPhone || !envestproPhone.trim()) {
      setEnvestproError('Please enter a valid phone number');
      return;
    }
    if (!envestproConsent) {
      setEnvestproError('Please consent to allow Envestpro to contact you');
      return;
    }

    setEnvestproSubmitting(true);
    try {
      const res = await fetch('/api/envestpro-lead', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeader()
        },
        body: JSON.stringify({
          firstName: envestproFirstName.trim(),
          surname: envestproSurname.trim(),
          name: `${envestproFirstName.trim()} ${envestproSurname.trim()}`.trim(),
          city: envestproCity.trim(),
          phone: envestproPhone.trim(),
          email: envestproEmail.trim(),
          services: envestproServices,
          preferredTime: envestproTime,
          notes: envestproNotes.trim(),
          budgetId: budget?.id
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit request');
      }

      setEnvestproSent(true);
    } catch (err: any) {
      setEnvestproError(err.message || 'An error occurred while sending your info');
    } finally {
      setEnvestproSubmitting(false);
    }
  };

  const handleExportJSON = () => {
    if (!budget) return;
    const exportData = {
      version: "1.0",
      type: "budget_bro_export",
      budget: {
        name: budget.name,
        budgetType: budget.budgetType,
        month: budget.month,
        year: budget.year
      },
      sections: sections.map(sec => ({
        title: sec.title,
        sortOrder: sec.sortOrder,
        items: items
          .filter(i => i.sectionId === sec.id)
          .map(i => ({
            label: i.label,
            amount: i.amount,
            tag: i.tag,
            category: i.category,
            sortOrder: i.sortOrder
          }))
      }))
    };

    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(exportData, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `${budget.name.replace(/\s+/g, '_')}_export.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleDownloadPDF = () => {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const isCombined = budget.budgetType === 'combined';
    const monthYear = `${budget.month} ${budget.year}`;

    // Color definitions
    const cDark = [26, 26, 26]; // #1A1A1A
    const cMuted = [100, 116, 139]; // #64748B
    const cGreen = [16, 122, 87]; // #107A57
    const cRed = [225, 29, 72]; // #E11D48
    const cBgLight = [248, 246, 243]; // #F8F6F3
    const cBorder = [229, 225, 218]; // #E5E1DA

    let y = 15;

    const drawHeader = (title: string, subtitle: string, rightText: string) => {
      doc.setFillColor(255, 255, 255);
      
      // Title
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.setTextColor(cDark[0], cDark[1], cDark[2]);
      doc.text(title, 15, y + 5);

      // Subtitle
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(cMuted[0], cMuted[1], cMuted[2]);
      doc.text(subtitle, 15, y + 11);

      // Right-aligned custom name / info
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(cGreen[0], cGreen[1], cGreen[2]);
      doc.text(rightText, 195, y + 5, { align: 'right' });

      // Horizontal divider
      doc.setDrawColor(cBorder[0], cBorder[1], cBorder[2]);
      doc.setLineWidth(0.5);
      doc.line(15, y + 15, 195, y + 15);

      y += 22;
    };

    const drawSectionTitle = (title: string, amount?: number) => {
      // Prevent overflow
      if (y > 260) {
        doc.addPage();
        y = 20;
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(cDark[0], cDark[1], cDark[2]);
      doc.text(title.toUpperCase(), 15, y);

      if (amount !== undefined) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(cDark[0], cDark[1], cDark[2]);
        doc.text(formatZAR(amount), 195, y, { align: 'right' });
      }

      // Draw bottom line
      doc.setDrawColor(cDark[0], cDark[1], cDark[2]);
      doc.setLineWidth(0.3);
      doc.line(15, y + 2, 195, y + 2);

      y += 8;
    };

    const drawSubSectionTitle = (title: string, amount?: number) => {
      // Prevent overflow
      if (y > 265) {
        doc.addPage();
        y = 20;
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(cMuted[0], cMuted[1], cMuted[2]);
      doc.text(title.toUpperCase(), 15, y);

      if (amount !== undefined) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(cDark[0], cDark[1], cDark[2]);
        doc.text(formatZAR(amount), 195, y, { align: 'right' });
      }

      doc.setDrawColor(cBorder[0], cBorder[1], cBorder[2]);
      doc.setLineWidth(0.2);
      doc.line(15, y + 1.5, 195, y + 1.5);

      y += 6;
    };

    const drawItemRow = (label: string, tag: string, amount: number) => {
      // Check page overflow
      if (y > 275) {
        doc.addPage();
        y = 20;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(cMuted[0], cMuted[1], cMuted[2]);
        doc.text(`${budget.name} - Continued`, 15, y);
        doc.line(15, y + 2, 195, y + 2);
        y += 8;
      }

      // Background card
      doc.setFillColor(cBgLight[0], cBgLight[1], cBgLight[2]);
      doc.roundedRect(15, y - 4, 180, 6, 1, 1, 'F');

      // Label
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(cDark[0], cDark[1], cDark[2]);
      doc.text(label, 17, y);

      // Tag
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(cMuted[0], cMuted[1], cMuted[2]);
      doc.text(`[${tag}]`, 120, y);

      // Amount
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(cDark[0], cDark[1], cDark[2]);
      doc.text(formatZAR(amount), 193, y, { align: 'right' });

      y += 7.5;
    };

    const drawSummaryBox = (label: string, amount: number, isPositive = true) => {
      if (y > 265) {
        doc.addPage();
        y = 20;
      }

      doc.setFillColor(cBgLight[0], cBgLight[1], cBgLight[2]);
      doc.roundedRect(15, y - 4, 180, 8, 1.5, 1.5, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(cDark[0], cDark[1], cDark[2]);
      doc.text(label, 18, y + 1.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(isPositive ? cGreen[0] : cRed[0], isPositive ? cGreen[1] : cRed[1], isPositive ? cGreen[2] : cRed[2]);
      doc.text(formatZAR(amount), 192, y + 1.5, { align: 'right' });

      y += 11;
    };

    // PAGE 1: Business Account (if combined) or Single Budget
    if (isCombined) {
      // Filter out active items for each category
      const activeRevenueItems = revenueItems.filter(i => i.active !== false);
      const activeCostOfSalesItems = costOfSalesItems.filter(i => i.active !== false);
      const activeOperatingItems = operatingItems.filter(i => i.active !== false);
      const activeCapitalItems = capitalItems.filter(i => i.active !== false);
      const activePayrollItems = payrollItems.filter(i => i.active !== false);
      const activeDrawItems = drawItems.filter(i => i.active !== false);

      const activeTakeHomeItems = takeHomeItems.filter(i => i.active !== false);
      const activeFixedDebitItems = fixedDebitItems.filter(i => i.active !== false);
      const activeDebtItems = debtItems.filter(i => i.active !== false);
      const activeLivingItems = livingItems.filter(i => i.active !== false);
      const activePersonalItems = personalItems.filter(i => i.active !== false);
      const activeSavingsItems = savingsItems.filter(i => i.active !== false);

      // Programmatically estimate heights to determine if it fits on a single page
      let y1_est = 35;
      y1_est += 6 + (activeRevenueItems.length > 0 ? activeRevenueItems.length : 1) * 5.5 + 3; // Revenue
      y1_est += 6; // Expenses title
      if (activeCostOfSalesItems.length > 0) y1_est += 5 + activeCostOfSalesItems.length * 5.5 + 1.5;
      if (activeOperatingItems.length > 0) y1_est += 5 + activeOperatingItems.length * 5.5 + 1.5;
      if (activeCapitalItems.length > 0) y1_est += 5 + activeCapitalItems.length * 5.5 + 1.5;
      y1_est += 8 + 3; // Expenses summary box & gap
      y1_est += 6 + (activePayrollItems.length > 0 ? activePayrollItems.length : 1) * 5.5 + 3; // Director Compensation
      if (activeDrawItems.length > 0) y1_est += 5 + activeDrawItems.length * 5.5 + 3; // Draw
      y1_est += 23; // Business summary box

      let y2_est = 35;
      y2_est += 6 + (activeTakeHomeItems.length > 0 ? activeTakeHomeItems.length : 1) * 5.5 + 5.5 + 3; // Take home & Tithe
      y2_est += 6; // Fixed Obligations title
      if (activeFixedDebitItems.length > 0) y2_est += 5 + activeFixedDebitItems.length * 5.5 + 1.5;
      if (activeDebtItems.length > 0) y2_est += 5 + activeDebtItems.length * 5.5 + 1.5;
      y2_est += 8 + 3; // Fixed summary box & gap
      y2_est += 6; // Living budget title
      if (activeLivingItems.length > 0) y2_est += 5 + activeLivingItems.length * 5.5 + 1.5;
      if (activePersonalItems.length > 0) y2_est += 5 + activePersonalItems.length * 5.5 + 1.5;
      if (activeSavingsItems.length > 0) y2_est += 5 + activeSavingsItems.length * 5.5 + 1.5;
      y2_est += 8 + 3; // Living summary box & gap
      y2_est += 23; // Personal summary box

      const fitsOnOnePage = Math.max(y1_est, y2_est) <= 265;

      if (fitsOnOnePage) {
        // RENDER SIDE-BY-SIDE COMPACT COLUMNS ON ONE PAGE
        drawHeader(`Combined Financial Statement`, monthYear, `${businessName} / ${personalName}`);

        let y1 = 35;
        let y2 = 35;

        const colW = 90;
        const col1X = 12;
        const col2X = 108;

        const drawColSectionTitle = (colX: number, title: string, amount?: number, curY: number = 35) => {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.5);
          doc.setTextColor(cDark[0], cDark[1], cDark[2]);
          doc.text(title.toUpperCase(), colX, curY);

          if (amount !== undefined) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.5);
            doc.setTextColor(cDark[0], cDark[1], cDark[2]);
            doc.text(formatZAR(amount), colX + colW, curY, { align: 'right' });
          }

          doc.setDrawColor(cDark[0], cDark[1], cDark[2]);
          doc.setLineWidth(0.3);
          doc.line(colX, curY + 1.5, colX + colW, curY + 1.5);

          return curY + 6;
        };

        const drawColSubSectionTitle = (colX: number, title: string, amount?: number, curY: number = 35) => {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.5);
          doc.setTextColor(cMuted[0], cMuted[1], cMuted[2]);
          doc.text(title.toUpperCase(), colX, curY);

          if (amount !== undefined) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7.5);
            doc.setTextColor(cDark[0], cDark[1], cDark[2]);
            doc.text(formatZAR(amount), colX + colW, curY, { align: 'right' });
          }

          doc.setDrawColor(cBorder[0], cBorder[1], cBorder[2]);
          doc.setLineWidth(0.2);
          doc.line(colX, curY + 1, colX + colW, curY + 1);

          return curY + 5;
        };

        const drawColItemRow = (colX: number, label: string, tag: string, amount: number, curY: number = 35) => {
          doc.setFillColor(cBgLight[0], cBgLight[1], cBgLight[2]);
          doc.roundedRect(colX, curY - 3.5, colW, 4.5, 0.5, 0.5, 'F');

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.5);
          doc.setTextColor(cDark[0], cDark[1], cDark[2]);
          let truncatedLabel = label;
          if (label.length > 25) {
            truncatedLabel = label.substring(0, 23) + '...';
          }
          doc.text(truncatedLabel, colX + 1.5, curY);

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(5.5);
          doc.setTextColor(cMuted[0], cMuted[1], cMuted[2]);
          doc.text(`[${tag}]`, colX + colW - 30, curY);

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.5);
          doc.setTextColor(cDark[0], cDark[1], cDark[2]);
          doc.text(formatZAR(amount), colX + colW - 1.5, curY, { align: 'right' });

          return curY + 5.5;
        };

        const drawColSummaryBox = (colX: number, label: string, amount: number, isPositive = true, curY: number = 35) => {
          doc.setFillColor(cBgLight[0], cBgLight[1], cBgLight[2]);
          doc.roundedRect(colX, curY - 4, colW, 6.5, 1, 1, 'F');

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8);
          doc.setTextColor(cDark[0], cDark[1], cDark[2]);
          doc.text(label, colX + 2, curY + 0.5);

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8);
          doc.setTextColor(isPositive ? cGreen[0] : cRed[0], isPositive ? cGreen[1] : cRed[1], isPositive ? cGreen[2] : cRed[2]);
          doc.text(formatZAR(amount), colX + colW - 2, curY + 0.5, { align: 'right' });

          return curY + 8;
        };

        // COLUMN 1: BUSINESS
        y1 = drawColSectionTitle(col1X, 'Monthly Business Revenue', totalRevenue, y1);
        if (activeRevenueItems.length > 0) {
          activeRevenueItems.forEach(item => {
            y1 = drawColItemRow(col1X, item.label, item.tag, item.amount, y1);
          });
        } else {
          y1 = drawColItemRow(col1X, 'No revenue streams defined', 'None', 0, y1);
        }
        y1 += 3;

        y1 = drawColSectionTitle(col1X, 'Business Expenses', totalBusinessExpenses, y1);
        if (activeCostOfSalesItems.length > 0) {
          y1 = drawColSubSectionTitle(col1X, 'Cost of Sales', totalCostOfSales, y1);
          activeCostOfSalesItems.forEach(item => {
            y1 = drawColItemRow(col1X, item.label, item.tag, item.amount, y1);
          });
          y1 += 1.5;
        }
        if (activeOperatingItems.length > 0) {
          y1 = drawColSubSectionTitle(col1X, 'Operating Expenses', totalOperating, y1);
          activeOperatingItems.forEach(item => {
            y1 = drawColItemRow(col1X, item.label, item.tag, item.amount, y1);
          });
          y1 += 1.5;
        }
        if (activeCapitalItems.length > 0) {
          y1 = drawColSubSectionTitle(col1X, 'Capital Expenditure', totalCapital, y1);
          activeCapitalItems.forEach(item => {
            y1 = drawColItemRow(col1X, item.label, item.tag, item.amount, y1);
          });
          y1 += 1.5;
        }
        y1 = drawColSummaryBox(col1X, 'Total Business Expenses', totalBusinessExpenses, false, y1);
        y1 += 3;

        y1 = drawColSectionTitle(col1X, 'Director Compensation', totalCostToCompany, y1);
        if (activePayrollItems.length > 0) {
          activePayrollItems.forEach(item => {
            y1 = drawColItemRow(col1X, item.label, item.tag, item.amount, y1);
          });
        } else {
          y1 = drawColItemRow(col1X, 'No director salaries defined', 'None', 0, y1);
        }
        y1 += 3;

        if (activeDrawItems.length > 0) {
          y1 = drawColSubSectionTitle(col1X, 'Owner Draw / Dividends', totalDraw, y1);
          activeDrawItems.forEach(item => {
            y1 = drawColItemRow(col1X, item.label, item.tag, item.amount, y1);
          });
          y1 += 3;
        }

        doc.setFillColor(240, 253, 244);
        doc.setDrawColor(187, 247, 208);
        doc.roundedRect(col1X, y1, colW, 23, 2, 2, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(cGreen[0], cGreen[1], cGreen[2]);
        doc.text('BUSINESS ACCOUNT SUMMARY', col1X + 3, y1 + 5);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(cDark[0], cDark[1], cDark[2]);
        doc.text(`Total Cost to Company: ${formatZAR(totalCostToCompany)}`, col1X + 3, y1 + 10);
        doc.text(`Business Retained: ${formatZAR(businessRetained)}`, col1X + 3, y1 + 14);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(cDark[0], cDark[1], cDark[2]);
        doc.text(`Stays in Business: ${formatZAR(unallocatedStaysInBiz)}`, col1X + 3, y1 + 19);

        // COLUMN 2: PERSONAL
        y2 = drawColSectionTitle(col2X, 'Net Take-Home Pay', netTakeHome, y2);
        if (activeTakeHomeItems.length > 0) {
          activeTakeHomeItems.forEach(item => {
            y2 = drawColItemRow(col2X, item.label, item.tag, item.amount, y2);
          });
        } else {
          y2 = drawColItemRow(col2X, 'No salary/income draws defined', 'None', 0, y2);
        }
        
        y2 += 1.5;
        y2 = drawColItemRow(col2X, `Tithe Allocation (${tithePercent}%)`, 'Tithe', -titheAmount, y2);
        y2 += 3;

        y2 = drawColSectionTitle(col2X, 'Fixed Obligations', totalFixedObligations, y2);
        if (activeFixedDebitItems.length > 0) {
          y2 = drawColSubSectionTitle(col2X, 'Debit Orders', totalFixedDebit, y2);
          activeFixedDebitItems.forEach(item => {
            y2 = drawColItemRow(col2X, item.label, item.tag, item.amount, y2);
          });
          y2 += 1.5;
        }
        if (activeDebtItems.length > 0) {
          y2 = drawColSubSectionTitle(col2X, 'Debt / Loan Repayments', totalDebt, y2);
          activeDebtItems.forEach(item => {
            y2 = drawColItemRow(col2X, item.label, item.tag, item.amount, y2);
          });
          y2 += 1.5;
        }
        y2 = drawColSummaryBox(col2X, 'Total Fixed Obligations', totalFixedObligations, false, y2);
        y2 += 3;

        y2 = drawColSectionTitle(col2X, 'Monthly Living Budget', totalLivingBudget, y2);
        if (activeLivingItems.length > 0) {
          y2 = drawColSubSectionTitle(col2X, 'Living Expenses', totalLiving, y2);
          activeLivingItems.forEach(item => {
            y2 = drawColItemRow(col2X, item.label, item.tag, item.amount, y2);
          });
          y2 += 1.5;
        }
        if (activePersonalItems.length > 0) {
          y2 = drawColSubSectionTitle(col2X, 'Personal / Lifestyle', totalPersonal, y2);
          activePersonalItems.forEach(item => {
            y2 = drawColItemRow(col2X, item.label, item.tag, item.amount, y2);
          });
          y2 += 1.5;
        }
        if (activeSavingsItems.length > 0) {
          y2 = drawColSubSectionTitle(col2X, 'Savings & Investments', totalSavings, y2);
          activeSavingsItems.forEach(item => {
            y2 = drawColItemRow(col2X, item.label, item.tag, item.amount, y2);
          });
          y2 += 1.5;
        }
        y2 = drawColSummaryBox(col2X, 'Total Living Budget', totalLivingBudget, false, y2);
        y2 += 3;

        doc.setFillColor(240, 253, 244);
        doc.setDrawColor(187, 247, 208);
        doc.roundedRect(col2X, y2, colW, 23, 2, 2, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(cGreen[0], cGreen[1], cGreen[2]);
        doc.text('FREE CASH STATEMENT (Personal)', col2X + 3, y2 + 5);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(cDark[0], cDark[1], cDark[2]);
        doc.text(`Combined Director Loan Repay: ${formatZAR(combinedDirectorLoan)}`, col2X + 3, y2 + 10);
        doc.text(`Disposable (after tithe): ${formatZAR(trulyDisposableCash)}`, col2X + 3, y2 + 14);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(freeCashTakeHome >= 0 ? cGreen[0] : cRed[0], freeCashTakeHome >= 0 ? cGreen[1] : cRed[1], freeCashTakeHome >= 0 ? cGreen[2] : cRed[2]);
        doc.text(`Free Cash: ${formatZAR(freeCashTakeHome)}`, col2X + 3, y2 + 19);
      } else {
        // OVERFLOWS SINGLE PAGE: RENDER FULL-WIDTH MULTI-PAGE CHUNKS WITH AUTO-PAGINATION
        // PAGE 1: BUSINESS
        y = 15;
        drawHeader(`Combined Financial Statement - Business`, monthYear, businessName);

        drawSectionTitle('Monthly Business Revenue', totalRevenue);
        if (activeRevenueItems.length > 0) {
          activeRevenueItems.forEach(item => drawItemRow(item.label, item.tag, item.amount));
        } else {
          drawItemRow('No revenue streams defined', 'None', 0);
        }
        y += 6;

        drawSectionTitle('Business Expenses', totalBusinessExpenses);
        if (activeCostOfSalesItems.length > 0) {
          drawSubSectionTitle('Cost of Sales', totalCostOfSales);
          activeCostOfSalesItems.forEach(item => drawItemRow(item.label, item.tag, item.amount));
          y += 3;
        }
        if (activeOperatingItems.length > 0) {
          drawSubSectionTitle('Operating Expenses', totalOperating);
          activeOperatingItems.forEach(item => drawItemRow(item.label, item.tag, item.amount));
          y += 3;
        }
        if (activeCapitalItems.length > 0) {
          drawSubSectionTitle('Capital Expenditure', totalCapital);
          activeCapitalItems.forEach(item => drawItemRow(item.label, item.tag, item.amount));
          y += 3;
        }
        drawSummaryBox('Total Business Expenses', totalBusinessExpenses, false);
        y += 6;

        drawSectionTitle('Director Compensation / Salaries', totalCostToCompany);
        if (activePayrollItems.length > 0) {
          activePayrollItems.forEach(item => drawItemRow(item.label, item.tag, item.amount));
        } else {
          drawItemRow('No salaries defined', 'None', 0);
        }
        y += 6;

        if (activeDrawItems.length > 0) {
          drawSectionTitle('Owner Draw / Dividends', totalDraw);
          activeDrawItems.forEach(item => drawItemRow(item.label, item.tag, item.amount));
          y += 6;
        }

        if (y > 250) {
          doc.addPage();
          y = 20;
        }

        doc.setFillColor(240, 253, 244);
        doc.setDrawColor(187, 247, 208);
        doc.roundedRect(15, y, 180, 24, 2.5, 2.5, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(cGreen[0], cGreen[1], cGreen[2]);
        doc.text('BUSINESS ACCOUNT SUMMARY', 20, y + 6);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(cDark[0], cDark[1], cDark[2]);
        doc.text(`Total Cost to Company: ${formatZAR(totalCostToCompany)}`, 20, y + 12);
        doc.text(`Business Retained: ${formatZAR(businessRetained)}`, 20, y + 17);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(cDark[0], cDark[1], cDark[2]);
        doc.text(`Stays in Business:`, 130, y + 10);
        doc.setFontSize(12);
        doc.setTextColor(cGreen[0], cGreen[1], cGreen[2]);
        doc.text(formatZAR(unallocatedStaysInBiz), 130, y + 17);

        // PAGE 2: PERSONAL
        doc.addPage();
        y = 15;
        drawHeader(`Combined Financial Statement - Personal`, monthYear, personalName);

        drawSectionTitle('Net Take-Home Pay', netTakeHome);
        if (activeTakeHomeItems.length > 0) {
          activeTakeHomeItems.forEach(item => drawItemRow(item.label, item.tag, item.amount));
        } else {
          drawItemRow('No income draws defined', 'None', 0);
        }
        drawItemRow(`Tithe Allocation (${tithePercent}%)`, 'Tithe', -titheAmount);
        y += 6;

        drawSectionTitle('Fixed Obligations', totalFixedObligations);
        if (activeFixedDebitItems.length > 0) {
          drawSubSectionTitle('Debit Orders', totalFixedDebit);
          activeFixedDebitItems.forEach(item => drawItemRow(item.label, item.tag, item.amount));
          y += 3;
        }
        if (activeDebtItems.length > 0) {
          drawSubSectionTitle('Debt / Loan Repayments', totalDebt);
          activeDebtItems.forEach(item => drawItemRow(item.label, item.tag, item.amount));
          y += 3;
        }
        drawSummaryBox('Total Fixed Obligations', totalFixedObligations, false);
        y += 6;

        drawSectionTitle('Monthly Living Budget', totalLivingBudget);
        if (activeLivingItems.length > 0) {
          drawSubSectionTitle('Living Expenses', totalLiving);
          activeLivingItems.forEach(item => drawItemRow(item.label, item.tag, item.amount));
          y += 3;
        }
        if (activePersonalItems.length > 0) {
          drawSubSectionTitle('Personal / Lifestyle', totalPersonal);
          activePersonalItems.forEach(item => drawItemRow(item.label, item.tag, item.amount));
          y += 3;
        }
        if (activeSavingsItems.length > 0) {
          drawSubSectionTitle('Savings & Investments', totalSavings);
          activeSavingsItems.forEach(item => drawItemRow(item.label, item.tag, item.amount));
          y += 3;
        }
        drawSummaryBox('Total Living Budget', totalLivingBudget, false);
        y += 6;

        if (y > 250) {
          doc.addPage();
          y = 20;
        }

        doc.setFillColor(240, 253, 244);
        doc.setDrawColor(187, 247, 208);
        doc.roundedRect(15, y, 180, 24, 2.5, 2.5, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(cGreen[0], cGreen[1], cGreen[2]);
        doc.text('FREE CASH STATEMENT (Personal)', 20, y + 6);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(cDark[0], cDark[1], cDark[2]);
        doc.text(`Combined Director Loan Repay: ${formatZAR(combinedDirectorLoan)}`, 20, y + 12);
        doc.text(`Disposable (after tithe): ${formatZAR(trulyDisposableCash)}`, 20, y + 17);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(cDark[0], cDark[1], cDark[2]);
        doc.text(`Free Cash:`, 130, y + 10);
        doc.setFontSize(12);
        doc.setTextColor(freeCashTakeHome >= 0 ? cGreen[0] : cRed[0], freeCashTakeHome >= 0 ? cGreen[1] : cRed[1], freeCashTakeHome >= 0 ? cGreen[2] : cRed[2]);
        doc.text(formatZAR(freeCashTakeHome), 130, y + 17);
      }
    } else {
      // SINGLE USER BUDGET STYLE
      drawHeader(`BligBudget Statement`, monthYear, budget.name);

      sections.forEach(sec => {
        const secItems = items.filter(i => i.sectionId === sec.id && i.active !== false).sort((a, b) => a.sortOrder - b.sortOrder);
        const { total } = getSectionTotals(sec.id);
        
        if (y > 250) {
          doc.addPage();
          y = 20;
        }

        drawSectionTitle(sec.title, total);
        if (secItems.length > 0) {
          secItems.forEach(item => drawItemRow(item.label, item.tag, item.amount));
        } else {
          drawItemRow('No entries defined in this section', 'None', 0);
        }
        y += 4;
      });

      // Simple Summary Box at the end
      if (y > 240) {
        doc.addPage();
        y = 20;
      }

      const totalIncome = items
        .filter(i => {
          if (i.active === false) return false;
          const sec = sections.find(s => s.id === i.sectionId);
          return sec && (sec.title.toLowerCase().includes('take-home pay') || sec.title.toLowerCase().includes('revenue'));
        })
        .reduce((sum, i) => sum + i.amount, 0);

      const totalExpenses = items
        .filter(i => {
          if (i.active === false) return false;
          const sec = sections.find(s => s.id === i.sectionId);
          return sec && !(sec.title.toLowerCase().includes('take-home pay') || sec.title.toLowerCase().includes('revenue') || sec.title.toLowerCase().includes('savings') || sec.title.toLowerCase().includes('draw') || sec.title.toLowerCase().includes('profit'));
        })
        .reduce((sum, i) => sum + i.amount, 0);

      const netSurplus = totalIncome - totalExpenses;

      doc.setFillColor(240, 253, 244); // light green bg
      doc.setDrawColor(187, 247, 208); // green border
      doc.roundedRect(15, y, 180, 22, 2.5, 2.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(cGreen[0], cGreen[1], cGreen[2]);
      doc.text('BUDGET SUMMARY', 20, y + 6);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(cDark[0], cDark[1], cDark[2]);
      doc.text(`Total Income: ${formatZAR(totalIncome)}`, 20, y + 12);
      doc.text(`Total Operating Expenses: ${formatZAR(totalExpenses)}`, 20, y + 17);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(`Net Surplus:`, 130, y + 9);
      doc.setFontSize(12);
      doc.setTextColor(netSurplus >= 0 ? cGreen[0] : cRed[0], netSurplus >= 0 ? cGreen[1] : cRed[1], netSurplus >= 0 ? cGreen[2] : cRed[2]);
      doc.text(formatZAR(netSurplus), 130, y + 16);
    }

    doc.save(`${budget.name.replace(/\s+/g, '_')}_budget_statement.pdf`);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 relative">
      {/* Top bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center space-x-3">
          <button
            onClick={onBack}
            className="p-2.5 rounded-xl text-neutral-400 hover:text-neutral-800 hover:bg-neutral-50 transition-all focus:outline-none cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4 text-emerald-600" />
          </button>
          <div>
            {isEditingName ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={editedName}
                  onChange={(e) => setEditedName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleRenameBudget();
                    if (e.key === 'Escape') {
                      setEditedName(budget.name);
                      setIsEditingName(false);
                    }
                  }}
                  className="px-3 py-1 bg-white border-2 border-emerald-500 rounded-xl text-lg font-bold text-[#1A1A1A] focus:outline-none w-64 shadow-xs"
                  autoFocus
                />
                <button
                  onClick={handleRenameBudget}
                  className="p-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-xs cursor-pointer transition-all"
                  title="Save budget name"
                >
                  <Check className="h-4 w-4" />
                </button>
                <button
                  onClick={() => {
                    setEditedName(budget.name);
                    setIsEditingName(false);
                  }}
                  className="p-1.5 bg-white hover:bg-neutral-100 text-neutral-500 border border-[#E5E1DA] rounded-xl shadow-xs cursor-pointer transition-all"
                  title="Cancel renaming"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <h1 className="text-2xl font-bold text-[#1A1A1A] tracking-tight flex items-center gap-2 group">
                <span className="cursor-pointer hover:text-emerald-700 transition-all" onClick={() => setIsEditingName(true)}>
                  {budget.name}
                </span>
                <button
                  onClick={() => setIsEditingName(true)}
                  className="p-1 text-neutral-400 hover:text-emerald-600 rounded-lg opacity-0 group-hover:opacity-100 transition-all cursor-pointer focus:outline-none focus:opacity-100"
                  title="Rename Budget"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <span className="text-xs bg-emerald-50 text-emerald-700 border border-emerald-100 font-bold px-2 py-0.5 rounded-md uppercase">
                  {budget.budgetType}
                </span>
              </h1>
            )}
          </div>
        </div>

        {/* Sync Indicator and AI analysis triggers */}
        <div className="flex items-center space-x-3 w-full sm:w-auto justify-end font-mono text-xs">
          <span className="text-xs text-neutral-500">
            {saveStatus === 'saving' && 'Syncing...'}
            {saveStatus === 'saved' && '✓ Synced to cloud'}
            {saveStatus === 'error' && '⚡ Sync failed! Retry'}
            {saveStatus === 'idle' && '✓ Saved'}
          </span>

          <button
            onClick={handleExportJSON}
            className="flex items-center space-x-2 bg-white hover:bg-[#F8F6F3] text-neutral-800 border border-[#E5E1DA] px-5 py-2.5 rounded-xl font-semibold text-xs transition-all shadow-sm cursor-pointer"
            title="Export this budget as a JSON file to upload/clone later"
          >
            <Download className="h-4 w-4 text-blue-600" />
            <span>Export JSON</span>
          </button>

          <button
            onClick={handleDownloadPDF}
            className="flex items-center space-x-2 bg-white hover:bg-[#F8F6F3] text-neutral-800 border border-[#E5E1DA] px-5 py-2.5 rounded-xl font-semibold text-xs transition-all shadow-sm cursor-pointer"
          >
            <Download className="h-4 w-4 text-emerald-600" />
            <span>Download PDF</span>
          </button>

          <button
            onClick={handleInitiateAnalysis}
            className="flex items-center space-x-2 bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-xl font-semibold text-xs transition-all shadow-sm cursor-pointer"
          >
            <Sparkles className="h-4 w-4 fill-emerald-100/20" />
            <span>AI Analyze Budget</span>
          </button>
        </div>
      </div>



      {layoutMode === 'document' && budget.budgetType === 'combined' ? (
        <div className="space-y-8">
          {/* Side-by-side single continuous document */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-8 items-start bg-white border border-[#E5E1DA] rounded-[32px] p-6 sm:p-8 shadow-xs">
            
            {/* LEFT COLUMN: Business Account */}
            <div className="space-y-6 xl:border-r xl:border-[#EEECE9] xl:pr-8">
              {/* Business Header Banner */}
              <div className="flex items-center gap-2 bg-[#F8F6F3] border border-[#E5E1DA] rounded-xl p-3 transition-all hover:bg-[#F3EFEA]">
                <span className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider">Business Account:</span>
                <input
                  type="text"
                  value={businessName}
                  onChange={e => handleUpdateBizName(e.target.value)}
                  onBlur={e => handleSaveBizName(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      handleSaveBizName((e.target as HTMLInputElement).value);
                      (e.target as HTMLInputElement).blur();
                    }
                  }}
                  className="bg-transparent border-b border-dashed border-neutral-300 hover:border-neutral-400 font-bold text-neutral-800 text-xs sm:text-sm focus:outline-none focus:border-emerald-600 focus:ring-0 px-1 py-0.5 transition-all w-full outline-none"
                  placeholder="Enter Business Name"
                />
              </div>

              {/* Large Revenue Heading */}
              <div className="flex justify-between items-end border-b-2 border-[#1A1A1A] pb-2 pt-2">
                <h3 className="font-extrabold text-neutral-900 text-xs tracking-wider uppercase">Monthly Business Revenue</h3>
                <div className="text-right">
                  <span className="text-xs text-neutral-400 font-bold font-mono mr-1">R</span>
                  <span className="text-2xl font-black text-neutral-800 font-mono tracking-tight">
                    {formatZAR(totalRevenue).replace('R', '').trim()}
                  </span>
                </div>
              </div>

              {/* Revenue Entry Block */}
              {renderDocumentSection('revenue', '+ add revenue stream', 'e.g. Client fees')}

              {/* Business Expenses Heading */}
              <div className="flex justify-between items-end border-b border-neutral-300 pb-1.5 pt-4">
                <h4 className="font-extrabold text-neutral-700 text-[10px] tracking-wider uppercase">Business Expenses</h4>
                <span className="font-mono text-xs font-bold text-neutral-600">{formatZAR(totalBusinessExpenses)}</span>
              </div>

              {/* Cost of Sales, Operations, Tax & Capital Blocks */}
              {renderDocumentSection('cost_of_sales', '+ add cost of sales', 'e.g. Courier costs')}
              {renderDocumentSection('operating', '+ add operating expense', 'e.g. Workspace rental')}
              {renderDocumentSection('tax', '+ add tax / compliance item', 'e.g. SARS eFiling Tax Payment')}
              {renderDocumentSection('capital', '+ add capital expenditure', 'e.g. New testing hardware')}

              {/* Total Expenses calculations summary */}
              <div className="flex justify-between items-center bg-[#F8F6F3] border-y border-neutral-300/40 py-2.5 px-3 font-mono text-xs font-bold text-neutral-800">
                <span>Total Expenses</span>
                <span>{formatZAR(totalBusinessExpenses)}</span>
              </div>

              {renderSarsPayrollCalculator()}

              {/* Director Compensation heading and block */}
              <div className="flex justify-between items-end border-b border-neutral-300 pb-1.5 pt-4">
                <h4 className="font-extrabold text-neutral-700 text-[10px] tracking-wider uppercase">Director Compensation</h4>
                <span className="font-mono text-xs font-bold text-neutral-600">{formatZAR(totalCostToCompany)}</span>
              </div>

              {renderDocumentSection('payroll', '+ add pay item', 'e.g. Gross salary draw')}

              {/* Corporate Salary & Retained summaries */}
              <div className="space-y-1 bg-emerald-50/20 border border-emerald-100 p-3.5 rounded-xl font-mono text-xs mt-3">
                <div className="flex justify-between text-neutral-600">
                  <span>Total Cost to Company</span>
                  <span className="font-bold text-neutral-800">{formatZAR(totalCostToCompany)}</span>
                </div>
                <div className="flex justify-between border-t border-dashed border-emerald-200/50 pt-1.5 font-bold text-emerald-800">
                  <span>Business Retained (after all expenses)</span>
                  <span>{formatZAR(businessRetained)}</span>
                </div>
              </div>

              {/* Owner's draw allocation */}
              <div className="flex justify-between items-end border-b border-neutral-300 pb-1.5 pt-4">
                <h4 className="font-extrabold text-neutral-700 text-[10px] tracking-wider uppercase">Profit Allocation / Dividends</h4>
                <span className="font-mono text-xs font-bold text-neutral-600">{formatZAR(totalDraw)}</span>
              </div>

              {renderDocumentSection('draw', '+ add profit allocation', 'e.g. Monthly owner dividend')}

              {/* Bottom Unallocated stays in biz block */}
              <div className="flex justify-between items-center bg-[#1A1A1A] text-white py-3 px-4 rounded-xl font-mono text-xs font-bold mt-4">
                <span>Unallocated (stays in biz)</span>
                <span>{formatZAR(unallocatedStaysInBiz)}</span>
              </div>
            </div>

            {/* RIGHT COLUMN: Personal Account */}
            <div className="space-y-6">
              {/* Personal Header Banner */}
              <div className="flex items-center gap-2 bg-[#F8F6F3] border border-[#E5E1DA] rounded-xl p-3 transition-all hover:bg-[#F3EFEA]">
                <span className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider">Owner Account:</span>
                <input
                  type="text"
                  value={personalName}
                  onChange={e => handleUpdatePersName(e.target.value)}
                  onBlur={e => handleSavePersName(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      handleSavePersName((e.target as HTMLInputElement).value);
                      (e.target as HTMLInputElement).blur();
                    }
                  }}
                  className="bg-transparent border-b border-dashed border-neutral-300 hover:border-neutral-400 font-bold text-neutral-800 text-xs sm:text-sm focus:outline-none focus:border-emerald-600 focus:ring-0 px-1 py-0.5 transition-all w-full outline-none"
                  placeholder="Enter Owner Name"
                />
              </div>

              {/* Large Take-home pay heading */}
              <div className="flex justify-between items-end border-b-2 border-[#1A1A1A] pb-2 pt-2">
                <h3 className="font-extrabold text-neutral-900 text-xs tracking-wider uppercase">Net Take-Home Pay</h3>
                <div className="text-right">
                  <span className="text-xs text-neutral-400 font-bold font-mono mr-1">R</span>
                  <span className="text-2xl font-black text-neutral-800 font-mono tracking-tight">
                    {formatZAR(netTakeHome).replace('R', '').trim()}
                  </span>
                </div>
              </div>

              {/* Take-home entry block */}
              {renderDocumentSection('take_home', '+ add take-home income', 'e.g. Salary / Dividend Draw')}

              {/* Custom Tithe setup block */}
              <div className="flex justify-between items-center bg-[#F8F6F3] border border-[#E5E1DA] rounded-xl p-3 text-xs mt-3 hover:bg-[#F3EFEA] transition-all">
                <div className="flex items-center gap-1.5 font-bold text-neutral-600">
                  <span>† Tithe (% of take-home)</span>
                  <input
                    type="number"
                    value={tithePercent}
                    onChange={e => handleUpdateTithePercent(parseFloat(e.target.value) || 0)}
                    onBlur={e => handleSaveTithePercent(parseFloat(e.target.value) || 0)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        handleSaveTithePercent(parseFloat((e.target as HTMLInputElement).value) || 0);
                        (e.target as HTMLInputElement).blur();
                      }
                    }}
                    className="w-12 text-center bg-white border border-[#E5E1DA] rounded-lg py-0.5 focus:outline-none focus:ring-1 focus:ring-emerald-600 focus:border-emerald-600 font-mono font-bold transition-all"
                    min="0"
                    max="100"
                  />
                  <span>%</span>
                </div>
                <span className="font-mono font-bold text-rose-600">- {formatZAR(titheAmount)}</span>
              </div>

              {/* Fixed Obligations heading and blocks */}
              <div className="flex justify-between items-end border-b border-neutral-300 pb-1.5 pt-4">
                <h4 className="font-extrabold text-neutral-700 text-[10px] tracking-wider uppercase">Fixed Obligations</h4>
                <span className="font-mono text-xs font-bold text-neutral-600">{formatZAR(totalFixedObligations)}</span>
              </div>

              {renderDocumentSection('fixed_debit', '+ add debit order', 'e.g. Bond or Rent')}
              {renderDocumentSection('debt', '+ add loan/debt repayment', 'e.g. Vehicle financing')}
              {/* Monthly Living Budget heading and blocks */}
              <div className="flex justify-between items-end border-b border-neutral-300 pb-1.5 pt-4">
                <h4 className="font-extrabold text-neutral-700 text-[10px] tracking-wider uppercase">Monthly Living Budget</h4>
                <span className="font-mono text-xs font-bold text-neutral-600">{formatZAR(totalLivingBudget)}</span>
              </div>

              {renderDocumentSection('living', '+ add living expense', 'e.g. Groceries (Woolies)')}
              {renderDocumentSection('personal', '+ add personal expense', 'e.g. Gym membership')}
              {renderDocumentSection('savings', '+ add savings item', 'e.g. TFSA saving')}
              {renderDocumentSection('financial_planning', '+ add financial planning item', 'e.g. Medical Aid / Life Cover')}


              {/* Truly Disposable Cash */}
              <div className="flex justify-between items-center bg-[#1A1A1A] text-white py-3 px-4 rounded-xl font-mono text-xs font-bold mt-4">
                <span>Truly Disposable Cash</span>
                <span>{formatZAR(trulyDisposableCash)}</span>
              </div>
            </div>

          </div>
        </div>
      ) : (
        /* Original Tabbed View Layout */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
          {/* Sections Listing */}
          <div className="lg:col-span-2 space-y-6">
            {getVisibleSections().map((sec) => {
              const secItems = items.filter(i => i.sectionId === sec.id).sort((a, b) => a.sortOrder - b.sortOrder);
              const { planned, actual, total } = getSectionTotals(sec.id);
              const hasItems = secItems.length > 0;
              const templates = getSectionTemplates(sec.title);

              // Row form setup
              const form = newItemForm[sec.id] || { label: '', amount: '', tag: 'Planned', category: 'General' };

              return (
                <motion.div
                  key={sec.id}
                  layout
                  className="bg-white border border-[#E5E1DA] rounded-[24px] p-6 shadow-sm space-y-4"
                >
                  {/* Section Header */}
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 pb-3 border-b border-[#E5E1DA]">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-[#1A1A1A] text-xs uppercase tracking-wider">
                        {sec.title}
                      </h3>
                    </div>
                    
                    {/* Totals displays */}
                    <div className="flex gap-4 text-xs font-mono">
                      <div>
                        <span className="text-neutral-400">Planned:</span>{' '}
                        <span className="font-bold text-neutral-800">{formatZAR(planned)}</span>
                      </div>
                      <div>
                        <span className="text-neutral-400">Actual:</span>{' '}
                        <span className="font-bold text-neutral-800">{formatZAR(actual)}</span>
                      </div>
                    </div>
                  </div>

                  {/* FinFix Debt Consolidation Ad Banner inside Tabbed Card */}
                  {(sec.title.toLowerCase().includes('debt') || sec.title.toLowerCase().includes('loan')) && renderFinFixAd()}

                  {/* Envestpro Financial Planning Ad Banner inside Tabbed Card */}
                  {(sec.title.toLowerCase().includes('financial planning') || sec.title.toLowerCase().includes('savings')) && renderEnvestproAd()}

                  {sec.title.toLowerCase().includes('payroll') && renderSarsPayrollCalculator()}

                  {/* Items list */}
                  <div className="space-y-2">
                    {hasItems ? (
                      secItems.map((item, idx) => (
                        <div
                          key={item.id}
                          className="bg-[#F8F6F3] border border-[#EEECE9] rounded-xl p-3 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 hover:shadow-xs transition-all"
                        >
                          {editingItemId === item.id ? (
                            /* Inline Editing Panel */
                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 w-full text-xs">
                              <input
                                type="text"
                                value={editLabel}
                                onChange={e => setEditLabel(e.target.value)}
                                className="px-2.5 py-1.5 border border-[#E5E1DA] rounded-lg focus:outline-none focus:border-emerald-500 bg-white"
                                placeholder="Label"
                              />
                              <input
                                type="number"
                                value={editAmount}
                                onChange={e => setEditAmount(e.target.value)}
                                className="px-2.5 py-1.5 border border-[#E5E1DA] rounded-lg font-mono focus:outline-none focus:border-emerald-500 bg-white"
                                placeholder="Amount"
                              />
                              <select
                                value={editTag}
                                onChange={e => setEditTag(e.target.value)}
                                className="px-2 py-1.5 border border-[#E5E1DA] rounded-lg focus:outline-none focus:border-emerald-500 bg-white"
                              >
                                <option value="Planned">Planned</option>
                                <option value="Actual">Actual</option>
                                <option value="Fixed">Fixed</option>
                                <option value="Variable">Variable</option>
                              </select>
                              <div className="flex justify-between gap-2">
                                <input
                                  type="text"
                                  value={editCategory}
                                  onChange={e => setEditCategory(e.target.value)}
                                  className="px-2.5 py-1.5 border border-[#E5E1DA] rounded-lg w-full focus:outline-none focus:border-emerald-500 bg-white"
                                  placeholder="Sub-category"
                                />
                                <div className="flex gap-1">
                                  <button
                                    onClick={() => handleSaveEdit(item.id)}
                                    className="p-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg cursor-pointer"
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    onClick={() => setEditingItemId(null)}
                                    className="p-1.5 bg-white border border-[#E5E1DA] text-neutral-400 hover:text-neutral-600 rounded-lg cursor-pointer"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          ) : (
                            /* View Mode row */
                            <>
                             <div className={`flex items-center space-x-3 w-full sm:w-auto transition-all ${item.active === false ? 'opacity-40 line-through text-neutral-400' : ''}`}>
                                {/* Move Controls */}
                                <div className="flex flex-col text-neutral-300">
                                  <button
                                    disabled={idx === 0}
                                    onClick={() => handleMoveItem(sec.id, idx, 'up')}
                                    className="hover:text-[#1A1A1A] disabled:opacity-20 cursor-pointer"
                                  >
                                    <ChevronUp className="h-4 w-4" />
                                  </button>
                                  <button
                                    disabled={idx === secItems.length - 1}
                                    onClick={() => handleMoveItem(sec.id, idx, 'down')}
                                    className="hover:text-[#1A1A1A] disabled:opacity-20 cursor-pointer"
                                  >
                                    <ChevronDown className="h-4 w-4" />
                                  </button>
                                </div>

                                <div className="flex items-center space-x-2">
                                  {item.flagged && <Flag className="h-4 w-4 text-amber-500 fill-amber-500 mr-1 animate-pulse flex-shrink-0" />}
                                  <div>
                                    <div className="font-semibold text-neutral-800 text-xs sm:text-sm">{item.label}</div>
                                    <div className="flex gap-2 text-[9px] text-neutral-400 font-mono mt-0.5 uppercase tracking-wide">
                                      <span className={`px-1.5 py-0.5 rounded-md font-bold border ${
                                        item.tag === 'Actual' 
                                          ? 'bg-emerald-50 text-emerald-700 border-emerald-100' 
                                          : 'bg-blue-50 text-blue-700 border-blue-100'
                                      }`}>
                                        {item.tag}
                                      </span>
                                      <span className="bg-white border border-[#E5E1DA] text-neutral-600 px-1.5 py-0.5 rounded-md font-medium">{item.category}</span>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center space-x-4 w-full sm:w-auto justify-end border-t sm:border-none pt-2 sm:pt-0 border-[#EEECE9]">
                                <span className={`font-mono font-bold text-neutral-900 text-xs sm:text-sm ${item.active === false ? 'opacity-40 line-through text-neutral-400' : ''}`}>
                                  {formatZAR(item.amount)}
                                </span>

                                <div className="flex items-center space-x-1.5">
                                  <button
                                    onClick={() => handleToggleFlag(item.id)}
                                    className={`p-1 hover:text-amber-500 transition-colors cursor-pointer ${item.flagged ? 'text-amber-500' : 'text-neutral-400'}`}
                                    title={item.flagged ? "Unflag Expense" : "Flag Expense"}
                                  >
                                    <Flag className={`h-4 w-4 ${item.flagged ? 'fill-amber-500' : ''}`} />
                                  </button>
                                  <button
                                    onClick={() => handleToggleActive(item.id)}
                                    className={`p-1 hover:text-emerald-600 transition-colors cursor-pointer ${item.active === false ? 'text-rose-500' : 'text-neutral-400'}`}
                                    title={item.active === false ? "Enable Line Item" : "Disable Line Item (Exclude from budget)"}
                                  >
                                    {item.active === false ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                  </button>
                                  <button
                                    onClick={() => startEditing(item)}
                                    className="p-1 text-neutral-400 hover:text-emerald-600 transition-colors cursor-pointer"
                                    title="Edit Item"
                                  >
                                    <Edit3 className="h-4 w-4" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteItem(item.id)}
                                    className="p-1 text-neutral-400 hover:text-red-500 transition-colors cursor-pointer"
                                    title="Delete Item"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                      ))
                    ) : (
                      /* Template Phantom-row placeholder hints */
                      <div className="space-y-2">
                        <div className="bg-emerald-50/10 border border-dashed border-emerald-200/40 rounded-xl p-4 text-center">
                          <p className="text-[10px] text-emerald-700 font-bold uppercase tracking-wider flex items-center justify-center gap-1">
                            <HelpCircle className="h-3.5 w-3.5" /> Suggestions For This Section
                          </p>
                          <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                            This section is empty. Here are some typical items to add:
                          </p>
                        </div>

                        <div className="divide-y divide-neutral-100/50">
                          {templates.map((temp, tIdx) => (
                            <div key={tIdx} className="p-3 flex justify-between items-center bg-[#F8F6F3] border border-[#EEECE9] text-xs text-neutral-400 italic rounded-lg mb-1">
                              <span>{temp.label} (sub: {temp.category})</span>
                              <span className="font-mono">{formatZAR(temp.amount)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* New Item Form */}
                  <div className="bg-[#F8F6F3] p-4 rounded-xl border border-[#EEECE9] grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
                    <input
                      type="text"
                      placeholder="Add item e.g. Office rent"
                      value={form.label}
                      onChange={e => setNewItemForm(prev => ({
                        ...prev,
                        [sec.id]: { ...form, label: e.target.value }
                      }))}
                      className="px-2.5 py-1.5 border border-[#E5E1DA] rounded-lg text-xs focus:outline-none focus:border-emerald-500 bg-white"
                    />
                    <input
                      type="number"
                      placeholder="Amount R"
                      value={form.amount}
                      onChange={e => setNewItemForm(prev => ({
                        ...prev,
                        [sec.id]: { ...form, amount: e.target.value }
                      }))}
                      className="px-2.5 py-1.5 border border-[#E5E1DA] rounded-lg text-xs font-mono focus:outline-none focus:border-emerald-500 bg-white"
                    />
                    <select
                      value={form.tag}
                      onChange={e => setNewItemForm(prev => ({
                        ...prev,
                        [sec.id]: { ...form, tag: e.target.value }
                      }))}
                      className="px-2 py-1.5 border border-[#E5E1DA] rounded-lg text-xs font-bold focus:outline-none focus:border-emerald-500 bg-white"
                    >
                      <option value="Planned">Planned</option>
                      <option value="Actual">Actual</option>
                      <option value="Fixed">Fixed</option>
                      <option value="Variable">Variable</option>
                    </select>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        placeholder="Category"
                        value={form.category}
                        onChange={e => setNewItemForm(prev => ({
                          ...prev,
                          [sec.id]: { ...form, category: e.target.value }
                        }))}
                        className="px-2.5 py-1.5 border border-[#E5E1DA] rounded-lg text-xs w-full font-semibold focus:outline-none focus:border-emerald-500 bg-white"
                      />
                      <button
                        onClick={() => handleAddItem(sec.id)}
                        disabled={!form.label || !form.amount}
                        className="p-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-20 text-white rounded-lg flex-shrink-0 cursor-pointer"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>

          {/* Totals & Quick stats */}
          <div className="space-y-6">
            <div className="bg-white border border-[#E5E1DA] rounded-[24px] p-6 shadow-sm space-y-4">
              <h3 className="font-bold text-neutral-800 text-sm uppercase tracking-wider pb-3 border-b border-neutral-100">
                Budget Summary
              </h3>
              
              <div className="space-y-3 font-mono text-xs">
                <div className="flex justify-between pb-1 border-b border-neutral-50">
                  <span className="text-neutral-500">Total Income / Revenue</span>
                  <span className="font-bold text-emerald-600">
                    {formatZAR(
                      items
                        .filter(i => {
                          if (i.active === false) return false;
                          const sec = sections.find(s => s.id === i.sectionId);
                          return sec && (sec.title.toLowerCase().includes('take-home pay') || sec.title.toLowerCase().includes('revenue'));
                        })
                        .reduce((sum, i) => sum + i.amount, 0)
                    )}
                  </span>
                </div>

                <div className="flex justify-between pb-1 border-b border-neutral-50">
                  <span className="text-neutral-500">
                    {budget?.budgetType === 'personal' ? 'Living Expenses' : 'Operating Expenses'}
                  </span>
                  <span className="font-bold text-rose-600">
                    {formatZAR(
                      items
                        .filter(i => {
                          if (i.active === false) return false;
                          const sec = sections.find(s => s.id === i.sectionId);
                          return sec && !(sec.title.toLowerCase().includes('take-home pay') || sec.title.toLowerCase().includes('revenue') || sec.title.toLowerCase().includes('savings') || sec.title.toLowerCase().includes('draw') || sec.title.toLowerCase().includes('profit'));
                        })
                        .reduce((sum, i) => sum + i.amount, 0)
                    )}
                  </span>
                </div>

                <div className="flex justify-between pb-1">
                  <span className="text-neutral-500">
                    {budget?.budgetType === 'personal' ? 'Savings' : 'Savings & Profits'}
                  </span>
                  <span className="font-bold text-blue-600">
                    {formatZAR(
                      items
                        .filter(i => {
                          if (i.active === false) return false;
                          const sec = sections.find(s => s.id === i.sectionId);
                          return sec && (sec.title.toLowerCase().includes('savings') || sec.title.toLowerCase().includes('draw') || sec.title.toLowerCase().includes('profit'));
                        })
                        .reduce((sum, i) => sum + i.amount, 0)
                    )}
                  </span>
                </div>

                {budget.budgetType === 'personal' && (() => {
                  const personalIncome = items
                    .filter(i => {
                      if (i.active === false) return false;
                      const sec = sections.find(s => s.id === i.sectionId);
                      return sec && (sec.title.toLowerCase().includes('take-home pay') || sec.title.toLowerCase().includes('revenue'));
                    })
                    .reduce((sum, i) => sum + i.amount, 0);

                  const personalOutflows = items
                    .filter(i => {
                      if (i.active === false) return false;
                      const sec = sections.find(s => s.id === i.sectionId);
                      return sec && !(sec.title.toLowerCase().includes('take-home pay') || sec.title.toLowerCase().includes('revenue'));
                    })
                    .reduce((sum, i) => sum + i.amount, 0);

                  const netLeftover = personalIncome - personalOutflows;

                  return (
                    <div className="pt-3 border-t border-neutral-200 space-y-1 mt-2">
                      <div className="flex justify-between font-bold text-[#1A1A1A] text-xs">
                        <span className="text-neutral-700">Leftover Cash</span>
                        <span className={netLeftover >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                          {formatZAR(netLeftover)}
                        </span>
                      </div>
                      <p className="text-[10px] text-neutral-400 italic font-sans normal-case">
                        Leftover cash remaining after all expenses, debt, giving, and savings.
                      </p>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* AI Analysis Sidebar Overlay */}
      <AnimatePresence>
        {showAiAnalysis && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-neutral-900/40 backdrop-blur-xs flex justify-end"
          >
            {/* Close touch trigger area */}
            <div className="flex-1" onClick={() => setShowAiAnalysis(false)} />

            {/* Sidebar content */}
            <motion.div
              initial={{ x: 300, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 300, opacity: 0 }}
              className="bg-white w-full max-w-lg h-full shadow-2xl flex flex-col justify-between"
            >
              {/* Header */}
              <div className="p-6 bg-emerald-950 text-white flex justify-between items-center border-b border-[#E5E1DA]">
                <div className="flex items-center space-x-2">
                  <Sparkles className="h-5 w-5 fill-emerald-400 text-emerald-400 animate-bounce" />
                  <span className="font-bold text-lg tracking-tight">AI Insights Companion</span>
                </div>
                <button
                  onClick={() => setShowAiAnalysis(false)}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Scrollable body */}
              <div className="p-8 overflow-y-auto flex-1 space-y-6 text-sm leading-relaxed">
                {/* Advice Disclaimer Notice Banner */}
                <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-3.5 text-xs text-amber-900 flex items-start gap-2.5 shadow-2xs">
                  <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <p className="leading-normal text-[11px]">
                    <strong>Disclaimer:</strong> BudgetBro and its AI engine are not licensed financial advisors. Any information or analysis provided is purely for informational and suggestion purposes.
                  </p>
                </div>

                {analyzing ? (
                  <div className="text-center py-20 space-y-4">
                    <div className="h-10 w-10 rounded-full border-4 border-emerald-500/20 border-t-emerald-500 animate-spin mx-auto" />
                    <p className="text-xs text-neutral-400 font-bold uppercase tracking-wider animate-pulse">Running budget heuristics...</p>
                  </div>
                ) : analysisError ? (
                  <div className="bg-red-50 text-red-600 p-4 rounded-xl flex gap-2 items-center text-xs">
                    <AlertCircle className="h-4 w-4" />
                    {analysisError}
                  </div>
                ) : analysisResult ? (
                  <div className="space-y-6">
                    {/* Summary card */}
                    <div className="bg-[#F8F6F3] border border-[#EEECE9] rounded-xl p-5">
                      <h4 className="font-bold text-xs uppercase tracking-wider text-neutral-500 mb-2">Heuristic Summary</h4>
                      <p className="text-neutral-700 leading-relaxed text-xs">
                        {analysisResult.summary}
                      </p>
                    </div>

                    {/* Insights list */}
                    <div className="space-y-3">
                      <h4 className="font-bold text-xs uppercase tracking-wider text-neutral-500 flex items-center gap-1.5">
                        <BarChart3 className="h-4 w-4 text-emerald-600" /> Deep Insights
                      </h4>
                      <div className="space-y-2">
                        {analysisResult.insights?.map((ins: string, idx: number) => (
                          <div key={idx} className="bg-emerald-50 border border-emerald-100/30 rounded-xl p-4 text-emerald-800 text-xs">
                            {ins}
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Recommendations list */}
                    <div className="space-y-3">
                      <h4 className="font-bold text-xs uppercase tracking-wider text-neutral-500 flex items-center gap-1.5">
                        <Lightbulb className="h-4 w-4 text-emerald-600" /> Actionable Recommendations
                      </h4>
                      <div className="space-y-2">
                        {analysisResult.recommendations?.map((rec: string, idx: number) => (
                          <div key={idx} className="bg-[#F8F6F3] border border-[#EEECE9] rounded-xl p-4 text-neutral-700 text-xs flex gap-3">
                            <span className="font-bold text-emerald-600 font-mono text-sm">0{idx + 1}.</span>
                            <p>{rec}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-20 space-y-4">
                    <Sparkles className="h-10 w-10 text-emerald-500 mx-auto" />
                    <h3 className="font-bold text-[#1A1A1A]">Ready for Analysis</h3>
                    <p className="text-xs text-neutral-500 max-w-xs mx-auto">
                      Click the analysis button below to have BudgetBro AI review your personal, commercial, or combined cash streams.
                    </p>
                  </div>
                )}
              </div>

              {/* Footer action button */}
              <div className="p-6 border-t border-[#E5E1DA] bg-neutral-50 flex justify-end">
                <button
                  disabled={analyzing}
                  onClick={handleInitiateAnalysis}
                  className="flex items-center space-x-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-3 px-6 rounded-xl text-xs transition-all shadow-sm cursor-pointer"
                >
                  <Sparkles className="h-4 w-4 fill-white animate-pulse text-white" />
                  <span>{analyzing ? "Running Heuristics..." : "Refresh Report"}</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Financial Advisor Disclaimer Modal Popup */}
      <AnimatePresence>
        {showDisclaimerModal && (
          <div className="fixed inset-0 z-[60] bg-neutral-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white max-w-md w-full rounded-[28px] p-6 sm:p-8 shadow-2xl border border-[#E5E1DA] space-y-6"
            >
              <div className="flex items-center space-x-3 text-amber-600">
                <div className="p-3 bg-amber-50 rounded-2xl border border-amber-100/80 shrink-0">
                  <ShieldAlert className="h-6 w-6 text-amber-600" />
                </div>
                <div>
                  <h3 className="font-extrabold text-neutral-900 text-base sm:text-lg tracking-tight">Financial Disclaimer</h3>
                  <p className="text-[11px] font-medium text-neutral-400">Important notice before proceeding</p>
                </div>
              </div>

              <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-4 text-xs text-amber-950 leading-relaxed space-y-2">
                <p className="font-bold text-amber-900">
                  Please note that BudgetBro and its AI features are not licensed financial advisors.
                </p>
                <p className="text-amber-800/90 text-[11px]">
                  Any information, analysis, insights, or recommendations provided are purely automated suggestions and educational reference for budget planning purposes. Always consult a certified financial professional for formal financial advice.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-end gap-2.5 pt-2 border-t border-[#E5E1DA]">
                <button
                  type="button"
                  onClick={() => setShowDisclaimerModal(false)}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl text-xs font-bold text-neutral-600 hover:bg-neutral-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowDisclaimerModal(false);
                    runBudgetAnalysis();
                  }}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-all flex items-center justify-center space-x-2 cursor-pointer"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>I Understand, Proceed</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Debt Risk Assessment & FinFix Consolidation Modal */}
      {showDebtRiskModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl border border-[#252525]/20 w-full max-w-lg overflow-hidden relative animate-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col">
            {/* Full-Width FinFix Header Block */}
            <div className="overflow-hidden relative bg-[#0F2027] text-white p-5 space-y-3 shrink-0 border-b border-[#00E0C6]/30">
              <div className="absolute inset-0 z-0 overflow-hidden">
                <img
                  src={finfixHeroImg}
                  alt="FinFix Debt Free Life"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center filter brightness-40"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[#0D1B22]/95 via-[#112730]/90 to-[#16333F]/85" />
              </div>

              <div className="relative z-10 space-y-2.5">
                <div className="flex items-center justify-between">
                  <img
                    src={finfixLogoPng}
                    alt="FinFix Group"
                    referrerPolicy="no-referrer"
                    className="h-10 w-auto object-contain filter drop-shadow-[0_2px_10px_rgba(0,0,0,0.5)]"
                  />
                  <div className="flex items-center gap-2">
                    <div className={`px-2.5 py-1 rounded-lg border text-center backdrop-blur-md flex items-center gap-1.5 ${
                      riskLevel === 'High' ? 'border-rose-500/50 bg-rose-950/70 text-rose-300' :
                      riskLevel === 'Moderate' ? 'border-[#F5A623]/50 bg-amber-950/70 text-[#F5A623]' :
                      'border-emerald-500/50 bg-emerald-950/70 text-emerald-300'
                    }`}>
                      <span className="text-[10px] font-mono font-bold uppercase text-slate-300">Score:</span>
                      <span className="text-xs font-black font-mono">{autoRiskScoreStr} / 10</span>
                    </div>
                    <button
                      onClick={() => setShowDebtRiskModal(false)}
                      className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                </div>

                <div>
                  <h4 className="text-base sm:text-lg font-bold text-white leading-snug">
                    Let's help you live a <span className="text-[#00E0C6]">debt-free</span> life
                  </h4>
                  <p className="text-xs text-slate-200 leading-relaxed mt-0.5">
                    Debt is not only financially crippling but can also lead to anxiety and depression. Get peace of mind and let FinFix help you fix your debt.
                  </p>
                </div>

                {/* Trust Badges */}
                <div className="pt-1 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold text-slate-100">
                  <span className="px-2 py-0.5 rounded-md bg-white/10 text-slate-100 border border-white/10 flex items-center gap-1">
                    <Check className="h-3 w-3 text-[#00E0C6]" /> NCRDC3062
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-white/10 text-slate-100 border border-white/10 flex items-center gap-1">
                    <Star className="h-3 w-3 text-[#00E0C6] fill-[#00E0C6]" /> 4.64 HelloPeter
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-white/10 text-slate-100 border border-white/10 flex items-center gap-1">
                    <Star className="h-3 w-3 text-[#00E0C6] fill-[#00E0C6]" /> 4.6 Google
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-white/10 text-slate-100 border border-white/10 flex items-center gap-1">
                    <Trophy className="h-3 w-3 text-[#F7C600]" /> Top 5 Award
                  </span>
                </div>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {/* Risk Level Summary Card */}
              <div className={`p-4 rounded-xl border space-y-2 ${
                riskLevel === 'High' ? 'bg-rose-50/70 border-rose-200 text-rose-900' :
                riskLevel === 'Moderate' ? 'bg-amber-50/70 border-amber-200 text-amber-900' :
                'bg-emerald-50/70 border-emerald-200 text-emerald-900'
              }`}>
                <div className="flex justify-between items-center">
                  <span className="text-xs font-black uppercase tracking-wider font-mono">
                    Financial Debt Status
                  </span>
                  <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${badgeColor}`}>
                    {riskTitle}
                  </span>
                </div>
                <p className="text-xs font-medium leading-relaxed">
                  {riskText}
                </p>

                {/* DTI Progress Bar */}
                <div className="pt-2">
                  <div className="flex justify-between text-[10px] font-bold font-mono mb-1">
                    <span>Monthly Outlay: {formatZAR(totalDebt)}</span>
                    <span>DTI Ratio: {dtiRatio}%</span>
                  </div>
                  <div className="w-full bg-black/10 rounded-full h-2 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-500 ${
                        riskLevel === 'High' ? 'bg-rose-600' :
                        riskLevel === 'Moderate' ? 'bg-[#F5A623]' :
                        'bg-[#159B96]'
                      }`}
                      style={{ width: `${Math.min(dtiRatio, 100)}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Upsell Debt Consolidation Section */}
              {needConsolidation ? (
                <div className="bg-[#159B96]/10 border border-[#159B96]/30 rounded-xl p-4 space-y-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[#159B96]" />
                    <h4 className="text-xs font-extrabold text-[#252525] uppercase tracking-wider">
                      FinFix Consolidation Savings
                    </h4>
                  </div>
                  <p className="text-xs text-[#252525] leading-relaxed">
                    By restructuring your loans through FinFix into a single managed facility, you could reduce monthly repayments by up to <strong className="text-[#159B96] font-bold">{formatZAR(estSavings)}</strong> each month.
                  </p>
                </div>
              ) : (
                <div className="bg-neutral-50 border border-neutral-200 rounded-xl p-3.5 space-y-1 text-xs text-neutral-600">
                  <p className="font-semibold text-[#252525]">Low Debt Ratio</p>
                  <p>Your current debt ratio is healthy. If you would like a FinFix financial specialist to review your interest rates, feel free to request a quick call below.</p>
                </div>
              )}

              {/* Contact Prompt / Lead Form */}
              <div className="border-t border-neutral-200 pt-4 space-y-3">
                <div className="flex items-center gap-2">
                  <PhoneCall className="h-4 w-4 text-[#159B96]" />
                  <h4 className="text-xs font-bold text-[#252525] uppercase tracking-wider">
                    Request a Call Back from FinFix
                  </h4>
                </div>
                <p className="text-xs text-neutral-500">
                  Submit your contact info and a certified FinFix debt specialist will contact you during your preferred time window.
                </p>

                {leadSent ? (
                  <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-medium space-y-1">
                    <div className="flex items-center gap-2 font-bold text-emerald-900">
                      <Check className="h-4 w-4 text-emerald-600" />
                      <span>Request Received by FinFix</span>
                    </div>
                    <p>Thank you! A FinFix advisor will call you during your requested time slot.</p>
                  </div>
                ) : (
                  <form onSubmit={handleSendLeadInfo} className="space-y-3 text-xs">
                    {leadError && (
                      <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs font-semibold">
                        {leadError}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-600 mb-1">First Name *</label>
                        <input
                          type="text"
                          value={leadFirstName}
                          onChange={e => setLeadFirstName(e.target.value)}
                          required
                          placeholder="First Name"
                          className="w-full px-3 py-2 border border-neutral-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#159B96]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Surname *</label>
                        <input
                          type="text"
                          value={leadSurname}
                          onChange={e => setLeadSurname(e.target.value)}
                          required
                          placeholder="Surname"
                          className="w-full px-3 py-2 border border-neutral-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#159B96]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-600 mb-1">City *</label>
                        <input
                          type="text"
                          value={leadCity}
                          onChange={e => setLeadCity(e.target.value)}
                          required
                          placeholder="e.g. Johannesburg, Cape Town"
                          className="w-full px-3 py-2 border border-neutral-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#159B96]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Phone Number *</label>
                        <input
                          type="text"
                          value={leadPhone}
                          onChange={e => setLeadPhone(e.target.value)}
                          required
                          placeholder="e.g. 082 123 4567"
                          className="w-full px-3 py-2 border border-neutral-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#159B96] font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Email</label>
                        <input
                          type="email"
                          value={leadEmail}
                          onChange={e => setLeadEmail(e.target.value)}
                          placeholder="Your email"
                          className="w-full px-3 py-2 border border-neutral-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#159B96]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Preferred Time</label>
                        <select
                          value={leadTime}
                          onChange={e => setLeadTime(e.target.value)}
                          className="w-full px-3 py-2 border border-neutral-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#159B96]"
                        >
                          <option value="Morning (09:00 - 12:00)">Morning (09:00 - 12:00)</option>
                          <option value="Afternoon (12:00 - 16:00)">Afternoon (12:00 - 16:00)</option>
                          <option value="Evening (16:00 - 19:00)">Evening (16:00 - 19:00)</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Optional Notes</label>
                      <input
                        type="text"
                        value={leadNotes}
                        onChange={e => setLeadNotes(e.target.value)}
                        placeholder="e.g. Consolidate vehicle finance and credit card"
                        className="w-full px-3 py-2 border border-neutral-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#159B96]"
                      />
                    </div>

                    {/* FinFix Consent Disclaimer */}
                    <div className="text-[10px] text-neutral-500 leading-snug bg-neutral-50 border border-neutral-200/90 p-2.5 rounded-xl flex items-start gap-2">
                      <input
                        type="checkbox"
                        required
                        id="finfix-consent-checkbox"
                        className="mt-0.5 rounded border-neutral-300 text-[#159B96] focus:ring-[#159B96] shrink-0 cursor-pointer"
                      />
                      <label htmlFor="finfix-consent-checkbox" className="cursor-pointer select-none">
                        I consent to Budget Bro sharing my name, contact details, and debt information above with FinFix, a certified debt consultation partner, so they can contact me about my options. I understand I can withdraw this consent at any time.
                      </label>
                    </div>

                    <div className="pt-2 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowDebtRiskModal(false)}
                        className="px-4 py-2.5 rounded-xl text-xs font-bold text-neutral-600 hover:bg-neutral-100 transition-colors"
                      >
                        Close
                      </button>
                      <button
                        type="submit"
                        disabled={submittingLead}
                        className="px-6 py-2.5 rounded-xl text-xs font-black bg-gradient-to-r from-[#F7C600] to-[#F5A623] hover:from-[#F5A623] hover:to-[#F7C600] text-[#252525] uppercase tracking-wide shadow-md transition-all flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer border border-white/20"
                      >
                        {submittingLead ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#252525]" />
                            <span>Sending to FinFix...</span>
                          </>
                        ) : (
                          <span>Submit Request</span>
                        )}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Envestpro Financial Planning Modal */}
      {showEnvestproModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden relative animate-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col">
            {/* Full-Width Envestpro Header Block */}
            <div className="overflow-hidden relative bg-[#1B2A52] text-white p-5 space-y-3 shrink-0 border-b border-[#E0A458]/30">
              {/* Radial Accent */}
              <div className="absolute -right-12 -top-12 w-48 h-48 bg-[#E0A458]/10 rounded-full blur-2xl pointer-events-none" />

              <div className="relative z-10 space-y-2.5">
                <div className="flex items-center justify-between">
                  <img
                    src={envestproInvertedLogo}
                    alt="Envestpro Financial Services"
                    className="h-10 w-auto object-contain"
                  />
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#E0A458]/20 text-[#E0A458] border border-[#E0A458]/30">
                      FSP #42828
                    </span>
                    <button
                      onClick={() => setShowEnvestproModal(false)}
                      className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                </div>

                <div>
                  <h4 className="text-base sm:text-lg font-bold text-white leading-snug">
                    Personalised <span className="text-[#E0A458]">Financial Planning</span> & Cover
                  </h4>
                  <p className="text-xs text-slate-200 leading-relaxed mt-0.5">
                    Request a free, no-obligation portfolio review with an Envestpro advisor tailored to your family's savings, healthcare, and life cover needs.
                  </p>
                </div>

                {/* Service Pills / Badges */}
                <div className="pt-1 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold text-slate-100">
                  <span className="px-2 py-0.5 rounded-md bg-white/10 text-slate-100 border border-white/10 flex items-center gap-1">
                    <Check className="h-3 w-3 text-[#E0A458]" /> Medical Aid & Gap
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-white/10 text-slate-100 border border-white/10 flex items-center gap-1">
                    <ShieldAlert className="h-3 w-3 text-[#E0A458]" /> Life & Disability
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-white/10 text-slate-100 border border-white/10 flex items-center gap-1">
                    <Sparkles className="h-3 w-3 text-[#E0A458]" /> Tax-Free Savings & RA
                  </span>
                </div>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1">

              {envestproSent ? (
                <div className="p-5 bg-[#1B2A52]/5 border border-[#1B2A52]/20 rounded-2xl text-[#1B2A52] text-xs font-medium space-y-2">
                  <div className="flex items-center gap-2 font-black text-sm text-[#1B2A52]">
                    <Check className="h-5 w-5 text-[#E0A458]" />
                    <span>Request Received by Envestpro!</span>
                  </div>
                  <p className="leading-relaxed">
                    Thank you! An authorised Envestpro financial advisor will contact you during your preferred time window to review your financial planning options.
                  </p>
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => setShowEnvestproModal(false)}
                      className="px-5 py-2 bg-[#1B2A52] hover:bg-[#152040] text-white font-bold rounded-xl text-xs cursor-pointer"
                    >
                      Close Window
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleEnvestproSubmit} className="space-y-4 text-xs">
                  {envestproError && (
                    <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-semibold">
                      {envestproError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-neutral-700 mb-1">First Name *</label>
                      <input
                        type="text"
                        value={envestproFirstName}
                        onChange={e => setEnvestproFirstName(e.target.value)}
                        required
                        placeholder="First Name"
                        className="w-full px-3 py-2 border border-neutral-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#E0A458]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-neutral-700 mb-1">Surname *</label>
                      <input
                        type="text"
                        value={envestproSurname}
                        onChange={e => setEnvestproSurname(e.target.value)}
                        required
                        placeholder="Surname"
                        className="w-full px-3 py-2 border border-neutral-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#E0A458]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-neutral-700 mb-1">City *</label>
                      <input
                        type="text"
                        value={envestproCity}
                        onChange={e => setEnvestproCity(e.target.value)}
                        required
                        placeholder="e.g. Pretoria, Cape Town"
                        className="w-full px-3 py-2 border border-neutral-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#E0A458]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-neutral-700 mb-1">Phone Number *</label>
                      <input
                        type="text"
                        value={envestproPhone}
                        onChange={e => setEnvestproPhone(e.target.value)}
                        required
                        placeholder="e.g. 082 123 4567"
                        className="w-full px-3 py-2 border border-neutral-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#E0A458] font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-neutral-700 mb-1">Email</label>
                      <input
                        type="email"
                        value={envestproEmail}
                        onChange={e => setEnvestproEmail(e.target.value)}
                        placeholder="Your email"
                        className="w-full px-3 py-2 border border-neutral-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#E0A458]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-neutral-700 mb-1">Preferred Time</label>
                      <select
                        value={envestproTime}
                        onChange={e => setEnvestproTime(e.target.value)}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#E0A458]"
                      >
                        <option value="Morning (09:00 - 12:00)">Morning (09:00 - 12:00)</option>
                        <option value="Afternoon (12:00 - 16:00)">Afternoon (12:00 - 16:00)</option>
                        <option value="Evening (16:00 - 18:00)">Evening (16:00 - 18:00)</option>
                      </select>
                    </div>
                  </div>

                  {/* Services Selection */}
                  <div>
                    <label className="block text-[11px] font-bold text-neutral-700 mb-1.5">Interested Services</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {[
                        'Savings & Investments',
                        'Medical Aid & Gap Cover',
                        'Life & Disability Cover',
                        'Retirement Planning',
                        'Estate & Will Planning'
                      ].map(srv => {
                        const isChecked = envestproServices.includes(srv);
                        return (
                          <label
                            key={srv}
                            className={`flex items-center gap-2 p-2 rounded-xl border text-xs cursor-pointer transition-all ${
                              isChecked
                                ? 'bg-[#1B2A52]/10 border-[#E0A458] text-[#1B2A52] font-bold'
                                : 'bg-neutral-50 border-neutral-200 text-neutral-600 hover:bg-neutral-100'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {
                                if (isChecked) {
                                  setEnvestproServices(envestproServices.filter(s => s !== srv));
                                } else {
                                  setEnvestproServices([...envestproServices, srv]);
                                }
                              }}
                              className="rounded border-neutral-300 text-[#E0A458] focus:ring-[#E0A458]"
                            />
                            <span>{srv}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-neutral-700 mb-1">Optional Notes</label>
                    <input
                      type="text"
                      value={envestproNotes}
                      onChange={e => setEnvestproNotes(e.target.value)}
                      placeholder="e.g. Compare Bonitas medical aid options"
                      className="w-full px-3 py-2 border border-neutral-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#E0A458]"
                    />
                  </div>

                  {/* Consent Disclaimer */}
                  <div className="text-[10px] text-neutral-500 leading-snug bg-neutral-50 border border-neutral-200 p-2.5 rounded-xl flex items-start gap-2">
                    <input
                      type="checkbox"
                      checked={envestproConsent}
                      onChange={e => setEnvestproConsent(e.target.checked)}
                      id="envestpro-consent-checkbox"
                      className="mt-0.5 rounded border-neutral-300 text-[#E0A458] focus:ring-[#E0A458] shrink-0 cursor-pointer"
                    />
                    <label htmlFor="envestpro-consent-checkbox" className="cursor-pointer select-none">
                      I consent to Budget Bro sharing my details above with Envestpro Financial Services (FSP #42828), an authorised financial services provider, to contact me regarding my financial planning options.
                    </label>
                  </div>

                  <div className="pt-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowEnvestproModal(false)}
                      className="px-4 py-2.5 rounded-xl text-xs font-bold text-neutral-600 hover:bg-neutral-100 transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={envestproSubmitting}
                      className="px-6 py-2.5 rounded-xl text-xs font-black bg-[#E0A458] hover:bg-[#d09347] text-[#1B2A52] uppercase tracking-wide shadow-md transition-all flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      {envestproSubmitting ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1B2A52]" />
                          <span>Submitting...</span>
                        </>
                      ) : (
                        <span>Submit Consultation Request</span>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
