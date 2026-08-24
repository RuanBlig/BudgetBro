import React, { useState } from 'react';
import { useLocation } from 'wouter';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronRight, Phone, Briefcase, CheckCircle, ArrowRight, Heart } from 'lucide-react';
import { getAuthHeader, validateSAPhone } from '../utils.js';
import { User } from '../types.js';

interface OnboardingFlowProps {
  user: User;
  onComplete: (updatedUser: User) => void;
}

export default function OnboardingFlow({ user, onComplete }: OnboardingFlowProps) {
  const [, setLocation] = useLocation();
  const [step, setStep] = useState(1);
  const [phone, setPhone] = useState('');
  const [isBusinessOwner, setIsBusinessOwner] = useState(false);
  const [phoneError, setPhoneError] = useState('');
  const [loading, setLoading] = useState(false);

  const nextStep = () => {
    if (step === 2) {
      if (!validateSAPhone(phone)) {
        setPhoneError('Please enter a valid South African phone number (e.g. 082 123 4567)');
        return;
      } else {
        setPhoneError('');
      }
    }
    setStep(prev => prev + 1);
  };

  const prevStep = () => {
    setStep(prev => prev - 1);
  };

  const finishOnboarding = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/auth/onboarding', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeader()
        },
        body: JSON.stringify({
          phone,
          isBusinessOwner,
          wantsFinancialPlanning: false
        })
      });

      if (!response.ok) {
        throw new Error('Onboarding update failed');
      }

      const updatedUser = await response.json();
      onComplete(updatedUser);
      setLocation('/');
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const containerVariants = {
    hidden: { opacity: 0, x: 20 },
    visible: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -20 }
  };

  return (
    <div className="min-h-screen bg-[#F4F2EE] flex flex-col justify-between py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full mx-auto bg-white rounded-[24px] shadow-sm border border-[#E5E1DA] overflow-hidden flex flex-col">
        {/* Header Progress Bar */}
        <div className="w-full bg-[#EEECE9] h-2 flex">
          {[1, 2, 3, 4].map((s) => (
            <div
              key={s}
              className={`h-full transition-all duration-300 ${
                s <= step ? 'bg-emerald-600' : 'bg-transparent'
              }`}
              style={{ width: '25%' }}
            />
          ))}
        </div>

        <div className="p-8 flex-1 flex flex-col justify-between min-h-[460px]">
          <AnimatePresence mode="wait">
            {step === 1 && (
              <motion.div
                key="step1"
                variants={containerVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                transition={{ duration: 0.3 }}
                className="space-y-6"
              >
                <div className="inline-flex items-center justify-center p-3 bg-emerald-50 border border-emerald-100 rounded-xl text-emerald-600 mb-2">
                  <Heart className="h-8 w-8" />
                </div>
                <h2 className="text-3xl font-bold text-[#1A1A1A] tracking-tight">
                  Welcome to BudgetBro
                </h2>
                <p className="text-neutral-600 leading-relaxed text-sm">
                  The smart budget companion designed specifically for South Africans. We help you go from raw bank statements to an organized, actionable budget in minutes.
                </p>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="step2"
                variants={containerVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                transition={{ duration: 0.3 }}
                className="space-y-6"
              >
                <div className="inline-flex items-center justify-center p-3 bg-emerald-50 border border-emerald-100 rounded-xl text-emerald-600 mb-2">
                  <Phone className="h-8 w-8" />
                </div>
                <h2 className="text-2xl font-bold text-[#1A1A1A]">
                  What is your phone number?
                </h2>
                <p className="text-neutral-600 text-sm">
                  We use this to verify and secure your account.
                </p>
                <div className="space-y-2">
                  <label htmlFor="phone" className="block text-xs font-semibold text-neutral-500 uppercase tracking-wider">
                    South African Phone Number
                  </label>
                  <input
                    id="phone"
                    type="tel"
                    placeholder="e.g. 082 123 4567"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      setPhoneError('');
                    }}
                    className="w-full px-4 py-3 rounded-xl border border-[#E5E1DA] text-neutral-800 focus:outline-none focus:border-emerald-500 transition-all font-mono text-sm bg-white"
                  />
                  {phoneError && (
                    <p className="text-xs text-red-500 mt-1">{phoneError}</p>
                  )}
                </div>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="step3"
                variants={containerVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                transition={{ duration: 0.3 }}
                className="space-y-6"
              >
                <div className="inline-flex items-center justify-center p-3 bg-emerald-50 border border-emerald-100 rounded-xl text-emerald-600 mb-2">
                  <Briefcase className="h-8 w-8" />
                </div>
                <h2 className="text-2xl font-bold text-[#1A1A1A]">
                  Are you a business owner?
                </h2>
                <p className="text-neutral-600 text-sm">
                  BudgetBro supports Personal, Business, and Combined (both business and personal in one) budgets.
                </p>
                <div className="space-y-4">
                  <button
                    onClick={() => setIsBusinessOwner(true)}
                    className={`w-full p-4 rounded-xl border text-left transition-all cursor-pointer ${
                      isBusinessOwner
                        ? 'border-emerald-600 bg-emerald-50/30 ring-2 ring-emerald-500/10'
                        : 'border-[#E5E1DA] hover:border-emerald-200 bg-white'
                    }`}
                  >
                    <div className="font-bold text-neutral-800 text-sm">Yes, I run a business / side-hustle</div>
                    <div className="text-xs text-neutral-500 mt-1">Unlock combined and business budget features.</div>
                  </button>

                  <button
                    onClick={() => setIsBusinessOwner(false)}
                    className={`w-full p-4 rounded-xl border text-left transition-all cursor-pointer ${
                      !isBusinessOwner
                        ? 'border-emerald-600 bg-emerald-50/30 ring-2 ring-emerald-500/10'
                        : 'border-[#E5E1DA] hover:border-emerald-200 bg-white'
                    }`}
                  >
                    <div className="font-bold text-neutral-800 text-sm">No, just personal budgeting</div>
                    <div className="text-xs text-neutral-500 mt-1">Keep things simple with personal finance sections.</div>
                  </button>
                </div>
              </motion.div>
            )}

            {step === 4 && (
              <motion.div
                key="step4"
                variants={containerVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                transition={{ duration: 0.3 }}
                className="space-y-6 text-center py-6"
              >
                <div className="inline-flex items-center justify-center p-4 bg-emerald-50 rounded-full text-emerald-600 mb-2 animate-bounce">
                  <CheckCircle className="h-16 w-16" />
                </div>
                <h2 className="text-3xl font-bold text-[#1A1A1A] tracking-tight">
                  You're all set!
                </h2>
                <p className="text-neutral-600 text-sm leading-relaxed max-w-xs mx-auto">
                  BudgetBro is ready to help you master your cash flow, analyze spending patterns, and track your South African savings goals.
                </p>
                <div className="bg-[#F8F6F3] p-4 rounded-xl border border-[#EEECE9] text-left text-xs text-neutral-500 space-y-1.5 font-mono">
                  <div><strong>Account Profile:</strong> {user.name}</div>
                  <div><strong>Phone Number:</strong> {phone}</div>
                  <div><strong>Onboarding Type:</strong> {isBusinessOwner ? 'Business Owner' : 'Personal User'}</div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Navigation Controls */}
          <div className="flex justify-between items-center pt-8 border-t border-[#E5E1DA] mt-8">
            {step > 1 && step < 4 ? (
              <button
                type="button"
                onClick={prevStep}
                className="px-4 py-2 text-sm font-semibold text-neutral-500 hover:text-neutral-800 transition-colors cursor-pointer"
              >
                Back
              </button>
            ) : (
              <div />
            )}

            {step < 4 ? (
              <button
                type="button"
                onClick={nextStep}
                className="flex items-center space-x-2 bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 rounded-xl font-semibold text-sm transition-all shadow-sm cursor-pointer"
              >
                <span>Continue</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={loading}
                onClick={finishOnboarding}
                className="w-full flex items-center justify-center space-x-2 bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 rounded-xl font-semibold text-sm transition-all shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {loading ? (
                  <span>Saving Profile...</span>
                ) : (
                  <>
                    <span>Enter BudgetBro</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
