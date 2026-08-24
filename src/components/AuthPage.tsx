import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ShieldCheck, Heart, Mail, Lock, User as UserIcon, Eye, EyeOff, ArrowRight, RefreshCw } from 'lucide-react';
import { User } from '../types.js';

interface AuthPageProps {
  onAuthSuccess: (token: string, user: User) => void;
}

type AuthMode = 'login' | 'signup' | 'forgot';

export default function AuthPage({ onAuthSuccess }: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const handleToggleMode = (newMode: AuthMode) => {
    setMode(newMode);
    setError('');
    setSuccess('');
    setPassword('');
    setNewPassword('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      if (mode === 'login') {
        const response = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password })
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || 'Authentication failed');
        }

        localStorage.setItem('budget_ai_token', data.token);
        onAuthSuccess(data.token, data.user);
      } else if (mode === 'signup') {
        const response = await fetch('/api/auth/signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, name })
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || 'Registration failed');
        }

        localStorage.setItem('budget_ai_token', data.token);
        onAuthSuccess(data.token, data.user);
      } else if (mode === 'forgot') {
        const response = await fetch('/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, name, newPassword })
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || 'Failed to reset password');
        }

        setSuccess('Password reset successfully! You can now log in with your new password.');
        setMode('login');
        setPassword('');
      }
    } catch (err: any) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F2EE] flex items-center justify-center p-4">
      <div className="max-w-md w-full space-y-6 bg-white p-8 rounded-[24px] shadow-sm border border-[#E5E1DA]">
        
        {/* Header Section */}
        <div className="text-center space-y-2">
          <img
            src="/src/BudgetBro-logo.png"
            alt="BudgetBro"
            referrerPolicy="no-referrer"
            className="h-14 w-auto mx-auto object-contain mb-1"
          />
          <h1 className="text-4xl font-bold text-[#1A1A1A] tracking-tight">
            BudgetBro
          </h1>
          <p className="text-neutral-500 text-sm">
            {mode === 'login' && 'Log in to your account securely'}
            {mode === 'signup' && 'Create your BudgetBro account to start'}
            {mode === 'forgot' && 'Reset your account password'}
          </p>
        </div>

        {/* Feedback Messages */}
        <AnimatePresence mode="wait">
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-xl text-sm font-medium"
            >
              {error}
            </motion.div>
          )}

          {success && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-3 rounded-xl text-sm font-medium"
            >
              {success}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          
          {/* Name Field (for Sign Up and Forgot Password) */}
          {(mode === 'signup' || mode === 'forgot') && (
            <div className="space-y-1">
              <label className="text-xs font-semibold text-neutral-500 uppercase tracking-wider block">
                Full Name
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-neutral-400">
                  <UserIcon className="h-5 w-5" />
                </div>
                <input
                  type="text"
                  required
                  placeholder={mode === 'signup' ? "e.g. Karabo" : "Name on your account"}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="pl-10 w-full px-4 py-3 border border-[#E5E1DA] rounded-xl text-neutral-800 placeholder-neutral-400 focus:outline-none focus:border-emerald-500 transition-all text-sm bg-white"
                />
              </div>
            </div>
          )}

          {/* Email Field (Always visible) */}
          <div className="space-y-1">
            <label className="text-xs font-semibold text-neutral-500 uppercase tracking-wider block">
              Email Address
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-neutral-400">
                <Mail className="h-5 w-5" />
              </div>
              <input
                type="email"
                required
                placeholder="karabo@youremail.co.za"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="pl-10 w-full px-4 py-3 border border-[#E5E1DA] rounded-xl text-neutral-800 placeholder-neutral-400 focus:outline-none focus:border-emerald-500 transition-all text-sm bg-white"
              />
            </div>
          </div>

          {/* Password Field (for Login and Signup) */}
          {(mode === 'login' || mode === 'signup') && (
            <div className="space-y-1">
              <div className="flex justify-between items-center">
                <label className="text-xs font-semibold text-neutral-500 uppercase tracking-wider block">
                  Password
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => handleToggleMode('forgot')}
                    className="text-xs font-medium text-emerald-600 hover:text-emerald-700 transition-all"
                  >
                    Forgot Password?
                  </button>
                )}
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-neutral-400">
                  <Lock className="h-5 w-5" />
                </div>
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  placeholder={mode === 'signup' ? "At least 6 characters" : "••••••••"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-10 pr-10 w-full px-4 py-3 border border-[#E5E1DA] rounded-xl text-neutral-800 placeholder-neutral-400 focus:outline-none focus:border-emerald-500 transition-all text-sm bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-neutral-400 hover:text-neutral-600"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          )}

          {/* New Password Field (for Reset Password) */}
          {mode === 'forgot' && (
            <div className="space-y-1">
              <label className="text-xs font-semibold text-neutral-500 uppercase tracking-wider block">
                New Password
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-neutral-400">
                  <Lock className="h-5 w-5" />
                </div>
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  placeholder="Enter new password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="pl-10 pr-10 w-full px-4 py-3 border border-[#E5E1DA] rounded-xl text-neutral-800 placeholder-neutral-400 focus:outline-none focus:border-emerald-500 transition-all text-sm bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-neutral-400 hover:text-neutral-600"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-3 px-4 rounded-xl shadow-sm transition-all focus:outline-none text-sm disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <RefreshCw className="h-4 w-4 animate-spin" />
                {mode === 'login' && 'Signing In...'}
                {mode === 'signup' && 'Creating Account...'}
                {mode === 'forgot' && 'Resetting Password...'}
              </span>
            ) : (
              <span className="flex items-center gap-2">
                {mode === 'login' && 'Sign In'}
                {mode === 'signup' && 'Create Account'}
                {mode === 'forgot' && 'Reset Password'}
                <ArrowRight className="h-4 w-4" />
              </span>
            )}
          </button>
        </form>

        {/* Footer/Switch mode Section */}
        <div className="text-center space-y-4">
          <p className="text-sm text-neutral-500">
            {mode === 'login' ? (
              <>
                New to BudgetBro?{' '}
                <button
                  type="button"
                  onClick={() => handleToggleMode('signup')}
                  className="font-semibold text-emerald-600 hover:text-emerald-700 transition-all focus:outline-none"
                >
                  Create an account
                </button>
              </>
            ) : mode === 'signup' ? (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => handleToggleMode('login')}
                  className="font-semibold text-emerald-600 hover:text-emerald-700 transition-all focus:outline-none"
                >
                  Sign In
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => handleToggleMode('login')}
                className="font-semibold text-emerald-600 hover:text-emerald-700 transition-all focus:outline-none text-sm"
              >
                Back to Sign In
              </button>
            )}
          </p>
        </div>

      </div>
    </div>
  );
}
