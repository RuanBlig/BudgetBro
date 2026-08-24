import React, { useState, useEffect } from 'react';
import { useLocation } from 'wouter';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Plus, UploadCloud, Sparkles, BookOpen, AlertCircle, Trash2, 
  ArrowRight, ShieldAlert, FileText, ChevronRight, CheckCircle, 
  TrendingUp, Wallet, Percent, CircleDollarSign, Copy,
  Edit3, Check, X, Crown, Zap, Shield, Calendar
} from 'lucide-react';
import { Budget, BudgetType, MONTHS } from '../types.js';
import { formatZAR, getAuthHeader } from '../utils.js';

interface DashboardProps {
  user: any;
  onUpdateUser?: (updated: any) => void;
}

export default function Dashboard({ user, onUpdateUser }: DashboardProps) {
  const [, setLocation] = useLocation();
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);

  // Business Upgrade Modal State
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgrading, setUpgrading] = useState(false);

  const handleUpgradeToBusiness = async () => {
    setUpgrading(true);
    try {
      const res = await fetch('/api/auth/upgrade-business', {
        method: 'POST',
        headers: getAuthHeader()
      });
      const data = await res.json();
      if (res.ok && data.user) {
        if (onUpdateUser) onUpdateUser(data.user);
        setShowUpgradeModal(false);
        setBudgetType('business');
        setAiBudgetType('business');
      } else {
        alert(data.error || 'Failed to upgrade account');
      }
    } catch (err) {
      console.error('Upgrade error', err);
      alert('An error occurred during account upgrade');
    } finally {
      setUpgrading(false);
    }
  };

  // Inline Notes / Description state
  const [editingNotesId, setEditingNotesId] = useState<string | null>(null);
  const [tempNotes, setTempNotes] = useState('');
  const [savingNotesId, setSavingNotesId] = useState<string | null>(null);

  const handleSaveNotes = async (id: string, notesText: string) => {
    setSavingNotesId(id);
    try {
      const res = await fetch(`/api/budgets/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeader()
        },
        body: JSON.stringify({ notes: notesText.trim() })
      });
      if (res.ok) {
        // Update state locally
        setBudgets(prev => prev.map(b => b.id === id ? { ...b, notes: notesText.trim() } : b));
        setEditingNotesId(null);
      } else {
        console.error("Failed to save notes");
        alert("Failed to save notes. Please try again.");
      }
    } catch (err) {
      console.error("Error saving notes", err);
      alert("Error saving notes. Please try again.");
    } finally {
      setSavingNotesId(null);
    }
  };
  
  // Create Manual Budget state
  const [showManualForm, setShowManualForm] = useState(false);
  const [budgetName, setBudgetName] = useState('');
  const [budgetType, setBudgetType] = useState<BudgetType>('personal');
  const [selectedMonth, setSelectedMonth] = useState('July');
  const [selectedYear, setSelectedYear] = useState('2026');
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  // New creation features
  const [activeTab, setActiveTab] = useState<'blank' | 'clone' | 'upload_budget' | 'upload_statement'>('blank');
  const [cloneSourceId, setCloneSourceId] = useState('');

  // AI Upload Flow state
  const [showAiFlow, setShowAiFlow] = useState(false);
  const [aiStep, setAiStep] = useState(1); // 1: Upload, 2: Process/Extract, 3: Categorise/Preview, 4: Finish
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [statementPersonalFile, setStatementPersonalFile] = useState<File | null>(null);
  const [statementBusinessFile, setStatementBusinessFile] = useState<File | null>(null);
  const [statementFromDate, setStatementFromDate] = useState('');
  const [statementToDate, setStatementToDate] = useState('');
  const [personalDragOver, setPersonalDragOver] = useState(false);
  const [businessDragOver, setBusinessDragOver] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [extracting, setExtracting] = useState(false);
  
  // AI extraction results
  const [extractedTransactions, setExtractedTransactions] = useState<any[]>([]);
  const [extractedPeriod, setExtractedPeriod] = useState<any>({ startDate: '', endDate: '' });
  const [categorizedItems, setCategorizedItems] = useState<any[]>([]);
  const [aiBudgetName, setAiBudgetName] = useState('');
  const [aiBudgetType, setAiBudgetType] = useState<BudgetType>('personal');
  const [dragOver, setDragOver] = useState(false);

  // Stat summary states
  const [stats, setStats] = useState({
    income: 0,
    spent: 0,
    savings: 0,
    remaining: 0
  });

  const fetchBudgetsAndStats = async () => {
    try {
      const res = await fetch('/api/budgets', {
        headers: getAuthHeader()
      });
      if (res.ok) {
        const budgetsData = await res.json();
        setBudgets(budgetsData);

        // Fetch detailed items for each budget to compute aggregated stats
        let totalIncome = 0;
        let totalSpent = 0;
        let totalSavings = 0;

        for (const b of budgetsData) {
          const detailRes = await fetch(`/api/budgets/${b.id}`, {
            headers: getAuthHeader()
          });
          if (detailRes.ok) {
            const detail = await detailRes.json();
            detail.sections.forEach((sec: any) => {
              const isIncomeSection = sec.title.toLowerCase().includes('take-home pay') || 
                                      sec.title.toLowerCase().includes('revenue');
              const isSavingsSection = sec.title.toLowerCase().includes('savings') || 
                                       sec.title.toLowerCase().includes('draw') || 
                                       sec.title.toLowerCase().includes('profit');
              
              sec.items.forEach((item: any) => {
                if (item.active === false) return;
                if (isIncomeSection) {
                  totalIncome += item.amount;
                } else if (isSavingsSection) {
                  totalSavings += item.amount;
                } else {
                  totalSpent += item.amount;
                }
              });
            });
          }
        }

        setStats({
          income: totalIncome,
          spent: totalSpent,
          savings: totalSavings,
          remaining: totalIncome - totalSpent - totalSavings
        });
      }
    } catch (err) {
      console.error("Error fetching dashboard data", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBudgetsAndStats();
  }, []);

  const handleCreateManualBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!budgetName) {
      setCreateError('Please give your budget a name.');
      return;
    }

    setCreating(true);
    setCreateError('');
    try {
      const res = await fetch('/api/budgets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeader()
        },
        body: JSON.stringify({
          name: budgetName,
          month: selectedMonth,
          year: parseInt(selectedYear),
          budgetType
        })
      });

      if (res.ok) {
        const newBudget = await res.json();
        setLocation(`/budget/${newBudget.id}`);
      } else {
        const data = await res.json();
        setCreateError(data.error || 'Failed to create budget.');
      }
    } catch (err) {
      setCreateError('Network error. Please try again.');
    } finally {
      setCreating(false);
    }
  };

  const handleCloneBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloneSourceId) {
      setCreateError('Please select a budget to clone.');
      return;
    }
    if (!budgetName) {
      setCreateError('Please give your new budget a name.');
      return;
    }

    setCreating(true);
    setCreateError('');
    try {
      // Step 1: Create the new budget base
      const res = await fetch('/api/budgets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeader()
        },
        body: JSON.stringify({
          name: budgetName,
          month: selectedMonth,
          year: parseInt(selectedYear),
          budgetType
        })
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to create budget base.');
      }

      const newBudget = await res.json();

      // Step 2: Fetch items and sections of the source budget
      const sourceRes = await fetch(`/api/budgets/${cloneSourceId}`, {
        headers: getAuthHeader()
      });
      if (!sourceRes.ok) {
        throw new Error('Failed to fetch source budget data.');
      }
      const sourceData = await sourceRes.json();

      // Step 3: Map cloned items to new sections
      const itemsToSave: any[] = [];
      sourceData.sections.forEach((srcSec: any) => {
        // Find corresponding section in the new budget
        const destSec = newBudget.sections.find((s: any) => s.title.toLowerCase() === srcSec.title.toLowerCase());
        if (destSec) {
          srcSec.items.forEach((item: any) => {
            itemsToSave.push({
              sectionId: destSec.id,
              label: item.label,
              amount: item.amount,
              tag: item.tag,
              category: item.category,
              sortOrder: item.sortOrder
            });
          });
        }
      });

      // Step 4: Batch save the items
      if (itemsToSave.length > 0) {
        const itemsRes = await fetch(`/api/budgets/${newBudget.id}/items`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...getAuthHeader()
          },
          body: JSON.stringify({ items: itemsToSave })
        });
        if (!itemsRes.ok) {
          throw new Error('Failed to save cloned items.');
        }
      }

      setLocation(`/budget/${newBudget.id}`);
    } catch (err: any) {
      setCreateError(err.message || 'Error cloning budget.');
    } finally {
      setCreating(false);
    }
  };

  const handleUploadOldBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) {
      setCreateError('Please upload a budget file.');
      return;
    }
    if (!budgetName) {
      setCreateError('Please give your budget a name.');
      return;
    }

    setCreating(true);
    setCreateError('');
    try {
      // Case A: JSON file
      if (uploadFile.name.endsWith('.json')) {
        const reader = new FileReader();
        const textPromise = new Promise<string>((resolve) => {
          reader.onload = () => resolve(reader.result as string);
          reader.readAsText(uploadFile);
        });
        const fileContent = await textPromise;
        const imported = JSON.parse(fileContent);

        if (imported.type !== 'budget_bro_export' || !imported.sections) {
          throw new Error('Invalid BudgetBro export JSON file.');
        }

        // 1. Create the base budget
        const bRes = await fetch('/api/budgets', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...getAuthHeader()
          },
          body: JSON.stringify({
            name: budgetName,
            month: selectedMonth,
            year: parseInt(selectedYear),
            budgetType: imported.budget.budgetType || budgetType
          })
        });

        if (!bRes.ok) {
          throw new Error('Failed to create budget base.');
        }
        const newBudget = await bRes.json();

        // 2. Map items to sections
        const itemsToSave: any[] = [];
        imported.sections.forEach((srcSec: any) => {
          const destSec = newBudget.sections.find((s: any) => s.title.toLowerCase() === srcSec.title.toLowerCase());
          if (destSec && srcSec.items) {
            srcSec.items.forEach((item: any) => {
              itemsToSave.push({
                sectionId: destSec.id,
                label: item.label,
                amount: item.amount,
                tag: item.tag || 'Planned',
                category: item.category || 'General',
                sortOrder: item.sortOrder
              });
            });
          }
        });

        // 3. Save the items
        if (itemsToSave.length > 0) {
          const itemsRes = await fetch(`/api/budgets/${newBudget.id}/items`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...getAuthHeader()
            },
            body: JSON.stringify({ items: itemsToSave })
          });
          if (!itemsRes.ok) {
            throw new Error('Failed to populate budget items.');
          }
        }

        setLocation(`/budget/${newBudget.id}`);
      } else {
        // Case B: PDF/CSV/TXT - processed by Gemini AI!
        setExtracting(true);
        
        // 1. Convert file to base64
        const reader = new FileReader();
        const base64Promise = new Promise<string>((resolve) => {
          reader.onload = () => {
            const result = reader.result as string;
            resolve(result.split(',')[1]);
          };
          reader.readAsDataURL(uploadFile);
        });
        const base64File = await base64Promise;

        // Determine mime type
        let fileMime = uploadFile.type || 'text/plain';
        if (uploadFile.name.endsWith('.csv')) fileMime = 'text/csv';
        if (uploadFile.name.endsWith('.txt')) fileMime = 'text/plain';

        // 2. Call AI parsing endpoint
        const aiRes = await fetch('/api/upload/parse-old-budget', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...getAuthHeader()
          },
          body: JSON.stringify({
            file: base64File,
            fileType: fileMime,
            budgetType
          })
        });

        if (!aiRes.ok) {
          const data = await aiRes.json();
          throw new Error(data.error || 'Gemini failed to parse old budget document.');
        }

        const responseData = await aiRes.json();
        const extractedItems = responseData.categorizedItems || [];

        // 3. Create the base budget
        const bRes = await fetch('/api/budgets', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...getAuthHeader()
          },
          body: JSON.stringify({
            name: budgetName,
            month: selectedMonth,
            year: parseInt(selectedYear),
            budgetType
          })
        });

        if (!bRes.ok) {
          throw new Error('Failed to create budget base.');
        }
        const newBudget = await bRes.json();

        // 4. Map items
        const itemsToSave: any[] = [];
        extractedItems.forEach((cItem: any) => {
          const section = newBudget.sections.find((s: any) => s.title.toLowerCase() === cItem.sectionTitle.toLowerCase());
          if (section) {
            itemsToSave.push({
              sectionId: section.id,
              label: cItem.label,
              amount: cItem.amount,
              tag: cItem.tag,
              category: cItem.category
            });
          }
        });

        // 5. Save the items
        if (itemsToSave.length > 0) {
          const itemsRes = await fetch(`/api/budgets/${newBudget.id}/items`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...getAuthHeader()
            },
            body: JSON.stringify({ items: itemsToSave })
          });
          if (!itemsRes.ok) {
            throw new Error('Failed to populate budget items.');
          }
        }

        setLocation(`/budget/${newBudget.id}`);
      }
    } catch (err: any) {
      setCreateError(err.message || 'Error parsing and creating budget.');
    } finally {
      setCreating(false);
      setExtracting(false);
    }
  };

  const confirmDeleteBudget = (id: string, e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent clicking the card
    setDeleteConfirmId(id);
  };

  const executeDeleteBudget = async () => {
    if (!deleteConfirmId) return;
    const id = deleteConfirmId;
    setDeleteConfirmId(null);
    
    // Optimistic UI update
    const previousBudgets = [...budgets];
    setBudgets(prev => prev.filter(b => b.id !== id));

    try {
      const res = await fetch(`/api/budgets/${id}`, {
        method: 'DELETE',
        headers: getAuthHeader()
      });
      if (!res.ok) {
        throw new Error('Failed to delete');
      }
      // Re-fetch stats
      fetchBudgetsAndStats();
    } catch (err) {
      // Revert if API fails
      setBudgets(previousBudgets);
    }
  };

  const handleDuplicateBudget = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent clicking the card
    if (duplicatingId) return;
    setDuplicatingId(id);

    try {
      // Step 1: Fetch details of the source budget
      const sourceRes = await fetch(`/api/budgets/${id}`, {
        headers: getAuthHeader()
      });
      if (!sourceRes.ok) {
        throw new Error('Failed to fetch source budget details');
      }
      const sourceData = await sourceRes.json();

      // Step 2: Create a duplicated base budget
      const res = await fetch('/api/budgets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeader()
        },
        body: JSON.stringify({
          name: `${sourceData.name} (Copy)`,
          month: sourceData.month,
          year: sourceData.year,
          budgetType: sourceData.budgetType
        })
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to create budget copy base');
      }

      const newBudget = await res.json();

      // Step 3: Map cloned items to new sections
      const itemsToSave: any[] = [];
      sourceData.sections.forEach((srcSec: any) => {
        const destSec = newBudget.sections.find((s: any) => s.title.toLowerCase() === srcSec.title.toLowerCase());
        if (destSec) {
          srcSec.items.forEach((item: any) => {
            itemsToSave.push({
              sectionId: destSec.id,
              label: item.label,
              amount: item.amount,
              tag: item.tag || 'Planned',
              category: item.category || 'General',
              sortOrder: item.sortOrder || 0
            });
          });
        }
      });

      // Step 4: Save items in batch if any
      if (itemsToSave.length > 0) {
        const itemsRes = await fetch(`/api/budgets/${newBudget.id}/items`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...getAuthHeader()
          },
          body: JSON.stringify({ items: itemsToSave })
        });
        if (!itemsRes.ok) {
          throw new Error('Failed to save duplicated items.');
        }
      }

      // Refresh the budget list & stats
      await fetchBudgetsAndStats();
    } catch (err) {
      console.error("Error duplicating budget:", err);
      alert("Error duplicating budget. Please try again.");
    } finally {
      setDuplicatingId(null);
    }
  };

  // AI Upload File drag/drop
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => {
    setDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      const isStatementTab = activeTab === 'upload_statement';
      
      if (isStatementTab) {
        if (file.type === 'application/pdf') {
          setUploadFile(file);
          setUploadError('');
        } else {
          setUploadError('Only PDF bank statements are supported for AI statement import.');
        }
      } else {
        // Upload old budget tab
        const isAllowed = file.name.endsWith('.json') || 
                          file.name.endsWith('.pdf') || 
                          file.name.endsWith('.csv') || 
                          file.name.endsWith('.txt');
        if (isAllowed) {
          setUploadFile(file);
          setUploadError('');
          // Auto fill name from file name
          const cleanName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
          setBudgetName(cleanName.replace(/_/g, ' '));
        } else {
          setUploadError('Please upload a budget file in .json, .pdf, .csv, or .txt format.');
        }
      }
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const isStatementTab = activeTab === 'upload_statement';
      
      if (isStatementTab) {
        if (file.type === 'application/pdf') {
          setUploadFile(file);
          setUploadError('');
        } else {
          setUploadError('Only PDF bank statements are supported for AI statement import.');
        }
      } else {
        // Upload old budget tab
        const isAllowed = file.name.endsWith('.json') || 
                          file.name.endsWith('.pdf') || 
                          file.name.endsWith('.csv') || 
                          file.name.endsWith('.txt');
        if (isAllowed) {
          setUploadFile(file);
          setUploadError('');
          // Auto fill name from file name
          const cleanName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
          setBudgetName(cleanName.replace(/_/g, ' '));
        } else {
          setUploadError('Please upload a budget file in .json, .pdf, .csv, or .txt format.');
        }
      }
    }
  };

  // AI Pipeline Runner
  const runAiPipeline = async () => {
    if (!statementPersonalFile && !statementBusinessFile) {
      setUploadError('Please upload at least one bank statement (Personal or Business).');
      return;
    }
    
    setExtracting(true);
    setUploadError('');
    setAiStep(2); // Jump to extracting screen

    try {
      const getBase64 = (file: File): Promise<string> => {
        return new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => {
            const result = reader.result as string;
            resolve(result.split(',')[1]);
          };
          reader.readAsDataURL(file);
        });
      };

      let personalTransactions: any[] = [];
      let businessTransactions: any[] = [];
      const startDates: Date[] = [];
      const endDates: Date[] = [];

      const promises: Promise<any>[] = [];

      if (statementPersonalFile) {
        promises.push((async () => {
          const base64 = await getBase64(statementPersonalFile);
          const res = await fetch('/api/upload/extract', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...getAuthHeader()
            },
            body: JSON.stringify({ file: base64 })
          });
          if (!res.ok) {
            const err = await res.json();
            throw new Error(`Personal Statement: ${err.error || 'Extraction failed'}`);
          }
          const data = await res.json();
          personalTransactions = (data.transactions || []).map((t: any) => ({
            ...t,
            description: `${t.description} (Personal)`
          }));
          if (data.period?.startDate) startDates.push(new Date(data.period.startDate));
          if (data.period?.endDate) endDates.push(new Date(data.period.endDate));
        })());
      }

      if (statementBusinessFile) {
        promises.push((async () => {
          const base64 = await getBase64(statementBusinessFile);
          const res = await fetch('/api/upload/extract', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...getAuthHeader()
            },
            body: JSON.stringify({ file: base64 })
          });
          if (!res.ok) {
            const err = await res.json();
            throw new Error(`Business Statement: ${err.error || 'Extraction failed'}`);
          }
          const data = await res.json();
          businessTransactions = (data.transactions || []).map((t: any) => ({
            ...t,
            description: `${t.description} (Business)`
          }));
          if (data.period?.startDate) startDates.push(new Date(data.period.startDate));
          if (data.period?.endDate) endDates.push(new Date(data.period.endDate));
        })());
      }

      await Promise.all(promises);

      const mergedTransactions = [...personalTransactions, ...businessTransactions];

      if (mergedTransactions.length === 0) {
        throw new Error('No transactions could be extracted from the uploaded statement(s).');
      }

      // Filter transactions by date range if specified by user
      let filteredTransactions = mergedTransactions;
      if (statementFromDate || statementToDate) {
        const parseTransactionDate = (dStr: string): number | null => {
          if (!dStr) return null;
          let parsed = new Date(dStr);
          if (!isNaN(parsed.getTime())) return parsed.getTime();

          const parts = dStr.split(/[\/\-\.]/);
          if (parts.length === 3) {
            if (parts[0].length === 4) {
              parsed = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
              if (!isNaN(parsed.getTime())) return parsed.getTime();
            }
            if (parts[2].length === 4) {
              parsed = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
              if (!isNaN(parsed.getTime())) return parsed.getTime();
            }
          }
          return null;
        };

        const fromTime = statementFromDate ? new Date(statementFromDate).getTime() : null;
        const toTime = statementToDate ? new Date(statementToDate + 'T23:59:59').getTime() : null;

        filteredTransactions = mergedTransactions.filter(t => {
          if (!t.date) return true;
          const tTime = parseTransactionDate(t.date);
          if (tTime === null) return true;
          if (fromTime && tTime < fromTime) return false;
          if (toTime && tTime > toTime) return false;
          return true;
        });

        if (filteredTransactions.length === 0) {
          throw new Error(`No transactions were found between ${statementFromDate || 'start date'} and ${statementToDate || 'end date'}. Please adjust your statement date range filter.`);
        }
      }

      setExtractedTransactions(filteredTransactions);

      // Determine period boundaries
      let minDateStr = statementFromDate;
      let maxDateStr = statementToDate;
      if (!minDateStr && startDates.length > 0) {
        const validDates = startDates.filter(d => !isNaN(d.getTime()));
        if (validDates.length > 0) {
          const minDate = new Date(Math.min(...validDates.map(d => d.getTime())));
          minDateStr = minDate.toISOString().split('T')[0];
        }
      }
      if (!maxDateStr && endDates.length > 0) {
        const validDates = endDates.filter(d => !isNaN(d.getTime()));
        if (validDates.length > 0) {
          const maxDate = new Date(Math.max(...validDates.map(d => d.getTime())));
          maxDateStr = maxDate.toISOString().split('T')[0];
        }
      }

      const calculatedPeriod = {
        startDate: minDateStr || new Date().toISOString().split('T')[0],
        endDate: maxDateStr || new Date().toISOString().split('T')[0]
      };
      setExtractedPeriod(calculatedPeriod);

      // Construct dynamic suggested budget name
      const startD = new Date(calculatedPeriod.startDate);
      const monthName = !isNaN(startD.getTime()) ? MONTHS[startD.getMonth()] : MONTHS[new Date().getMonth()];
      const yearVal = !isNaN(startD.getTime()) ? startD.getFullYear() : new Date().getFullYear();
      
      let defaultName = `Statement ${monthName} ${yearVal}`;
      if (statementPersonalFile && statementBusinessFile) {
        defaultName = `Combined ${monthName} ${yearVal}`;
      } else if (statementBusinessFile) {
        defaultName = `Business ${monthName} ${yearVal}`;
      }
      setAiBudgetName(defaultName);
      setSelectedMonth(monthName);
      setSelectedYear(yearVal.toString());

      // Call categorise API with filtered transactions
      const categoriseRes = await fetch('/api/upload/categorise', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeader()
        },
        body: JSON.stringify({
          transactions: filteredTransactions,
          budgetType: aiBudgetType,
          period: `${calculatedPeriod.startDate} to ${calculatedPeriod.endDate}`
        })
      });

      if (!categoriseRes.ok) {
        throw new Error('Failed to categorise extracted transactions.');
      }

      const categorization = await categoriseRes.json();
      setCategorizedItems(categorization.categorizedItems || []);
      setAiStep(3); // Go to Preview page

    } catch (err: any) {
      console.error(err);
      setUploadError(err.message || 'Error parsing statement. Please try again.');
      setAiStep(1); // Return to upload
    } finally {
      setExtracting(false);
    }
  };

  const handleConfirmAiBudget = async () => {
    setCreating(true);
    try {
      // 1. Create the base budget
      const res = await fetch('/api/budgets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeader()
        },
        body: JSON.stringify({
          name: aiBudgetName,
          month: selectedMonth,
          year: parseInt(selectedYear),
          budgetType: aiBudgetType
        })
      });

      if (!res.ok) {
        throw new Error('Failed to create budget base');
      }

      const newBudget = await res.json();

      // 2. Map categorized items to the correct sections of the new budget
      const itemsToSave: any[] = [];
      categorizedItems.forEach((cItem: any) => {
        // Find corresponding section created by backend
        const section = newBudget.sections.find((s: any) => s.title.toLowerCase() === cItem.sectionTitle.toLowerCase());
        if (section) {
          itemsToSave.push({
            sectionId: section.id,
            label: cItem.label,
            amount: cItem.amount,
            tag: cItem.tag,
            category: cItem.category
          });
        }
      });

      // 3. Save the items in batch
      const itemsRes = await fetch(`/api/budgets/${newBudget.id}/items`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeader()
        },
        body: JSON.stringify({ items: itemsToSave })
      });

      if (!itemsRes.ok) {
        throw new Error('Failed to populate budget items');
      }

      setLocation(`/budget/${newBudget.id}`);
    } catch (err) {
      console.error(err);
      setUploadError('Failed to save AI budget.');
    } finally {
      setCreating(false);
    }
  };

  const resetAiFlow = () => {
    setShowAiFlow(false);
    setAiStep(1);
    setUploadFile(null);
    setStatementPersonalFile(null);
    setStatementBusinessFile(null);
    setUploadError('');
    setExtractedTransactions([]);
    setCategorizedItems([]);
    setAiBudgetName('');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Welcome Banner */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold text-[#1A1A1A] tracking-tight">
            Howzit, {user.name}!
          </h1>
          <p className="text-neutral-500 text-sm">
            Welcome back to your BudgetBro cockpit. Let's manage your Randelas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!user.isBusinessOwner && (
            <button
              onClick={() => setShowUpgradeModal(true)}
              className="bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/80 px-4 py-3 rounded-xl font-bold text-xs transition-all flex items-center gap-2 cursor-pointer shadow-xs"
            >
              <Crown className="h-4 w-4 text-amber-600 fill-amber-500" />
              <span>Upgrade to Business (R249/mo)</span>
            </button>
          )}

          <button
            onClick={() => setLocation('/policies')}
            className="flex items-center space-x-2 bg-white hover:bg-neutral-100 text-neutral-800 border border-neutral-300 px-5 py-3 rounded-xl font-bold text-sm transition-all shadow-xs cursor-pointer"
          >
            <Shield className="h-4 w-4 text-emerald-600" />
            <span>Policy Vault</span>
          </button>

          <button
            onClick={() => {
              setShowManualForm(true);
              setActiveTab('blank');
              setUploadFile(null);
              setStatementPersonalFile(null);
              setStatementBusinessFile(null);
              setUploadError('');
              setCreateError('');
              setAiStep(1);
            }}
            className="flex items-center space-x-2 bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 rounded-xl font-bold text-sm transition-all shadow-md hover:shadow-lg items-center gap-2 cursor-pointer"
          >
            <Plus className="h-4 w-4 text-white" />
            <span>New Budget</span>
          </button>
        </div>
      </div>

      {/* Forms and AI wizard overlays */}
      <AnimatePresence>
        {showManualForm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          >
            <div className="bg-white rounded-[24px] max-w-2xl w-full shadow-2xl border border-[#E5E1DA] overflow-hidden my-8">
              {/* Header */}
              <div className="bg-emerald-950 p-6 text-white flex justify-between items-center border-b border-[#E5E1DA]">
                <div className="flex items-center space-x-2">
                  <Plus className="h-5 w-5 text-emerald-400" />
                  <span className="font-bold text-lg tracking-tight">
                    Create Budget
                  </span>
                </div>
                <button 
                  onClick={() => {
                    setShowManualForm(false);
                    setUploadFile(null);
                    setUploadError('');
                    setCreateError('');
                    setAiStep(1);
                  }} 
                  className="text-neutral-300 hover:text-white font-medium text-sm cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              {/* Tabs header inside the Modal (only if in step 1 of parsing) */}
              {aiStep === 1 && !extracting && (
                <div className="flex border-b border-[#E5E1DA] bg-neutral-50 px-6 overflow-x-auto scrollbar-none">
                  {[
                    { id: 'blank', label: 'Blank Budget' },
                    { id: 'upload_statement', label: 'From Bank Statement' },
                    { id: 'upload_budget', label: 'Upload Old Budget' }
                  ].map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(tab.id as any);
                        setUploadFile(null);
                        setUploadError('');
                        setCreateError('');
                        setAiStep(1);
                      }}
                      className={`px-4 py-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-all whitespace-nowrap cursor-pointer ${
                        activeTab === tab.id
                          ? 'border-emerald-600 text-emerald-600'
                          : 'border-transparent text-neutral-500 hover:text-neutral-800'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="p-8">
                {createError && (
                  <div className="bg-red-50 text-red-600 p-3.5 rounded-xl text-xs font-semibold mb-6 border border-red-100 flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
                    <span>{createError}</span>
                  </div>
                )}

                {/* 1. Blank Budget Tab */}
                {activeTab === 'blank' && (
                  <form onSubmit={handleCreateManualBudget} className="space-y-6">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      <div className="space-y-1 col-span-1 sm:col-span-2">
                        <label className="text-xs font-semibold text-neutral-500 uppercase tracking-wider block">Budget Name</label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Personal Budget July 2026"
                          value={budgetName}
                          onChange={e => setBudgetName(e.target.value)}
                          className="w-full px-4 py-3 border border-[#E5E1DA] rounded-xl text-neutral-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-neutral-500 uppercase tracking-wider block">Budget Type</label>
                        <select
                          value={budgetType}
                          onChange={e => {
                            const val = e.target.value as BudgetType;
                            if ((val === 'business' || val === 'combined') && !user.isBusinessOwner) {
                              setShowUpgradeModal(true);
                              return;
                            }
                            setBudgetType(val);
                          }}
                          className="w-full px-4 py-3 border border-[#E5E1DA] rounded-xl text-neutral-800 text-sm focus:outline-none focus:border-emerald-500 font-medium"
                        >
                          <option value="personal">Personal Budget (Free)</option>
                          <option value="business">
                            {user.isBusinessOwner ? 'Business Budget' : 'Business Budget (R249/mo - Upgrade Required)'}
                          </option>
                          <option value="combined">
                            {user.isBusinessOwner ? 'Combined (Business + Personal)' : 'Combined (Business + Personal) (R249/mo - Upgrade Required)'}
                          </option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-neutral-500 uppercase tracking-wider block">Month</label>
                        <select
                          value={selectedMonth}
                          onChange={e => setSelectedMonth(e.target.value)}
                          className="w-full px-4 py-3 border border-[#E5E1DA] rounded-xl text-neutral-800 text-sm focus:outline-none focus:border-emerald-500"
                        >
                          {MONTHS.map(m => <option key={m} value={m}>{m}</option>)}
                        </select>
                      </div>

                      <div className="space-y-1 col-span-1 sm:col-span-2">
                        <label className="text-xs font-semibold text-neutral-500 uppercase tracking-wider block">Year</label>
                        <input
                          type="number"
                          value={selectedYear}
                          onChange={e => setSelectedYear(e.target.value)}
                          className="w-full px-4 py-3 border border-[#E5E1DA] rounded-xl text-neutral-800 text-sm focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end gap-3 pt-4 border-t border-[#E5E1DA]">
                      <button
                        type="button"
                        onClick={() => setShowManualForm(false)}
                        className="px-4 py-2 text-sm font-semibold text-neutral-500 hover:text-neutral-800"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={creating}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2.5 px-6 rounded-xl text-sm transition-colors cursor-pointer"
                      >
                        {creating ? 'Creating...' : 'Create Budget'}
                      </button>
                    </div>
                  </form>
                )}

                {/* 2. Clone Previous Budget Tab */}
                {activeTab === 'clone' && (
                  <form onSubmit={handleCloneBudget} className="space-y-6">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      <div className="space-y-1 col-span-1 sm:col-span-2">
                        <label className="text-xs font-semibold text-neutral-500 uppercase tracking-wider block">Select Budget to Clone</label>
                        <select
                          required
                          value={cloneSourceId}
                          onChange={e => {
                            setCloneSourceId(e.target.value);
                            const selected = budgets.find(b => b.id === e.target.value);
                            if (selected) {
                              setBudgetName(`Copy of ${selected.name}`);
                              setBudgetType(selected.budgetType);
                            }
                          }}
                          className="w-full px-4 py-3 border border-[#E5E1DA] rounded-xl text-neutral-800 text-sm focus:outline-none focus:border-emerald-500"
                        >
                          <option value="">-- Choose a budget --</option>
                          {budgets.map(b => (
                            <option key={b.id} value={b.id}>{b.name} ({b.month} {b.year})</option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1 col-span-1 sm:col-span-2">
                        <label className="text-xs font-semibold text-neutral-500 uppercase tracking-wider block">New Budget Name</label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Personal Budget August 2026"
                          value={budgetName}
                          onChange={e => setBudgetName(e.target.value)}
                          className="w-full px-4 py-3 border border-[#E5E1DA] rounded-xl text-neutral-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-neutral-500 uppercase tracking-wider block">Month</label>
                        <select
                          value={selectedMonth}
                          onChange={e => setSelectedMonth(e.target.value)}
                          className="w-full px-4 py-3 border border-[#E5E1DA] rounded-xl text-neutral-800 text-sm focus:outline-none focus:border-emerald-500"
                        >
                          {MONTHS.map(m => <option key={m} value={m}>{m}</option>)}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-neutral-500 uppercase tracking-wider block">Year</label>
                        <input
                          type="number"
                          value={selectedYear}
                          onChange={e => setSelectedYear(e.target.value)}
                          className="w-full px-4 py-3 border border-[#E5E1DA] rounded-xl text-neutral-800 text-sm focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end gap-3 pt-4 border-t border-[#E5E1DA]">
                      <button
                        type="button"
                        onClick={() => setShowManualForm(false)}
                        className="px-4 py-2 text-sm font-semibold text-neutral-500 hover:text-neutral-800"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={creating || !cloneSourceId}
                        className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold py-2.5 px-6 rounded-xl text-sm transition-colors cursor-pointer"
                      >
                        {creating ? 'Cloning...' : 'Clone Budget'}
                      </button>
                    </div>
                  </form>
                )}

                {/* 3. Upload Old Budget File Tab */}
                {activeTab === 'upload_budget' && (
                  <form onSubmit={handleUploadOldBudget} className="space-y-6">
                    {!extracting ? (
                      <div className="space-y-6">
                        <div className="text-center max-w-md mx-auto space-y-2">
                          <h3 className="font-bold text-[#1A1A1A] text-base">Drop your old budget file</h3>
                          <p className="text-xs text-neutral-500 leading-relaxed">
                            Upload an old budget in <strong>JSON format</strong> (exported from BudgetBro) for direct restoration, or upload a <strong>PDF, CSV, or TXT</strong> of any old budget for secure BudgetBro AI extraction.
                          </p>
                        </div>

                        <div
                          onDragOver={handleDragOver}
                          onDragLeave={handleDragLeave}
                          onDrop={handleDrop}
                          className={`border-2 border-dashed rounded-[24px] p-8 text-center cursor-pointer transition-all ${
                            dragOver ? 'border-emerald-500 bg-emerald-50/20' : 'border-[#E5E1DA] hover:border-emerald-500/50'
                          }`}
                        >
                          <input
                            type="file"
                            id="budget-file-upload"
                            accept=".json,.pdf,.csv,.txt"
                            onChange={handleFileSelect}
                            className="hidden"
                          />
                          <label htmlFor="budget-file-upload" className="cursor-pointer space-y-4 block">
                            <div className="inline-flex items-center justify-center p-4 bg-emerald-50 text-emerald-600 rounded-full">
                              <UploadCloud className="h-8 w-8" />
                            </div>
                            {uploadFile ? (
                              <div className="space-y-1">
                                <p className="text-sm font-bold text-neutral-800">{uploadFile.name}</p>
                                <p className="text-xs text-neutral-400 font-mono">{(uploadFile.size / 1024).toFixed(1)} KB</p>
                              </div>
                            ) : (
                              <div className="space-y-1">
                                <p className="text-sm font-semibold text-[#1A1A1A]">Click to select or drag budget file</p>
                                <p className="text-xs text-neutral-400">Accepts .json, .pdf, .csv, and .txt files</p>
                              </div>
                            )}
                          </label>
                        </div>

                        {uploadError && (
                          <div className="bg-red-50 text-red-600 text-xs font-semibold p-3 rounded-xl">
                            {uploadError}
                          </div>
                        )}

                        {uploadFile && (
                          <div className="space-y-4 border-t border-[#E5E1DA] pt-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div className="space-y-1 col-span-1 sm:col-span-2">
                                <label className="text-xs font-semibold text-neutral-500 uppercase tracking-wider block">Budget Name</label>
                                <input
                                  type="text"
                                  required
                                  placeholder="e.g. August Restored Budget"
                                  value={budgetName}
                                  onChange={e => setBudgetName(e.target.value)}
                                  className="w-full px-4 py-2.5 border border-[#E5E1DA] rounded-xl text-neutral-800 text-xs font-semibold"
                                />
                              </div>

                              {!uploadFile.name.endsWith('.json') && (
                                <div className="space-y-1">
                                  <label className="text-xs font-semibold text-neutral-500 uppercase tracking-wider block">Budget Type</label>
                                  <select
                                    value={budgetType}
                                    onChange={e => {
                                      const val = e.target.value as BudgetType;
                                      if ((val === 'business' || val === 'combined') && !user.isBusinessOwner) {
                                        setShowUpgradeModal(true);
                                        return;
                                      }
                                      setBudgetType(val);
                                    }}
                                    className="w-full px-4 py-2.5 border border-[#E5E1DA] rounded-xl text-neutral-800 text-xs font-medium"
                                  >
                                    <option value="personal">Personal Budget (Free)</option>
                                    <option value="business">
                                      {user.isBusinessOwner ? 'Business Budget' : 'Business Budget (R249/mo - Upgrade)'}
                                    </option>
                                    <option value="combined">
                                      {user.isBusinessOwner ? 'Combined (Business + Personal)' : 'Combined (Business + Personal) (R249/mo - Upgrade)'}
                                    </option>
                                  </select>
                                </div>
                              )}

                              <div className="space-y-1">
                                <label className="text-xs font-semibold text-neutral-500 uppercase tracking-wider block">Month</label>
                                <select
                                  value={selectedMonth}
                                  onChange={e => setSelectedMonth(e.target.value)}
                                  className="w-full px-4 py-2.5 border border-[#E5E1DA] rounded-xl text-neutral-800 text-xs"
                                >
                                  {MONTHS.map(m => <option key={m} value={m}>{m}</option>)}
                                </select>
                              </div>

                              <div className={uploadFile.name.endsWith('.json') ? "space-y-1 col-span-2" : "space-y-1"}>
                                <label className="text-xs font-semibold text-neutral-500 uppercase tracking-wider block">Year</label>
                                <input
                                  type="number"
                                  value={selectedYear}
                                  onChange={e => setSelectedYear(e.target.value)}
                                  className="w-full px-4 py-2.5 border border-[#E5E1DA] rounded-xl text-neutral-800 text-xs"
                                />
                              </div>
                            </div>
                          </div>
                        )}

                        <div className="flex justify-end gap-3 pt-4 border-t border-[#E5E1DA]">
                          <button
                            type="button"
                            onClick={() => setShowManualForm(false)}
                            className="px-4 py-2 text-sm font-semibold text-neutral-500 hover:text-neutral-800"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={creating || !uploadFile}
                            className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold py-2.5 px-6 rounded-xl text-sm transition-colors cursor-pointer"
                          >
                            {creating ? 'Processing...' : 'Import & Process Budget'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="text-center py-12 space-y-6">
                        <div className="relative inline-block">
                          <div className="h-16 w-16 rounded-full border-4 border-emerald-500/20 border-t-emerald-500 animate-spin" />
                          <Sparkles className="h-6 w-6 text-emerald-500 fill-emerald-500 absolute top-5 left-5 animate-pulse" />
                        </div>
                        <div className="space-y-2">
                          <h3 className="font-bold text-neutral-800 text-lg">AI Parsing Old Budget...</h3>
                          <p className="text-xs text-neutral-500 leading-relaxed max-w-sm mx-auto">
                            BudgetBro AI is scanning your budget file, interpreting lines, and preparing to build a structured budget. Please hold on a second.
                          </p>
                        </div>
                      </div>
                    )}
                  </form>
                )}

                {/* 4. Upload Bank Statement Tab */}
                {activeTab === 'upload_statement' && (
                  <div className="space-y-6">
                    {/* Step 1: Drag / drop statements */}
                    {aiStep === 1 && (
                      <div className="space-y-6">
                        <div className="text-center max-w-md mx-auto space-y-2">
                          <h3 className="font-bold text-[#1A1A1A] text-base">Upload Bank Account Statements</h3>
                          <p className="text-xs text-neutral-500 leading-relaxed">
                            Upload your personal statement, business statement, or **both** at the same time to let BudgetBro AI automatically generate and merge your budget dashboard.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          {/* Personal Statement Box */}
                          <div className="space-y-2">
                            <label className="text-xs font-bold text-neutral-600 uppercase tracking-wider block">
                              Personal Bank Statement <span className="text-neutral-400 font-normal">(PDF)</span>
                            </label>
                            <div
                              onDragOver={(e) => {
                                e.preventDefault();
                                setPersonalDragOver(true);
                              }}
                              onDragLeave={() => setPersonalDragOver(false)}
                              onDrop={(e) => {
                                e.preventDefault();
                                setPersonalDragOver(false);
                                if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                                  const file = e.dataTransfer.files[0];
                                  if (file.type === 'application/pdf') {
                                    setStatementPersonalFile(file);
                                    setUploadError('');
                                    if (statementBusinessFile) {
                                      setAiBudgetType('combined');
                                    } else {
                                      setAiBudgetType('personal');
                                    }
                                  } else {
                                    setUploadError('Only PDF bank statements are supported.');
                                  }
                                }
                              }}
                              className={`border-2 border-dashed rounded-[24px] p-6 text-center cursor-pointer transition-all min-h-[170px] flex flex-col justify-center items-center ${
                                personalDragOver ? 'border-blue-500 bg-blue-50/20' : 'border-[#E5E1DA] hover:border-blue-500/50'
                              }`}
                            >
                              <input
                                type="file"
                                id="personal-pdf-upload"
                                accept="application/pdf"
                                onChange={(e) => {
                                  if (e.target.files && e.target.files[0]) {
                                    const file = e.target.files[0];
                                    if (file.type === 'application/pdf') {
                                      setStatementPersonalFile(file);
                                      setUploadError('');
                                      if (statementBusinessFile) {
                                        setAiBudgetType('combined');
                                      } else {
                                        setAiBudgetType('personal');
                                      }
                                    } else {
                                      setUploadError('Only PDF bank statements are supported.');
                                    }
                                  }
                                }}
                                className="hidden"
                              />
                              <label htmlFor="personal-pdf-upload" className="cursor-pointer space-y-3 block w-full">
                                <div className="inline-flex items-center justify-center p-3 bg-blue-50 text-blue-600 rounded-full">
                                  <UploadCloud className="h-6 w-6" />
                                </div>
                                {statementPersonalFile ? (
                                  <div className="space-y-1">
                                    <p className="text-xs font-bold text-neutral-800 line-clamp-1">{statementPersonalFile.name}</p>
                                    <p className="text-[10px] text-neutral-400 font-mono">{(statementPersonalFile.size / 1024 / 1024).toFixed(2)} MB</p>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        setStatementPersonalFile(null);
                                        if (statementBusinessFile) setAiBudgetType('business');
                                      }}
                                      className="text-[10px] text-rose-500 hover:underline block mx-auto mt-1 cursor-pointer"
                                    >
                                      Remove file
                                    </button>
                                  </div>
                                ) : (
                                  <div className="space-y-1">
                                    <p className="text-xs font-semibold text-[#1A1A1A]">Click or drag PDF</p>
                                    <p className="text-[10px] text-neutral-400">Personal Capitec, FNB, Standard Bank etc.</p>
                                  </div>
                                )}
                              </label>
                            </div>
                          </div>

                          {/* Business Statement Box */}
                          <div className="space-y-2">
                            <label className="text-xs font-bold text-neutral-600 uppercase tracking-wider block">
                              Business Bank Statement <span className="text-neutral-400 font-normal">(PDF)</span>
                            </label>
                            <div
                              onDragOver={(e) => {
                                e.preventDefault();
                                setBusinessDragOver(true);
                              }}
                              onDragLeave={() => setBusinessDragOver(false)}
                              onDrop={(e) => {
                                e.preventDefault();
                                setBusinessDragOver(false);
                                if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                                  const file = e.dataTransfer.files[0];
                                  if (file.type === 'application/pdf') {
                                    setStatementBusinessFile(file);
                                    setUploadError('');
                                    if (statementPersonalFile) {
                                      setAiBudgetType('combined');
                                    } else {
                                      setAiBudgetType('business');
                                    }
                                  } else {
                                    setUploadError('Only PDF bank statements are supported.');
                                  }
                                }
                              }}
                              className={`border-2 border-dashed rounded-[24px] p-6 text-center cursor-pointer transition-all min-h-[170px] flex flex-col justify-center items-center ${
                                businessDragOver ? 'border-emerald-500 bg-emerald-50/20' : 'border-[#E5E1DA] hover:border-emerald-500/50'
                              }`}
                            >
                              <input
                                type="file"
                                id="business-pdf-upload"
                                accept="application/pdf"
                                onChange={(e) => {
                                  if (e.target.files && e.target.files[0]) {
                                    const file = e.target.files[0];
                                    if (file.type === 'application/pdf') {
                                      setStatementBusinessFile(file);
                                      setUploadError('');
                                      if (statementPersonalFile) {
                                        setAiBudgetType('combined');
                                      } else {
                                        setAiBudgetType('business');
                                      }
                                    } else {
                                      setUploadError('Only PDF bank statements are supported.');
                                    }
                                  }
                                }}
                                className="hidden"
                              />
                              <label htmlFor="business-pdf-upload" className="cursor-pointer space-y-3 block w-full">
                                <div className="inline-flex items-center justify-center p-3 bg-emerald-50 text-emerald-600 rounded-full">
                                  <UploadCloud className="h-6 w-6" />
                                </div>
                                {statementBusinessFile ? (
                                  <div className="space-y-1">
                                    <p className="text-xs font-bold text-neutral-800 line-clamp-1">{statementBusinessFile.name}</p>
                                    <p className="text-[10px] text-neutral-400 font-mono">{(statementBusinessFile.size / 1024 / 1024).toFixed(2)} MB</p>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        setStatementBusinessFile(null);
                                        if (statementPersonalFile) setAiBudgetType('personal');
                                      }}
                                      className="text-[10px] text-rose-500 hover:underline block mx-auto mt-1 cursor-pointer"
                                    >
                                      Remove file
                                    </button>
                                  </div>
                                ) : (
                                  <div className="space-y-1">
                                    <p className="text-xs font-semibold text-[#1A1A1A]">Click or drag PDF</p>
                                    <p className="text-[10px] text-neutral-400">Business / Company accounts</p>
                                  </div>
                                )}
                              </label>
                            </div>
                          </div>
                        </div>

                        {/* Statement Date Filter Option */}
                        <div className="bg-[#F8F6F3] border border-[#E5E1DA] rounded-2xl p-4 space-y-3">
                          <div className="flex items-center space-x-2 text-emerald-700">
                            <Calendar className="h-4 w-4" />
                            <span className="text-xs font-bold uppercase tracking-wider">
                              Statement Date Range Filter <span className="text-neutral-400 font-normal lowercase">(optional)</span>
                            </span>
                          </div>
                          <p className="text-[11px] text-neutral-500 leading-relaxed">
                            Specify a date range if your bank statement spans 2-3 months so BudgetBro AI only parses transactions for your target period.
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold text-neutral-600 uppercase tracking-wider block">
                                Date From
                              </label>
                              <input
                                type="date"
                                value={statementFromDate}
                                onChange={(e) => setStatementFromDate(e.target.value)}
                                className="w-full px-3 py-2 border border-[#E5E1DA] rounded-xl text-xs font-semibold text-neutral-800 bg-white focus:outline-none focus:border-emerald-500"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold text-neutral-600 uppercase tracking-wider block">
                                Date To
                              </label>
                              <input
                                type="date"
                                value={statementToDate}
                                onChange={(e) => setStatementToDate(e.target.value)}
                                className="w-full px-3 py-2 border border-[#E5E1DA] rounded-xl text-xs font-semibold text-neutral-800 bg-white focus:outline-none focus:border-emerald-500"
                              />
                            </div>
                          </div>
                        </div>

                        {uploadError && (
                          <div className="bg-red-50 text-red-600 text-xs font-semibold p-3 rounded-xl">
                            {uploadError}
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-4 pt-4 border-t border-[#E5E1DA]">
                          <div className="space-y-1">
                            <label className="text-[10px] font-semibold text-neutral-400 uppercase tracking-wider block">Target Budget Type</label>
                            <select
                              value={aiBudgetType}
                              onChange={e => {
                                const val = e.target.value as BudgetType;
                                if ((val === 'business' || val === 'combined') && !user.isBusinessOwner) {
                                  setShowUpgradeModal(true);
                                  return;
                                }
                                setAiBudgetType(val);
                              }}
                              className="w-full px-4 py-2.5 border border-[#E5E1DA] rounded-xl text-neutral-800 text-xs font-bold"
                            >
                              <option value="personal">Personal Budget (Free)</option>
                              <option value="business">
                                {user.isBusinessOwner ? 'Business Budget' : 'Business Budget (R249/mo - Upgrade)'}
                              </option>
                              <option value="combined">
                                {user.isBusinessOwner ? 'Combined (Business + Personal)' : 'Combined (Business + Personal) (R249/mo - Upgrade)'}
                              </option>
                            </select>
                          </div>

                          <div className="flex items-end">
                            <button
                              onClick={runAiPipeline}
                              disabled={!statementPersonalFile && !statementBusinessFile}
                              className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold py-3 rounded-xl text-xs transition-all shadow flex items-center justify-center space-x-2 cursor-pointer"
                            >
                              <span>Process with BudgetBro AI</span>
                              <ChevronRight className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Step 2: Extracting state */}
                    {aiStep === 2 && (
                      <div className="text-center py-12 space-y-6">
                        <div className="relative inline-block">
                          <div className="h-16 w-16 rounded-full border-4 border-emerald-500/20 border-t-emerald-500 animate-spin" />
                          <Sparkles className="h-6 w-6 text-emerald-500 fill-emerald-500 absolute top-5 left-5 animate-pulse" />
                        </div>
                        <div className="space-y-2">
                          <h3 className="font-bold text-neutral-800 text-lg">Analyzing Statement PDF...</h3>
                          <p className="text-xs text-neutral-500 leading-relaxed max-w-sm mx-auto">
                            Our BudgetBro AI engine is securely extracting raw transaction rows, interpreting merchant types, and allocating them into proper sections. Please don't close this window.
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Step 3: Categorisation & Preview */}
                    {aiStep === 3 && (
                      <div className="space-y-6">
                        <div className="bg-neutral-50 border border-[#E5E1DA] rounded-xl p-4 flex items-center justify-between">
                          <div>
                            <div className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">Statement Period Detected</div>
                            <div className="text-sm font-extrabold text-neutral-800 font-mono mt-0.5">
                              {extractedPeriod.startDate} to {extractedPeriod.endDate}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">Transactions Processed</div>
                            <div className="text-sm font-extrabold text-neutral-800 font-mono mt-0.5">
                              {extractedTransactions.length} lines
                            </div>
                          </div>
                        </div>

                        <div className="space-y-3">
                          <label className="text-xs font-semibold text-neutral-500 uppercase tracking-wider block">Name your AI Generated Budget</label>
                          <input
                            type="text"
                            required
                            value={aiBudgetName}
                            onChange={e => setAiBudgetName(e.target.value)}
                            className="w-full px-4 py-3 border border-[#E5E1DA] rounded-xl text-neutral-800 text-sm focus:outline-none"
                          />
                        </div>

                        <div className="space-y-2">
                          <label className="text-xs font-semibold text-neutral-500 uppercase tracking-wider block">Categorised Preview (Sample of top extracted rows)</label>
                          <div className="border border-[#E5E1DA] rounded-xl max-h-[220px] overflow-y-auto divide-y divide-neutral-100 text-xs">
                            {categorizedItems.map((item, idx) => (
                              <div key={idx} className="p-3 flex justify-between items-center hover:bg-neutral-50">
                                <div>
                                  <div className="font-extrabold text-[#1A1A1A]">{item.label}</div>
                                  <div className="flex gap-2 text-[10px] text-neutral-400 font-mono mt-0.5">
                                    <span className="bg-emerald-50 text-emerald-700 border border-emerald-100 px-1.5 py-0.5 rounded uppercase font-bold text-[9px]">{item.tag}</span>
                                    <span>{item.category}</span>
                                  </div>
                                </div>
                                <div className="text-right">
                                  <div className="font-bold text-neutral-800 font-mono">{formatZAR(item.amount)}</div>
                                  <div className="text-[10px] text-neutral-400 mt-0.5 italic">{item.sectionTitle}</div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="flex justify-end gap-3 pt-4 border-t border-[#E5E1DA]">
                          <button
                            onClick={() => {
                              setAiStep(1);
                              setUploadFile(null);
                            }}
                            className="px-4 py-2 text-xs font-semibold text-neutral-500 hover:text-neutral-800 cursor-pointer"
                          >
                            Start Over
                          </button>
                          <button
                            onClick={handleConfirmAiBudget}
                            disabled={creating}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2.5 px-6 rounded-xl text-xs transition-all shadow cursor-pointer"
                          >
                            {creating ? 'Saving Budget...' : 'Create AI Budget Now'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Budget List */}
      <div className="space-y-4">
        <div>
          <h2 className="text-2xl font-bold text-[#1A1A1A] tracking-tight">My Budgets</h2>
          <p className="text-neutral-500 text-sm">Click any budget card to view and manage details</p>
        </div>

        {loading ? (
          <div className="text-center py-12 text-neutral-400 font-medium">Loading Budgets...</div>
        ) : budgets.length === 0 ? (
          <div className="bg-white rounded-[24px] border border-[#E5E1DA] p-12 text-center max-w-md mx-auto space-y-4">
            <div className="inline-flex items-center justify-center p-3 bg-neutral-100 rounded-xl text-neutral-500">
              <FileText className="h-8 w-8 text-emerald-600" />
            </div>
            <h3 className="text-lg font-bold text-[#1A1A1A]">No active budgets</h3>
            <p className="text-sm text-neutral-500 leading-relaxed">
              Create a blank budget or import your South African PDF bank statement and let BudgetBro AI do the heavy lifting.
            </p>
            <div className="flex justify-center gap-2">
              <button
                onClick={() => {
                  setShowManualForm(true);
                  setActiveTab('upload_statement');
                  setUploadFile(null);
                  setStatementPersonalFile(null);
                  setStatementBusinessFile(null);
                  setUploadError('');
                  setCreateError('');
                  setAiStep(1);
                }}
                className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl font-semibold text-xs shadow transition-all flex items-center space-x-1 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 fill-emerald-100/20" />
                <span>AI Import</span>
              </button>
              <button
                onClick={() => {
                  setShowManualForm(true);
                  setActiveTab('blank');
                  setUploadFile(null);
                  setUploadError('');
                  setCreateError('');
                  setAiStep(1);
                }}
                className="bg-white border border-[#E5E1DA] hover:bg-neutral-50 text-neutral-800 px-4 py-2.5 rounded-xl font-medium text-xs shadow-sm transition-all cursor-pointer"
              >
                <span>Create Manual</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {budgets.map((b) => (
              <motion.div
                key={b.id}
                layout
                onClick={() => setLocation(`/budget/${b.id}`)}
                className="bg-white border border-[#E5E1DA] rounded-[24px] p-6 shadow-sm hover:shadow-md hover:border-emerald-500/20 transition-all cursor-pointer flex flex-col justify-between group"
              >
                <div className="space-y-4">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-bold text-neutral-900 text-base group-hover:text-emerald-600 transition-colors">
                        {b.name}
                      </h3>
                    </div>

                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-100 uppercase tracking-wider">
                      {b.budgetType}
                    </span>
                  </div>

                  {editingNotesId === b.id ? (
                    <div 
                      onClick={(e) => e.stopPropagation()} 
                      className="mt-2 space-y-2 bg-neutral-50 p-3 rounded-xl border border-neutral-100"
                    >
                      <textarea
                        autoFocus
                        placeholder="Add budget notes or description..."
                        value={tempNotes}
                        onChange={(e) => setTempNotes(e.target.value)}
                        className="w-full bg-white text-xs text-neutral-800 p-2 border border-neutral-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500 font-sans"
                        rows={3}
                      />
                      <div className="flex justify-end gap-1.5">
                        <button
                          onClick={() => setEditingNotesId(null)}
                          className="p-1 rounded hover:bg-neutral-200 text-neutral-500 cursor-pointer"
                          title="Cancel"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleSaveNotes(b.id, tempNotes)}
                          disabled={savingNotesId === b.id}
                          className="p-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50 cursor-pointer"
                          title="Save Notes"
                        >
                          {savingNotesId === b.id ? (
                            <svg className="animate-spin h-3.5 w-3.5 text-white" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                            </svg>
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div 
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingNotesId(b.id);
                        setTempNotes(b.notes || '');
                      }}
                      className="group/notes mt-2 p-2.5 rounded-xl border border-dashed border-neutral-200 hover:border-emerald-500/40 bg-neutral-50/50 hover:bg-emerald-50/10 transition-all cursor-text flex items-start justify-between min-h-[44px]"
                    >
                      {b.notes ? (
                        <p className="text-xs text-neutral-600 font-sans leading-relaxed line-clamp-3 flex-1 break-words pr-2">
                          {b.notes}
                        </p>
                      ) : (
                        <span className="text-[11px] text-neutral-400 italic">
                          + Add notes/description...
                        </span>
                      )}
                      <Edit3 className="h-3 w-3 text-neutral-400 opacity-0 group-hover/notes:opacity-100 transition-opacity self-start mt-0.5 cursor-pointer" />
                    </div>
                  )}

                  <div className="border-t border-neutral-100 pt-4 flex items-center justify-between">
                    <span className="text-xs text-neutral-400">Created: {new Date(b.createdAt).toLocaleDateString()}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        disabled={duplicatingId !== null}
                        onClick={(e) => handleDuplicateBudget(b.id, e)}
                        className="p-1.5 rounded text-neutral-400 hover:text-emerald-600 hover:bg-emerald-50 transition-colors disabled:opacity-50 cursor-pointer"
                        title="Duplicate Budget"
                      >
                        {duplicatingId === b.id ? (
                          <svg className="animate-spin h-4 w-4 text-emerald-600" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                          </svg>
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                      </button>
                      <button
                        onClick={(e) => confirmDeleteBudget(b.id, e)}
                        className="p-1.5 rounded text-neutral-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        title="Delete Budget"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>

      {/* Confirm Delete Popup Modal */}
      <AnimatePresence>
        {deleteConfirmId && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
            onClick={() => setDeleteConfirmId(null)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-[24px] max-w-md w-full shadow-2xl border border-neutral-200 overflow-hidden"
            >
              <div className="bg-rose-950 p-6 text-white flex items-center space-x-3">
                <ShieldAlert className="h-6 w-6 text-rose-400" />
                <span className="font-bold text-lg tracking-tight">Confirm Deletion</span>
              </div>
              
              <div className="p-6 space-y-4">
                <p className="text-sm text-neutral-600 leading-relaxed">
                  Are you sure you want to delete the budget <strong className="text-neutral-950">"{budgets.find(b => b.id === deleteConfirmId)?.name || 'this budget'}"</strong>?
                </p>
                <p className="text-xs text-rose-600 font-semibold bg-rose-50 border border-rose-100 rounded-xl p-3 flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>This action cannot be undone and all associated items and segments will be permanently deleted.</span>
                </p>
              </div>

              <div className="bg-neutral-50 px-6 py-4 flex justify-end gap-3 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => setDeleteConfirmId(null)}
                  className="px-4 py-2.5 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={executeDeleteBudget}
                  className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold uppercase tracking-wider transition-colors shadow-sm cursor-pointer"
                >
                  Delete Budget
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {/* Business Upgrade Modal */}
        {showUpgradeModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
            onClick={() => setShowUpgradeModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-[28px] max-w-lg w-full shadow-2xl border border-neutral-200 overflow-hidden relative"
            >
              <div className="bg-gradient-to-r from-emerald-950 via-emerald-900 to-emerald-950 p-6 text-white relative">
                <button
                  onClick={() => setShowUpgradeModal(false)}
                  className="absolute top-5 right-5 p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-neutral-300 hover:text-white transition-colors cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
                <div className="flex items-center space-x-3 mb-2">
                  <div className="p-2.5 bg-amber-400/20 border border-amber-400/40 rounded-xl text-amber-300">
                    <Crown className="h-6 w-6 fill-amber-300" />
                  </div>
                  <div>
                    <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-amber-400/20 text-amber-300 border border-amber-400/30 mb-1">
                      Business Tier
                    </span>
                    <h3 className="font-extrabold text-xl tracking-tight text-white">Upgrade Account</h3>
                  </div>
                </div>
                <p className="text-xs text-emerald-100/90 leading-relaxed">
                  Unlock commercial budgeting, dual bank statement processing, and business tax calculations.
                </p>
              </div>

              <div className="p-6 space-y-6">
                <div className="bg-emerald-50/70 border border-emerald-100 rounded-2xl p-4 flex justify-between items-center">
                  <div>
                    <div className="text-xs font-bold text-neutral-500 uppercase tracking-wider">Plan Subscription</div>
                    <div className="text-lg font-black text-emerald-950">BudgetBro Business</div>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-black text-emerald-700">R249 <span className="text-xs font-normal text-neutral-500">/ month</span></div>
                    <div className="text-[10px] text-emerald-600 font-bold uppercase tracking-wider">Cancel anytime</div>
                  </div>
                </div>

                <div className="space-y-3">
                  <span className="text-xs font-bold text-neutral-400 uppercase tracking-wider block">Included Business Features</span>
                  
                  <div className="space-y-2.5 text-xs text-neutral-700 font-medium">
                    <div className="flex items-start gap-2.5">
                      <CheckCircle className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span><strong>Unlimited Business & Combined Budgets</strong> (Personal + Commercial)</span>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <CheckCircle className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span><strong>Dual Statement PDF Processing</strong> (FNB, Standard Bank, Capitec, Nedbank, Absa)</span>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <CheckCircle className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span><strong>Automated VAT & Income Tax Estimates</strong> (15% Output/Input VAT Tracking)</span>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <CheckCircle className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span><strong>Commercial Cash Flow Analysis</strong> & On-Demand AI Budget Reviews</span>
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-neutral-100 flex flex-col sm:flex-row gap-3">
                  <button
                    type="button"
                    onClick={() => setShowUpgradeModal(false)}
                    className="w-full sm:w-1/3 py-3 rounded-xl border border-neutral-200 bg-neutral-50 hover:bg-neutral-100 text-neutral-700 text-xs font-bold transition-colors cursor-pointer"
                  >
                    Keep Free
                  </button>
                  <button
                    type="button"
                    onClick={handleUpgradeToBusiness}
                    disabled={upgrading}
                    className="w-full sm:w-2/3 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold uppercase tracking-wider transition-all shadow-md hover:shadow-lg flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50"
                  >
                    {upgrading ? (
                      <span>Activating Plan...</span>
                    ) : (
                      <>
                        <Zap className="h-4 w-4 fill-emerald-100" />
                        <span>Activate Business - R249/mo</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
