import React, { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { LogOut, User as UserIcon, KeyRound, X, Check, Loader2, Shield, LayoutDashboard } from 'lucide-react';
import { logout, getAuthHeader } from '../utils.js';
import { User as UserType } from '../types.js';

const budgetBroLogo = '/src/BudgetBro-logo.png';

interface NavigationProps {
  user: UserType;
  onLogout: () => void;
  onUpdateUser?: (updated: UserType) => void;
}

export default function Navigation({ user, onLogout, onUpdateUser }: NavigationProps) {
  const [location] = useLocation();
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  // Profile edit form state
  const [firstName, setFirstName] = useState(user.firstName || user.name?.split(' ')[0] || '');
  const [lastName, setLastName] = useState(user.lastName || user.name?.split(' ').slice(1).join(' ') || '');
  const [displayName, setDisplayName] = useState(user.displayName || user.name || '');
  const [city, setCity] = useState(user.city || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleLogoutClick = () => {
    logout();
    onLogout();
  };

  const handleOpenProfile = () => {
    setFirstName(user.firstName || user.name?.split(' ')[0] || '');
    setLastName(user.lastName || user.name?.split(' ').slice(1).join(' ') || '');
    setDisplayName(user.displayName || user.name || '');
    setCity(user.city || '');
    setCurrentPassword('');
    setNewPassword('');
    setError(null);
    setSuccess(null);
    setIsProfileOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const calculatedName = displayName.trim() || `${firstName.trim()} ${lastName.trim()}`.trim();

    if (!calculatedName) {
      setError('Name or Display Name cannot be empty');
      return;
    }

    if (newPassword && newPassword.trim().length < 4) {
      setError('New password must be at least 4 characters');
      return;
    }

    setSaving(true);
    try {
      const response = await fetch('/api/auth/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeader()
        },
        body: JSON.stringify({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          displayName: displayName.trim(),
          city: city.trim(),
          name: calculatedName,
          ...(newPassword ? { newPassword: newPassword.trim(), currentPassword } : {})
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to update profile');
      }

      setSuccess('Profile updated successfully!');
      if (onUpdateUser) {
        onUpdateUser(data);
      }
      setTimeout(() => {
        setIsProfileOpen(false);
        setSuccess(null);
        setCurrentPassword('');
        setNewPassword('');
      }, 1200);
    } catch (err: any) {
      setError(err.message || 'An error occurred while updating profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <nav className="bg-white text-[#1A1A1A] border-b border-[#E5E1DA] sticky top-0 z-40 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Logo */}
            <div className="flex items-center space-x-3">
              <Link href="/" className="flex items-center space-x-2.5 focus:outline-none">
                <img 
                  src={budgetBroLogo} 
                  alt="BudgetBro Logo" 
                  referrerPolicy="no-referrer"
                  className="h-8 sm:h-9 w-auto object-contain"
                />
                <span className="font-extrabold text-lg sm:text-xl tracking-tight text-[#1A1A1A] hover:text-emerald-700 transition-colors">
                  BudgetBro
                </span>
              </Link>
            </div>

            {/* Navigation Menu */}
            <div className="flex items-center space-x-1 sm:space-x-2">
              <Link
                href="/"
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                  location === '/' || location.startsWith('/budget/')
                    ? 'bg-neutral-100 text-neutral-900 font-extrabold'
                    : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100/70'
                }`}
              >
                <LayoutDashboard className="h-4 w-4 text-neutral-500" />
                <span className="hidden xs:inline sm:inline">Budgets</span>
              </Link>

              <Link
                href="/policies"
                className={`flex items-center space-x-1.5 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                  location === '/policies'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80 shadow-xs font-extrabold'
                    : 'text-neutral-700 hover:text-emerald-800 hover:bg-emerald-50/50'
                }`}
              >
                <Shield className="h-4 w-4 text-emerald-600" />
                <span>Policies</span>
              </Link>
            </div>

            {/* Profile Tab */}
            <div className="flex items-center">
              <button
                onClick={handleOpenProfile}
                title="Edit Profile"
                className="flex items-center space-x-2.5 px-3 py-1.5 rounded-xl hover:bg-neutral-100/80 transition-colors cursor-pointer border border-transparent hover:border-neutral-200 group text-left focus:outline-none"
              >
                <div className="p-1.5 bg-emerald-100 text-emerald-800 rounded-lg group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                  <UserIcon className="h-4 w-4" />
                </div>
                <div className="flex flex-col items-start text-left">
                  <span className="text-xs font-bold text-neutral-800 group-hover:text-emerald-700 transition-colors">
                    {user.name}
                  </span>
                  <span className="text-[10px] text-neutral-400 font-mono">
                    {user.isBusinessOwner ? 'Business Owner' : 'Personal User'}
                  </span>
                </div>
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* Mini Profile Modal */}
      {isProfileOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl border border-neutral-200 w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden relative animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="px-5 sm:px-6 py-4 border-b border-neutral-100 flex items-center justify-between bg-neutral-50/60 shrink-0">
              <div className="flex items-center space-x-3">
                <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl shrink-0">
                  <UserIcon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-bold text-[#1A1A1A] text-base">Account Profile</h3>
                  <p className="text-xs text-neutral-500">Edit your profile details and security credentials</p>
                </div>
              </div>
              <button
                onClick={() => setIsProfileOpen(false)}
                className="p-2 rounded-lg text-neutral-400 hover:text-neutral-700 hover:bg-neutral-200/60 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSaveProfile} className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1">
              {error && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-semibold">
                  {error}
                </div>
              )}

              {success && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-700 text-xs font-semibold flex items-center gap-2">
                  <Check className="h-4 w-4" />
                  {success}
                </div>
              )}

              {/* Email (Read Only) */}
              <div>
                <label className="block text-xs font-semibold text-neutral-500 uppercase tracking-wider mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  value={user.email}
                  disabled
                  className="w-full px-3.5 py-3 sm:py-2.5 bg-neutral-100 border border-neutral-200 rounded-xl text-sm font-medium text-neutral-500 cursor-not-allowed"
                />
              </div>

              {/* Full Name | Surname Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-3">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 uppercase tracking-wider mb-1">
                    First Name / Full Name
                  </label>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="First Name"
                    className="w-full px-3.5 py-3 sm:py-2.5 bg-white border border-neutral-300 rounded-xl text-sm font-medium text-[#1A1A1A] focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-all"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 uppercase tracking-wider mb-1">
                    Surname
                  </label>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Surname"
                    className="w-full px-3.5 py-3 sm:py-2.5 bg-white border border-neutral-300 rounded-xl text-sm font-medium text-[#1A1A1A] focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-all"
                  />
                </div>
              </div>

              {/* Display Name Field */}
              <div>
                <label className="block text-xs font-semibold text-neutral-700 uppercase tracking-wider mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="How should BudgetBro address you?"
                  className="w-full px-3.5 py-3 sm:py-2.5 bg-white border border-neutral-300 rounded-xl text-sm font-medium text-[#1A1A1A] focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-all"
                />
              </div>

              {/* City Field */}
              <div>
                <label className="block text-xs font-semibold text-neutral-700 uppercase tracking-wider mb-1">
                  City
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Johannesburg, Cape Town, Durban"
                  className="w-full px-3.5 py-3 sm:py-2.5 bg-white border border-neutral-300 rounded-xl text-sm font-medium text-[#1A1A1A] focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-all"
                />
              </div>

              {/* Password Section */}
              <div className="pt-2 border-t border-neutral-100 space-y-3">
                <span className="text-xs font-bold text-neutral-700 flex items-center gap-1.5">
                  <KeyRound className="h-3.5 w-3.5 text-neutral-500" />
                  Password
                </span>

                <div>
                  <label className="block text-xs sm:text-[11px] font-medium text-neutral-600 mb-1">
                    New Password
                  </label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password (min 4 chars)"
                    className="w-full px-3.5 py-3 sm:py-2 bg-white border border-neutral-300 rounded-xl text-sm font-medium text-[#1A1A1A] focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-all"
                  />
                </div>

                {newPassword.length > 0 && (
                  <div>
                    <label className="block text-xs sm:text-[11px] font-medium text-neutral-600 mb-1">
                      Current Password (for verification)
                    </label>
                    <input
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Enter current password"
                      className="w-full px-3.5 py-3 sm:py-2 bg-white border border-neutral-300 rounded-xl text-sm font-medium text-[#1A1A1A] focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-all"
                    />
                  </div>
                )}
              </div>

              {/* Modal Actions */}
              <div className="pt-4 border-t border-neutral-100 flex items-center justify-between shrink-0">
                <button
                  type="button"
                  onClick={handleLogoutClick}
                  className="px-3.5 py-2.5 sm:py-2 rounded-xl text-sm sm:text-xs font-bold text-rose-600 hover:text-rose-700 hover:bg-rose-50 border border-rose-200/80 transition-colors flex items-center space-x-1.5 cursor-pointer"
                >
                  <LogOut className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                  <span>Logout</span>
                </button>

                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => setIsProfileOpen(false)}
                    className="px-4 py-2.5 sm:py-2 rounded-xl text-sm sm:text-xs font-bold text-neutral-600 hover:bg-neutral-100 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2.5 sm:py-2 rounded-xl text-sm sm:text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-all flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    {saving ? (
                      <>
                        <Loader2 className="h-4 w-4 sm:h-3.5 sm:w-3.5 animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <span>Save Changes</span>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
