import React, { useState, useEffect } from 'react';
import { Route, Switch, useLocation } from 'wouter';
import AuthPage from './components/AuthPage.js';
import OnboardingFlow from './components/OnboardingFlow.js';
import Navigation from './components/Navigation.js';
import Dashboard from './components/Dashboard.js';
import BudgetEditor from './components/BudgetEditor.js';
import PoliciesPage from './components/PoliciesPage.js';
import { User } from './types.js';
import { getAuthHeader } from './utils.js';

export default function App() {
  const [token, setToken] = useState<string | null>(localStorage.getItem('budget_ai_token'));
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [, setLocation] = useLocation();

  const fetchUserProfile = async () => {
    if (!token) {
      setLoading(false);
      return;
    }

    try {
      const response = await fetch('/api/auth/me', {
        headers: getAuthHeader()
      });

      if (response.ok) {
        const userData = await response.json();
        setUser(userData);
      } else {
        // Token is invalid/expired
        localStorage.removeItem('budget_ai_token');
        setToken(null);
        setUser(null);
      }
    } catch (err) {
      console.error('Failed to fetch user profile:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUserProfile();
  }, [token]);

  const handleAuthSuccess = (newToken: string, authenticatedUser: User) => {
    setToken(newToken);
    setUser(authenticatedUser);
    
    // Redirect based on onboarding state
    if (!authenticatedUser.onboardingComplete) {
      setLocation('/onboarding');
    } else {
      setLocation('/');
    }
  };

  const handleOnboardingComplete = (updatedUser: User) => {
    setUser(updatedUser);
  };

  const handleLogout = () => {
    setToken(null);
    setUser(null);
    setLocation('/login');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-neutral-900 flex items-center justify-center text-white">
        <div className="space-y-4 text-center">
          <div className="h-10 w-10 border-4 border-amber-500/20 border-t-amber-500 animate-spin rounded-full mx-auto" />
          <p className="text-xs font-mono tracking-widest text-neutral-400 uppercase">Verifying Ledger Securing...</p>
        </div>
      </div>
    );
  }

  // Not logged in -> Show login/signup screen
  if (!token || !user) {
    return <AuthPage onAuthSuccess={handleAuthSuccess} />;
  }

  // Logged in but Onboarding incomplete -> Enforce onboarding flow
  if (!user.onboardingComplete) {
    return <OnboardingFlow user={user} onComplete={handleOnboardingComplete} />;
  }

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900 flex flex-col">
      <Navigation user={user} onLogout={handleLogout} onUpdateUser={setUser} />
      
      <main className="flex-1">
        <Switch>
          <Route path="/">
            <Dashboard user={user} onUpdateUser={setUser} />
          </Route>
          
          <Route path="/onboarding">
            <div className="py-12">
              <OnboardingFlow user={user} onComplete={handleOnboardingComplete} />
            </div>
          </Route>
          
          <Route path="/budget/:id">
            {(params) => (
              <BudgetEditor
                budgetId={params.id}
                user={user}
                onBack={() => setLocation('/')}
              />
            )}
          </Route>
          
          <Route path="/policies">
            <PoliciesPage user={user} />
          </Route>

          <Route>
            <div className="max-w-md mx-auto text-center py-20 space-y-4">
              <h2 className="text-2xl font-black text-neutral-800">Page not found</h2>
              <button onClick={() => setLocation('/')} className="px-5 py-2.5 bg-neutral-900 text-white rounded-xl text-xs font-bold shadow">
                Go to Dashboard
              </button>
            </div>
          </Route>
        </Switch>
      </main>
    </div>
  );
}
