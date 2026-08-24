import React, { useState, useEffect, useRef } from 'react';
import {
  Shield,
  Upload,
  Plus,
  Sparkles,
  Search,
  Filter,
  FileText,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Trash2,
  Edit3,
  ExternalLink,
  ChevronRight,
  TrendingDown,
  Info,
  DollarSign,
  Calendar,
  User as UserIcon,
  X,
  Loader2,
  RefreshCw,
  Eye,
  Download,
  Check
} from 'lucide-react';
import { User, Policy, PolicyCategory, PolicyAnalysis, PortfolioAnalysis } from '../types.js';
import { formatZAR, getAuthHeader } from '../utils.js';

interface PoliciesPageProps {
  user: User;
}

const CATEGORIES: PolicyCategory[] = [
  'Life Insurance',
  'Medical Aid',
  'Vehicle & Household',
  'Gap Cover',
  'Retirement & Investments',
  'Income Protection',
  'Funeral Cover',
  'Business Insurance',
  'Other'
];

const SA_PROVIDERS = [
  'Discovery',
  'Sanlam',
  'Old Mutual',
  'OUTsurance',
  'Momentum',
  'Santam',
  'Bonitas',
  'Liberty',
  'Hollard',
  '1Life',
  'King Price',
  'Auto & General',
  'MiWay',
  'Dialdirect',
  'Medihelp',
  'Fedhealth'
];

export default function PoliciesPage({ user }: PoliciesPageProps) {
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'premium-desc' | 'premium-asc' | 'cover-desc' | 'name'>('premium-desc');

  // Modals & Drawers
  const [isAddEditModalOpen, setIsAddEditModalOpen] = useState(false);
  const [isUploadExtractModalOpen, setIsUploadExtractModalOpen] = useState(false);
  const [activeAnalysisPolicy, setActiveAnalysisPolicy] = useState<Policy | null>(null);
  const [isPortfolioModalOpen, setIsPortfolioModalOpen] = useState(false);
  const [portfolioAnalysis, setPortfolioAnalysis] = useState<PortfolioAnalysis | null>(null);

  // Form State for Add/Edit
  const [editingPolicyId, setEditingPolicyId] = useState<string | null>(null);
  const [formData, setFormData] = useState<{
    name: string;
    category: PolicyCategory;
    provider: string;
    policyNumber: string;
    premiumAmount: string;
    coverAmount: string;
    startDate: string;
    renewalDate: string;
    beneficiaries: string;
    notes: string;
    fileName: string;
    fileType: string;
    fileData: string;
  }>({
    name: '',
    category: 'Life Insurance',
    provider: '',
    policyNumber: '',
    premiumAmount: '',
    coverAmount: '',
    startDate: new Date().toISOString().split('T')[0],
    renewalDate: '',
    beneficiaries: '',
    notes: '',
    fileName: '',
    fileType: '',
    fileData: ''
  });

  // Action states
  const [formSaving, setFormSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [analyzingPolicyId, setAnalyzingPolicyId] = useState<string | null>(null);
  const [analyzingPortfolio, setAnalyzingPortfolio] = useState(false);
  const [extractingFile, setExtractingFile] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const manualFileInputRef = useRef<HTMLInputElement>(null);

  // Fetch policies
  const fetchPolicies = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/policies', {
        headers: getAuthHeader()
      });
      if (response.ok) {
        const data = await response.json();
        setPolicies(data);
      }
    } catch (err) {
      console.error('Failed to fetch policies:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPolicies();
  }, []);

  // Calculate stats
  const totalMonthlyPremiums = policies.reduce((sum, p) => sum + (p.premiumAmount || 0), 0);
  const totalCoverInForce = policies.reduce((sum, p) => sum + (p.coverAmount || 0), 0);
  const analyzedPoliciesCount = policies.filter(p => !!p.aiAnalysis).length;

  // Filter & Sort
  const filteredPolicies = policies
    .filter(p => {
      const matchesCategory = selectedCategory === 'All' || p.category === selectedCategory;
      const matchesSearch =
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.provider.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.policyNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (p.beneficiaries && p.beneficiaries.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchesCategory && matchesSearch;
    })
    .sort((a, b) => {
      if (sortBy === 'premium-desc') return (b.premiumAmount || 0) - (a.premiumAmount || 0);
      if (sortBy === 'premium-asc') return (a.premiumAmount || 0) - (b.premiumAmount || 0);
      if (sortBy === 'cover-desc') return (b.coverAmount || 0) - (a.coverAmount || 0);
      return a.name.localeCompare(b.name);
    });

  // Handle Open Add Modal
  const handleOpenAdd = () => {
    setEditingPolicyId(null);
    setFormData({
      name: '',
      category: 'Life Insurance',
      provider: '',
      policyNumber: '',
      premiumAmount: '',
      coverAmount: '',
      startDate: new Date().toISOString().split('T')[0],
      renewalDate: '',
      beneficiaries: '',
      notes: '',
      fileName: '',
      fileType: '',
      fileData: ''
    });
    setFormError(null);
    setIsAddEditModalOpen(true);
  };

  // Handle Open Edit Modal
  const handleOpenEdit = (policy: Policy) => {
    setEditingPolicyId(policy.id);
    setFormData({
      name: policy.name,
      category: policy.category,
      provider: policy.provider,
      policyNumber: policy.policyNumber,
      premiumAmount: policy.premiumAmount ? policy.premiumAmount.toString() : '',
      coverAmount: policy.coverAmount ? policy.coverAmount.toString() : '',
      startDate: policy.startDate || '',
      renewalDate: policy.renewalDate || '',
      beneficiaries: policy.beneficiaries || '',
      notes: policy.notes || '',
      fileName: policy.fileName || '',
      fileType: policy.fileType || '',
      fileData: policy.fileData || ''
    });
    setFormError(null);
    setIsAddEditModalOpen(true);
  };

  // Save Policy (Create or Update)
  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.provider.trim()) {
      setFormError('Policy Name and Insurance Provider are required.');
      return;
    }

    setFormSaving(true);
    setFormError(null);

    const payload = {
      name: formData.name.trim(),
      category: formData.category,
      provider: formData.provider.trim(),
      policyNumber: formData.policyNumber.trim() || 'UNASSIGNED',
      premiumAmount: parseFloat(formData.premiumAmount) || 0,
      coverAmount: parseFloat(formData.coverAmount) || 0,
      startDate: formData.startDate || new Date().toISOString().split('T')[0],
      renewalDate: formData.renewalDate || undefined,
      beneficiaries: formData.beneficiaries.trim() || undefined,
      notes: formData.notes.trim() || undefined,
      fileName: formData.fileName || undefined,
      fileType: formData.fileType || undefined,
      fileData: formData.fileData || undefined
    };

    try {
      const url = editingPolicyId ? `/api/policies/${editingPolicyId}` : '/api/policies';
      const method = editingPolicyId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          ...getAuthHeader(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Failed to save policy');
      }

      const savedPolicy: Policy = await res.json();

      if (editingPolicyId) {
        setPolicies(prev => prev.map(p => (p.id === editingPolicyId ? savedPolicy : p)));
      } else {
        setPolicies(prev => [savedPolicy, ...prev]);
      }

      setIsAddEditModalOpen(false);
    } catch (err: any) {
      setFormError(err.message || 'An error occurred while saving.');
    } finally {
      setFormSaving(false);
    }
  };

  // Delete Policy
  const handleDeletePolicy = async (id: string, name: string) => {
    if (!window.confirm(`Are you sure you want to delete "${name}" from your policy vault?`)) {
      return;
    }

    try {
      const res = await fetch(`/api/policies/${id}`, {
        method: 'DELETE',
        headers: getAuthHeader()
      });

      if (res.ok) {
        setPolicies(prev => prev.filter(p => p.id !== id));
        if (activeAnalysisPolicy?.id === id) {
          setActiveAnalysisPolicy(null);
        }
      }
    } catch (err) {
      console.error('Failed to delete policy:', err);
    }
  };

  // Analyze Single Policy with AI
  const handleAnalyzePolicy = async (policy: Policy) => {
    setAnalyzingPolicyId(policy.id);
    try {
      const res = await fetch(`/api/policies/${policy.id}/analyze`, {
        method: 'POST',
        headers: getAuthHeader()
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Analysis failed');
      }

      const data = await res.json();
      setPolicies(prev => prev.map(p => (p.id === policy.id ? data.policy : p)));
      setActiveAnalysisPolicy(data.policy);
    } catch (err: any) {
      alert(`AI Analysis error: ${err.message}`);
    } finally {
      setAnalyzingPolicyId(null);
    }
  };

  // Analyze Full Portfolio with AI
  const handleAnalyzePortfolio = async () => {
    if (policies.length === 0) {
      alert('Please add at least one policy to your vault before running portfolio analysis.');
      return;
    }

    setAnalyzingPortfolio(true);
    try {
      const res = await fetch('/api/policies/analyze-portfolio', {
        method: 'POST',
        headers: getAuthHeader()
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Portfolio analysis failed');
      }

      const data = await res.json();
      setPortfolioAnalysis(data);
      setIsPortfolioModalOpen(true);
    } catch (err: any) {
      alert(`Portfolio Analysis error: ${err.message}`);
    } finally {
      setAnalyzingPortfolio(false);
    }
  };

  // Upload Policy Document & Extract with AI
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Max 10MB
    if (file.size > 10 * 1024 * 1024) {
      setUploadError('File size exceeds 10MB limit.');
      return;
    }

    setExtractingFile(true);
    setUploadError(null);

    const reader = new FileReader();
    reader.onload = async () => {
      const base64Data = reader.result as string;
      try {
        const res = await fetch('/api/policies/extract-upload', {
          method: 'POST',
          headers: {
            ...getAuthHeader(),
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            fileData: base64Data,
            fileMimeType: file.type || 'application/pdf',
            fileName: file.name
          })
        });

        if (!res.ok) {
          const errData = await res.json();
          throw new Error(errData.error || 'Extraction failed');
        }

        const extracted = await res.json();

        // Populate Form Data with AI Extracted metadata
        setFormData({
          name: extracted.name || file.name.replace(/\.[^/.]+$/, ''),
          category: (CATEGORIES.includes(extracted.category) ? extracted.category : 'Other') as PolicyCategory,
          provider: extracted.provider || '',
          policyNumber: extracted.policyNumber || '',
          premiumAmount: extracted.premiumAmount ? extracted.premiumAmount.toString() : '',
          coverAmount: extracted.coverAmount ? extracted.coverAmount.toString() : '',
          startDate: extracted.startDate || new Date().toISOString().split('T')[0],
          renewalDate: extracted.renewalDate || '',
          beneficiaries: extracted.beneficiaries || '',
          notes: extracted.notes || (extracted.keyCoverages ? `Key Coverages:\n- ${extracted.keyCoverages.join('\n- ')}` : ''),
          fileName: file.name,
          fileType: file.type || 'application/pdf',
          fileData: base64Data
        });

        setIsUploadExtractModalOpen(false);
        setEditingPolicyId(null);
        setIsAddEditModalOpen(true);
      } catch (err: any) {
        setUploadError(err.message || 'Failed to parse policy document. Please enter details manually.');
      } finally {
        setExtractingFile(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsDataURL(file);
  };

  // Seed Sample Policies for quick exploration
  const handleSeedDemoPolicies = async () => {
    const samplePolicies: Partial<Policy>[] = [
      {
        name: 'Discovery Classic Comprehensive Medical Aid',
        category: 'Medical Aid',
        provider: 'Discovery Health',
        policyNumber: 'DH-9842104-ZA',
        premiumAmount: 4850,
        coverAmount: 0,
        startDate: '2024-01-01',
        renewalDate: '2026-12-31',
        beneficiaries: `${user.name} (Main Member)`,
        notes: 'Full private hospital network cover, R12,000 Medical Savings Account, Vitality Diamond active.'
      },
      {
        name: 'Sanlam Matrix Pure Life & Severe Illness Cover',
        category: 'Life Insurance',
        provider: 'Sanlam',
        policyNumber: 'SL-773419-LIF',
        premiumAmount: 1150,
        coverAmount: 3500000,
        startDate: '2023-06-15',
        renewalDate: '2026-06-15',
        beneficiaries: 'Spouse (100%)',
        notes: 'R3,500,000 Death cover + R1,000,000 Comprehensive Severe Illness accelerator.'
      },
      {
        name: 'OUTsurance Comprehensive Vehicle & Household',
        category: 'Vehicle & Household',
        provider: 'OUTsurance',
        policyNumber: 'OUT-498112-VH',
        premiumAmount: 1980,
        coverAmount: 650000,
        startDate: '2024-03-01',
        renewalDate: '2026-03-01',
        beneficiaries: 'N/A',
        notes: 'Toyota Fortuner + R250k Home Contents cover. Fixed excess of R2,500 with OUTbonus.'
      }
    ];

    try {
      setLoading(true);
      for (const sp of samplePolicies) {
        await fetch('/api/policies', {
          method: 'POST',
          headers: {
            ...getAuthHeader(),
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(sp)
        });
      }
      await fetchPolicies();
    } catch (err) {
      console.error('Failed to seed demo policies:', err);
    } finally {
      setLoading(false);
    }
  };

  const getScoreColor = (score: number) => {
    if (score >= 8) return 'bg-emerald-100 text-emerald-800 border-emerald-300';
    if (score >= 6) return 'bg-amber-100 text-amber-800 border-amber-300';
    return 'bg-rose-100 text-rose-800 border-rose-300';
  };

  const getValueBadge = (val?: string) => {
    switch (val) {
      case 'Excellent':
        return <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200">Excellent Value</span>;
      case 'Good':
        return <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-blue-100 text-blue-800 border border-blue-200">Good Value</span>;
      case 'Fair':
        return <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-100 text-amber-800 border border-amber-200">Fair Value</span>;
      case 'Needs Review':
        return <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-rose-100 text-rose-800 border border-rose-200">Needs Review</span>;
      default:
        return null;
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Top Header Banner */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200 shadow-xs relative overflow-hidden">
        <div className="absolute -right-16 -top-16 w-64 h-64 bg-emerald-50 rounded-full blur-3xl pointer-events-none opacity-70" />
        <div className="absolute right-32 -bottom-20 w-56 h-56 bg-amber-50 rounded-full blur-2xl pointer-events-none opacity-60" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center space-x-2">
              <span className="p-2 bg-emerald-100 text-emerald-800 rounded-xl">
                <Shield className="h-5 w-5" />
              </span>
              <span className="text-xs font-bold uppercase tracking-widest text-emerald-700">
                Central Policy Vault
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-neutral-900 tracking-tight">
              Insurance & Financial Policies
            </h1>
            <p className="text-sm text-neutral-600 leading-relaxed">
              Consolidate your life cover, medical aid, vehicles, household, and investments in one place.
              Use Gemini AI to audit cover adequacy, spot policy gaps, and optimize your monthly premiums.
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              onClick={() => setIsUploadExtractModalOpen(true)}
              className="flex items-center space-x-2 px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs sm:text-sm font-bold shadow-xs hover:shadow-md transition-all cursor-pointer"
            >
              <Upload className="h-4 w-4" />
              <span>Upload Policy</span>
            </button>

            <button
              onClick={handleOpenAdd}
              className="flex items-center space-x-2 px-4 py-2.5 bg-white hover:bg-neutral-100 text-neutral-800 border border-neutral-300 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer"
            >
              <Plus className="h-4 w-4 text-emerald-600" />
              <span>Add Manually</span>
            </button>

            {policies.length > 0 && (
              <button
                onClick={handleAnalyzePortfolio}
                disabled={analyzingPortfolio}
                className="flex items-center space-x-2 px-4 py-2.5 bg-linear-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50"
              >
                {analyzingPortfolio ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>Analyze All Policies</span>
              </button>
            )}
          </div>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-8 pt-6 border-t border-neutral-100">
          <div className="p-4 bg-neutral-50/80 rounded-2xl border border-neutral-100">
            <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block mb-1">
              Monthly Premiums
            </span>
            <div className="text-xl sm:text-2xl font-black text-neutral-900">
              {formatZAR(totalMonthlyPremiums)}
            </div>
            <span className="text-[11px] text-neutral-400 font-medium">Monthly cash commitment</span>
          </div>

          <div className="p-4 bg-neutral-50/80 rounded-2xl border border-neutral-100">
            <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block mb-1">
              Total Cover in Force
            </span>
            <div className="text-xl sm:text-2xl font-black text-emerald-800">
              {formatZAR(totalCoverInForce)}
            </div>
            <span className="text-[11px] text-neutral-400 font-medium">Sum insured across policies</span>
          </div>

          <div className="p-4 bg-neutral-50/80 rounded-2xl border border-neutral-100">
            <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block mb-1">
              Active Policies
            </span>
            <div className="text-xl sm:text-2xl font-black text-neutral-900">
              {policies.length}
            </div>
            <span className="text-[11px] text-neutral-400 font-medium">
              {analyzedPoliciesCount} analyzed with AI
            </span>
          </div>

          <div className="p-4 bg-neutral-50/80 rounded-2xl border border-neutral-100 flex flex-col justify-between">
            <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block mb-1">
              Portfolio Health
            </span>
            {portfolioAnalysis ? (
              <div className="flex items-center justify-between">
                <span className="text-xl sm:text-2xl font-black text-emerald-700">
                  {portfolioAnalysis.overallHealthScore}/10
                </span>
                <button
                  onClick={() => setIsPortfolioModalOpen(true)}
                  className="text-xs text-emerald-700 hover:text-emerald-900 font-bold underline cursor-pointer"
                >
                  View Audit
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <span className="text-xs text-neutral-500 font-medium">Not analyzed yet</span>
                {policies.length > 0 && (
                  <button
                    onClick={handleAnalyzePortfolio}
                    className="text-xs text-amber-600 hover:text-amber-700 font-bold underline cursor-pointer"
                  >
                    Run AI Audit
                  </button>
                )}
              </div>
            )}
            <span className="text-[11px] text-neutral-400 font-medium">Risk & coverage readiness</span>
          </div>
        </div>
      </div>

      {/* Filter and Search Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Category Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-2 md:pb-0 scrollbar-none">
          <button
            onClick={() => setSelectedCategory('All')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              selectedCategory === 'All'
                ? 'bg-neutral-900 text-white shadow-xs'
                : 'bg-white text-neutral-600 hover:bg-neutral-100 border border-neutral-200'
            }`}
          >
            All ({policies.length})
          </button>
          {CATEGORIES.map(cat => {
            const count = policies.filter(p => p.category === cat).length;
            if (count === 0 && selectedCategory !== cat) return null;
            return (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center space-x-1.5 ${
                  selectedCategory === cat
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'bg-white text-neutral-600 hover:bg-neutral-100 border border-neutral-200'
                }`}
              >
                <span>{cat}</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${selectedCategory === cat ? 'bg-emerald-900/40 text-white' : 'bg-neutral-100 text-neutral-500'}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search and Sort */}
        <div className="flex items-center gap-3">
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
            <input
              type="text"
              placeholder="Search provider, policy #..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-white border border-neutral-200 rounded-xl text-xs font-medium text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value as any)}
            className="px-3 py-2 bg-white border border-neutral-200 rounded-xl text-xs font-bold text-neutral-700 focus:outline-none cursor-pointer"
          >
            <option value="premium-desc">Highest Premium</option>
            <option value="premium-asc">Lowest Premium</option>
            <option value="cover-desc">Highest Cover Amount</option>
            <option value="name">Name (A-Z)</option>
          </select>
        </div>
      </div>

      {/* Main Policy Cards List */}
      {loading ? (
        <div className="py-20 text-center space-y-3">
          <Loader2 className="h-8 w-8 text-emerald-600 animate-spin mx-auto" />
          <p className="text-xs font-bold text-neutral-500 uppercase tracking-widest">
            Loading Policies Vault...
          </p>
        </div>
      ) : filteredPolicies.length === 0 ? (
        <div className="bg-white rounded-3xl p-8 sm:p-12 border border-neutral-200 text-center space-y-5">
          <div className="h-16 w-16 bg-emerald-50 text-emerald-700 rounded-2xl flex items-center justify-center mx-auto border border-emerald-100">
            <Shield className="h-8 w-8" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-lg font-bold text-neutral-900">
              {searchQuery || selectedCategory !== 'All'
                ? 'No policies found matching your filters'
                : 'Your Policy Vault is Empty'}
            </h3>
            <p className="text-xs text-neutral-500">
              {searchQuery || selectedCategory !== 'All'
                ? 'Try resetting your search query or selecting another category filter.'
                : 'Upload your insurance schedules, life cover documents, or medical aid summaries to keep them in one safe place and analyze them with AI.'}
            </p>
          </div>

          {!searchQuery && selectedCategory === 'All' && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                onClick={() => setIsUploadExtractModalOpen(true)}
                className="flex items-center space-x-2 px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer"
              >
                <Upload className="h-4 w-4" />
                <span>Upload Policy Document</span>
              </button>
              <button
                onClick={handleOpenAdd}
                className="flex items-center space-x-2 px-5 py-2.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Add Manually</span>
              </button>
              <button
                onClick={handleSeedDemoPolicies}
                className="flex items-center space-x-1.5 px-4 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                <Sparkles className="h-4 w-4 text-amber-600" />
                <span>Load Sample SA Policies</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredPolicies.map(policy => {
            const isAnalyzing = analyzingPolicyId === policy.id;
            const hasAnalysis = !!policy.aiAnalysis;

            return (
              <div
                key={policy.id}
                className="bg-white rounded-2xl border border-neutral-200 shadow-xs hover:shadow-md transition-all flex flex-col justify-between overflow-hidden group"
              >
                {/* Card Top */}
                <div className="p-5 space-y-4">
                  {/* Category & Actions */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-neutral-100 text-neutral-700 border border-neutral-200">
                      {policy.category}
                    </span>

                    <div className="flex items-center space-x-1">
                      <button
                        onClick={() => handleOpenEdit(policy)}
                        title="Edit Policy"
                        className="p-1.5 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => handleDeletePolicy(policy.id, policy.name)}
                        title="Delete Policy"
                        className="p-1.5 text-neutral-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Provider & Policy Name */}
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2 text-xs font-extrabold text-emerald-800 uppercase tracking-wider">
                      <span>{policy.provider}</span>
                      <span className="text-neutral-300">•</span>
                      <span className="text-neutral-400 font-mono text-[10px] lowercase tracking-normal">
                        #{policy.policyNumber}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-neutral-900 line-clamp-1 group-hover:text-emerald-800 transition-colors">
                      {policy.name}
                    </h3>
                  </div>

                  {/* Financial Stats Grid */}
                  <div className="grid grid-cols-2 gap-2 p-3 bg-neutral-50/90 rounded-xl border border-neutral-100">
                    <div>
                      <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
                        Monthly Premium
                      </span>
                      <span className="text-sm sm:text-base font-black text-neutral-900">
                        {formatZAR(policy.premiumAmount || 0)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
                        Cover Amount
                      </span>
                      <span className="text-sm sm:text-base font-black text-emerald-800">
                        {policy.coverAmount > 0 ? formatZAR(policy.coverAmount) : 'Full Plan'}
                      </span>
                    </div>
                  </div>

                  {/* Beneficiaries & Dates */}
                  <div className="space-y-1 text-xs text-neutral-500">
                    {policy.beneficiaries && (
                      <div className="flex items-center space-x-1.5 truncate">
                        <UserIcon className="h-3.5 w-3.5 text-neutral-400 shrink-0" />
                        <span className="truncate">Beneficiary: <strong className="text-neutral-700">{policy.beneficiaries}</strong></span>
                      </div>
                    )}
                    {policy.startDate && (
                      <div className="flex items-center space-x-1.5 text-[11px] text-neutral-400">
                        <Calendar className="h-3.5 w-3.5 shrink-0" />
                        <span>Started: {policy.startDate}</span>
                        {policy.renewalDate && <span> • Renewal: {policy.renewalDate}</span>}
                      </div>
                    )}
                    {policy.fileName && (
                      <div className="flex items-center space-x-1.5 text-[11px] text-emerald-700 pt-1">
                        <FileText className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">Attached: {policy.fileName}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Card Bottom / AI Action Footer */}
                <div className="px-5 py-3.5 bg-neutral-50/70 border-t border-neutral-100 flex items-center justify-between">
                  {hasAnalysis ? (
                    <div className="flex items-center space-x-2">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-black border ${getScoreColor(policy.aiAnalysis!.coverScore)}`}>
                        {policy.aiAnalysis!.coverScore}/10 Score
                      </span>
                      {getValueBadge(policy.aiAnalysis!.valueForMoney)}
                    </div>
                  ) : (
                    <span className="text-xs text-neutral-400 font-medium">Ready for AI review</span>
                  )}

                  <div className="flex items-center space-x-2">
                    {hasAnalysis ? (
                      <button
                        onClick={() => setActiveAnalysisPolicy(policy)}
                        className="flex items-center space-x-1 px-3 py-1.5 bg-white hover:bg-neutral-100 text-neutral-800 border border-neutral-200 rounded-xl text-xs font-bold transition-all cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5 text-emerald-600" />
                        <span>View AI Report</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => handleAnalyzePolicy(policy)}
                        disabled={isAnalyzing}
                        className="flex items-center space-x-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                      >
                        {isAnalyzing ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                        )}
                        <span>Analyze with AI</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Upload & AI Extraction Modal */}
      {isUploadExtractModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl border border-neutral-200 w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="px-6 py-5 border-b border-neutral-100 flex items-center justify-between bg-neutral-50/60">
              <div className="flex items-center space-x-3">
                <div className="p-2.5 bg-emerald-100 text-emerald-800 rounded-2xl">
                  <Upload className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-neutral-900">Upload Policy Schedule</h3>
                  <p className="text-xs text-neutral-500">Gemini AI will read and extract your policy details</p>
                </div>
              </div>
              <button
                onClick={() => setIsUploadExtractModalOpen(false)}
                className="p-2 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {uploadError && (
                <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700 flex items-start space-x-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{uploadError}</span>
                </div>
              )}

              {extractingFile ? (
                <div className="py-12 text-center space-y-4">
                  <div className="h-12 w-12 bg-emerald-50 text-emerald-700 rounded-2xl flex items-center justify-center mx-auto border border-emerald-200 animate-pulse">
                    <Sparkles className="h-6 w-6 animate-spin" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-sm font-bold text-neutral-900">Reading Policy Document with AI...</h4>
                    <p className="text-xs text-neutral-500 max-w-xs mx-auto">
                      Extracting provider, plan name, cover limits, premiums, and policy numbers...
                    </p>
                  </div>
                </div>
              ) : (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-neutral-200 hover:border-emerald-500 rounded-2xl p-8 text-center cursor-pointer transition-all bg-neutral-50/50 hover:bg-emerald-50/30 group"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,image/png,image/jpeg,image/jpg"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  <div className="h-12 w-12 bg-white text-neutral-400 group-hover:text-emerald-600 rounded-xl flex items-center justify-center mx-auto mb-3 shadow-xs border border-neutral-200 group-hover:border-emerald-200 transition-all">
                    <Upload className="h-6 w-6" />
                  </div>
                  <h4 className="text-sm font-bold text-neutral-800 mb-1">
                    Click to browse or drop policy schedule
                  </h4>
                  <p className="text-xs text-neutral-400">
                    Supports PDF schedules, scans, PNG, or JPEG documents (Max 10MB)
                  </p>
                </div>
              )}

              <div className="p-4 bg-neutral-50 rounded-2xl border border-neutral-100 space-y-2">
                <span className="text-xs font-bold text-neutral-700 flex items-center space-x-1.5">
                  <Info className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Supported South African Policies:</span>
                </span>
                <p className="text-[11px] text-neutral-500 leading-relaxed">
                  Discovery Health & Life, Sanlam Matrix, Old Mutual, OUTsurance, Momentum Gap & Life, Santam, Bonitas, Liberty, Hollard, 1Life, King Price, and more.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Policy Modal */}
      {isAddEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-200 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl border border-neutral-200 w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden my-auto animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="px-6 py-4 border-b border-neutral-100 flex items-center justify-between bg-neutral-50/60 shrink-0">
              <div className="flex items-center space-x-3">
                <div className="p-2 bg-emerald-100 text-emerald-800 rounded-xl">
                  {editingPolicyId ? <Edit3 className="h-5 w-5" /> : <Shield className="h-5 w-5" />}
                </div>
                <div>
                  <h3 className="text-base font-bold text-neutral-900">
                    {editingPolicyId ? 'Edit Policy Details' : 'Add Policy to Vault'}
                  </h3>
                  <p className="text-xs text-neutral-500">
                    {editingPolicyId ? 'Update policy terms and cover limits' : 'Enter policy terms or review AI extracted details'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsAddEditModalOpen(false)}
                className="p-2 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSavePolicy} className="p-6 space-y-4 overflow-y-auto flex-1">
              {formError && (
                <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700 flex items-start space-x-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {formData.fileName && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-800 flex items-center justify-between">
                  <div className="flex items-center space-x-2 truncate">
                    <FileText className="h-4 w-4 shrink-0" />
                    <span className="truncate">Attached: {formData.fileName}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFormData(prev => ({ ...prev, fileName: '', fileType: '', fileData: '' }))}
                    className="text-xs text-rose-600 hover:text-rose-800 ml-2 shrink-0 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              )}

              {/* Policy Name */}
              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1">
                  Policy Name / Plan Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Discovery Classic Comprehensive Medical Aid"
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3.5 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-sm font-medium text-neutral-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              {/* Category & Provider Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">
                    Category *
                  </label>
                  <select
                    value={formData.category}
                    onChange={e => setFormData({ ...formData, category: e.target.value as PolicyCategory })}
                    className="w-full px-3.5 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-sm font-bold text-neutral-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer"
                  >
                    {CATEGORIES.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">
                    Provider / Underwriter *
                  </label>
                  <input
                    type="text"
                    required
                    list="sa-providers"
                    placeholder="e.g. Sanlam, Discovery, OUTsurance"
                    value={formData.provider}
                    onChange={e => setFormData({ ...formData, provider: e.target.value })}
                    className="w-full px-3.5 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-sm font-medium text-neutral-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <datalist id="sa-providers">
                    {SA_PROVIDERS.map(p => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                </div>
              </div>

              {/* Policy Number & Monthly Premium */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">
                    Policy / Account Number
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. POL-849201"
                    value={formData.policyNumber}
                    onChange={e => setFormData({ ...formData, policyNumber: e.target.value })}
                    className="w-full px-3.5 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-sm font-mono text-neutral-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">
                    Monthly Premium (ZAR) *
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-neutral-400">R</span>
                    <input
                      type="number"
                      step="0.01"
                      required
                      placeholder="0.00"
                      value={formData.premiumAmount}
                      onChange={e => setFormData({ ...formData, premiumAmount: e.target.value })}
                      className="w-full pl-8 pr-3.5 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-sm font-bold text-neutral-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>
              </div>

              {/* Cover Amount & Start Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">
                    Sum Insured / Total Cover (ZAR)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-neutral-400">R</span>
                    <input
                      type="number"
                      step="1"
                      placeholder="e.g. 2500000 (or 0 for Medical)"
                      value={formData.coverAmount}
                      onChange={e => setFormData({ ...formData, coverAmount: e.target.value })}
                      className="w-full pl-8 pr-3.5 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-sm font-bold text-emerald-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={formData.startDate}
                    onChange={e => setFormData({ ...formData, startDate: e.target.value })}
                    className="w-full px-3.5 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-sm font-medium text-neutral-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer"
                  />
                </div>
              </div>

              {/* Renewal Date & Beneficiaries */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">
                    Renewal / Anniversary Date
                  </label>
                  <input
                    type="date"
                    value={formData.renewalDate}
                    onChange={e => setFormData({ ...formData, renewalDate: e.target.value })}
                    className="w-full px-3.5 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-sm font-medium text-neutral-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">
                    Beneficiary / Dependants
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Spouse (100%), Children"
                    value={formData.beneficiaries}
                    onChange={e => setFormData({ ...formData, beneficiaries: e.target.value })}
                    className="w-full px-3.5 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-sm font-medium text-neutral-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              {/* Notes & Excess / Terms */}
              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1">
                  Key Benefits, Excess / Deductibles, or Notes
                </label>
                <textarea
                  rows={3}
                  placeholder="e.g. Basic excess R2,500. Vitality diamond discount applied. Includes roadside assist."
                  value={formData.notes}
                  onChange={e => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full px-3.5 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-sm font-medium text-neutral-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              {/* Modal Actions */}
              <div className="pt-4 border-t border-neutral-100 flex items-center justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setIsAddEditModalOpen(false)}
                  className="px-4 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formSaving}
                  className="flex items-center space-x-2 px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50"
                >
                  {formSaving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  <span>{editingPolicyId ? 'Update Policy' : 'Save Policy'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Single Policy AI Detailed Analysis Modal */}
      {activeAnalysisPolicy && activeAnalysisPolicy.aiAnalysis && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-200 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl border border-neutral-200 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden my-auto animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="px-6 py-5 border-b border-neutral-100 flex items-center justify-between bg-neutral-50/60 shrink-0">
              <div className="flex items-center space-x-3">
                <div className="p-2.5 bg-emerald-100 text-emerald-800 rounded-2xl">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">
                      {activeAnalysisPolicy.provider}
                    </span>
                    <span className="text-neutral-300">•</span>
                    <span className="text-[11px] text-neutral-400 font-mono">
                      #{activeAnalysisPolicy.policyNumber}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-neutral-900">
                    {activeAnalysisPolicy.name}
                  </h3>
                </div>
              </div>

              <button
                onClick={() => setActiveAnalysisPolicy(null)}
                className="p-2 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Content */}
            <div className="p-6 space-y-6 overflow-y-auto flex-1">
              {/* Score and Overview Banner */}
              <div className="p-4 bg-neutral-50 rounded-2xl border border-neutral-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block">
                    AI Coverage Score & Value
                  </span>
                  <div className="flex items-center space-x-3">
                    <span className={`px-3 py-1 rounded-xl text-sm font-black border ${getScoreColor(activeAnalysisPolicy.aiAnalysis.coverScore)}`}>
                      {activeAnalysisPolicy.aiAnalysis.coverScore} / 10
                    </span>
                    {getValueBadge(activeAnalysisPolicy.aiAnalysis.valueForMoney)}
                  </div>
                </div>

                <div className="text-left sm:text-right">
                  <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block">
                    Current Monthly Premium
                  </span>
                  <span className="text-lg font-black text-neutral-900">
                    {formatZAR(activeAnalysisPolicy.premiumAmount)}
                  </span>
                </div>
              </div>

              {/* Summary */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                  Advisor Executive Summary
                </h4>
                <p className="text-sm text-neutral-700 leading-relaxed p-4 bg-emerald-50/50 border border-emerald-100 rounded-2xl">
                  {activeAnalysisPolicy.aiAnalysis.summary}
                </p>
              </div>

              {/* Key Coverages & Inclusions */}
              {activeAnalysisPolicy.aiAnalysis.keyCoverages?.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-800 flex items-center space-x-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    <span>Key Coverages & Inclusions</span>
                  </h4>
                  <ul className="space-y-1.5 p-4 bg-neutral-50 rounded-2xl border border-neutral-100">
                    {activeAnalysisPolicy.aiAnalysis.keyCoverages.map((cov, idx) => (
                      <li key={idx} className="text-xs text-neutral-700 flex items-start space-x-2">
                        <span className="text-emerald-600 font-bold">•</span>
                        <span>{cov}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Potential Gaps & Underinsurance Alerts */}
              {activeAnalysisPolicy.aiAnalysis.potentialGaps?.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-amber-800 flex items-center space-x-1.5">
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                    <span>Coverage Gaps & Blindspots</span>
                  </h4>
                  <ul className="space-y-1.5 p-4 bg-amber-50/50 rounded-2xl border border-amber-100">
                    {activeAnalysisPolicy.aiAnalysis.potentialGaps.map((gap, idx) => (
                      <li key={idx} className="text-xs text-amber-900 flex items-start space-x-2">
                        <span className="text-amber-600 font-bold">•</span>
                        <span>{gap}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Exclusions & Pitfalls */}
              {activeAnalysisPolicy.aiAnalysis.exclusionsOrRisks?.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-rose-800 flex items-center space-x-1.5">
                    <Info className="h-4 w-4 text-rose-600" />
                    <span>Notable Exclusions & Claim Conditions</span>
                  </h4>
                  <ul className="space-y-1.5 p-4 bg-rose-50/50 rounded-2xl border border-rose-100">
                    {activeAnalysisPolicy.aiAnalysis.exclusionsOrRisks.map((exc, idx) => (
                      <li key={idx} className="text-xs text-rose-900 flex items-start space-x-2">
                        <span className="text-rose-600 font-bold">•</span>
                        <span>{exc}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Cost Optimization Tips */}
              {activeAnalysisPolicy.aiAnalysis.costOptimizationTips?.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-700 flex items-center space-x-1.5">
                    <TrendingDown className="h-4 w-4 text-emerald-600" />
                    <span>Ways to Optimize Premium & Earn Rewards</span>
                  </h4>
                  <ul className="space-y-1.5 p-4 bg-neutral-50 rounded-2xl border border-neutral-100">
                    {activeAnalysisPolicy.aiAnalysis.costOptimizationTips.map((tip, idx) => (
                      <li key={idx} className="text-xs text-neutral-700 flex items-start space-x-2">
                        <span className="text-emerald-600 font-bold">✓</span>
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Broker / Advisor Checklist */}
              {activeAnalysisPolicy.aiAnalysis.recommendedQuestionsForBroker?.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-800 flex items-center space-x-1.5">
                    <HelpCircle className="h-4 w-4 text-neutral-500" />
                    <span>Recommended Questions for Your Broker</span>
                  </h4>
                  <ul className="space-y-1.5 p-4 bg-neutral-100/70 rounded-2xl border border-neutral-200">
                    {activeAnalysisPolicy.aiAnalysis.recommendedQuestionsForBroker.map((q, idx) => (
                      <li key={idx} className="text-xs text-neutral-800 flex items-start space-x-2">
                        <span className="text-neutral-500 font-bold">?</span>
                        <span>{q}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-neutral-100 flex items-center justify-between bg-neutral-50/60 shrink-0">
              <button
                onClick={() => handleAnalyzePolicy(activeAnalysisPolicy)}
                disabled={analyzingPolicyId === activeAnalysisPolicy.id}
                className="flex items-center space-x-1.5 px-4 py-2 bg-white hover:bg-neutral-100 text-neutral-800 border border-neutral-200 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
              >
                {analyzingPolicyId === activeAnalysisPolicy.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4 text-emerald-600" />
                )}
                <span>Re-Analyze Policy</span>
              </button>

              <button
                onClick={() => setActiveAnalysisPolicy(null)}
                className="px-5 py-2 bg-neutral-900 hover:bg-neutral-800 text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                Close Report
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Holistic Portfolio Analysis Modal */}
      {isPortfolioModalOpen && portfolioAnalysis && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-200 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl border border-neutral-200 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden my-auto animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="px-6 py-5 border-b border-neutral-100 flex items-center justify-between bg-neutral-50/60 shrink-0">
              <div className="flex items-center space-x-3">
                <div className="p-2.5 bg-amber-100 text-amber-800 rounded-2xl">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-neutral-900">
                    Comprehensive Portfolio Risk Audit
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Holistic review of your {policies.length} policies across life, health, assets, and wealth
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsPortfolioModalOpen(false)}
                className="p-2 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-6 overflow-y-auto flex-1">
              {/* Top Score Banner */}
              <div className="p-5 bg-linear-to-r from-emerald-50 to-neutral-50 rounded-2xl border border-emerald-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-bold text-emerald-800 uppercase tracking-wider block mb-1">
                    Overall Protection Readiness Score
                  </span>
                  <div className="flex items-baseline space-x-2">
                    <span className="text-3xl font-black text-emerald-900">
                      {portfolioAnalysis.overallHealthScore}
                    </span>
                    <span className="text-sm font-bold text-neutral-500">/ 10</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 text-left sm:text-right">
                  <div>
                    <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
                      Total Monthly Spend
                    </span>
                    <span className="text-sm sm:text-base font-black text-neutral-900">
                      {formatZAR(portfolioAnalysis.monthlyTotalPremiums || totalMonthlyPremiums)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
                      Total Cover in Force
                    </span>
                    <span className="text-sm sm:text-base font-black text-emerald-800">
                      {formatZAR(portfolioAnalysis.totalCoverInForce || totalCoverInForce)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Executive Summary */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                  Advisor Executive Summary
                </h4>
                <p className="text-sm text-neutral-800 leading-relaxed p-4 bg-neutral-50 rounded-2xl border border-neutral-100">
                  {portfolioAnalysis.executiveSummary}
                </p>
              </div>

              {/* Strengths & Critical Gaps Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Strengths */}
                <div className="p-4 bg-emerald-50/60 rounded-2xl border border-emerald-100 space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-900 flex items-center space-x-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    <span>Portfolio Strengths</span>
                  </h4>
                  <ul className="space-y-1.5">
                    {portfolioAnalysis.strengths?.map((s, idx) => (
                      <li key={idx} className="text-xs text-emerald-900 flex items-start space-x-2">
                        <span className="text-emerald-600 font-bold">•</span>
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Critical Gaps */}
                <div className="p-4 bg-rose-50/60 rounded-2xl border border-rose-100 space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-rose-900 flex items-center space-x-1.5">
                    <AlertTriangle className="h-4 w-4 text-rose-600" />
                    <span>Critical Coverage Blindspots</span>
                  </h4>
                  <ul className="space-y-1.5">
                    {portfolioAnalysis.criticalGaps?.map((g, idx) => (
                      <li key={idx} className="text-xs text-rose-900 flex items-start space-x-2">
                        <span className="text-rose-600 font-bold">•</span>
                        <span>{g}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Savings Opportunities */}
              {portfolioAnalysis.savingsOpportunities?.length > 0 && (
                <div className="p-4 bg-amber-50/60 rounded-2xl border border-amber-100 space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-amber-900 flex items-center space-x-1.5">
                    <TrendingDown className="h-4 w-4 text-amber-600" />
                    <span>Premium Savings Opportunities</span>
                  </h4>
                  <ul className="space-y-1.5">
                    {portfolioAnalysis.savingsOpportunities.map((sav, idx) => (
                      <li key={idx} className="text-xs text-amber-900 flex items-start space-x-2">
                        <span className="text-amber-600 font-bold">✓</span>
                        <span>{sav}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Recommended Next Steps */}
              {portfolioAnalysis.recommendedNextSteps?.length > 0 && (
                <div className="p-4 bg-neutral-50 rounded-2xl border border-neutral-100 space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-800 flex items-center space-x-1.5">
                    <Check className="h-4 w-4 text-emerald-600" />
                    <span>Recommended Next Steps</span>
                  </h4>
                  <ul className="space-y-1.5">
                    {portfolioAnalysis.recommendedNextSteps.map((step, idx) => (
                      <li key={idx} className="text-xs text-neutral-800 flex items-start space-x-2">
                        <span className="text-emerald-700 font-bold">→</span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-neutral-100 flex items-center justify-between bg-neutral-50/60 shrink-0">
              <button
                onClick={handleAnalyzePortfolio}
                disabled={analyzingPortfolio}
                className="flex items-center space-x-1.5 px-4 py-2 bg-white hover:bg-neutral-100 text-neutral-800 border border-neutral-200 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
              >
                {analyzingPortfolio ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4 text-amber-600" />
                )}
                <span>Re-Audit Portfolio</span>
              </button>

              <button
                onClick={() => setIsPortfolioModalOpen(false)}
                className="px-5 py-2 bg-neutral-900 hover:bg-neutral-800 text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
