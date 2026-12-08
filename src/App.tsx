import { useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './lib/auth';
import AuthPage from './pages/AuthPage';
import OnboardingFlow from './pages/OnboardingFlow';
import Dashboard from './pages/Dashboard';
import BudgetEditor from './pages/BudgetEditor';
import Navigation from './components/Navigation';
import { AppVersion, PageLoader } from './components/ui';

/** Reads ?resetToken=...&email=... once, then strips it from the address bar. */
function useResetParams() {
  const [params] = useState(() => {
    const q = new URLSearchParams(window.location.search);
    const token = q.get('resetToken');
    const email = q.get('email') || '';
    if (token) window.history.replaceState({}, '', window.location.pathname);
    return token ? { token, email } : null;
  });
  return params;
}

export default function App() {
  const { user, loading } = useAuth();
  const reset = useResetParams();
  const [resetDone, setResetDone] = useState(false);

  // A reset link always wins, even if a previous session token is stored.
  if (reset && !resetDone) {
    return <AuthPage initialMode="reset" resetToken={reset.token} resetEmail={reset.email} onResetComplete={() => setResetDone(true)} />;
  }
  if (loading) return <PageLoader />;
  if (!user) return <AuthPage />;
  if (!user.onboarded) return <OnboardingFlow />;

  return (
    <div className="min-h-screen">
      <Navigation />
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/budgets/:id" element={<BudgetEditor />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <footer className="pb-6"><AppVersion /></footer>
    </div>
  );
}
