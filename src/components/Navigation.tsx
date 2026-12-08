import { useState, type FormEvent } from 'react';
import { NavLink, Link } from 'react-router-dom';
import { LayoutDashboard, LogOut, UserCircle } from 'lucide-react';
import { api, tokenStore } from '../lib/api';
import { changePassword, deleteAccount } from '../lib/account';
import { useAuth } from '../lib/auth';
import type { PublicUser } from '../lib/types';
import { ErrorNote, Field, Logo, Modal, Spinner, SuccessNote } from './ui';

export default function Navigation() {
  const { user } = useAuth();
  const [profileOpen, setProfileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link to="/"><Logo /></Link>
        <nav className="flex items-center gap-1">
          <NavLink to="/" end className={({ isActive }) => `inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition ${isActive ? 'bg-emerald-deep text-white' : 'text-neutral-600 hover:bg-canvas hover:text-ink'}`}><LayoutDashboard size={16} /><span className="hidden sm:inline">My budgets</span></NavLink>
          <button onClick={() => setProfileOpen(true)} className="ml-1 inline-flex items-center gap-2 rounded-full border border-line py-1 pl-1 pr-3 text-sm font-semibold hover:bg-canvas">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-gold text-xs font-extrabold text-emerald-deep">{(user?.displayName || user?.firstName || '?').slice(0, 1).toUpperCase()}</span>
            <span className="hidden max-w-[120px] truncate sm:inline">{user?.displayName || user?.firstName}</span>
          </button>
        </nav>
      </div>
      {profileOpen && user && <ProfileModal user={user} onClose={() => setProfileOpen(false)} />}
    </header>
  );
}

function ProfileModal({ user, onClose }: { user: PublicUser; onClose: () => void }) {
  const { setUser, signOut } = useAuth();
  const [form, setForm] = useState({ firstName: user.firstName, lastName: user.lastName, displayName: user.displayName, city: user.city, isBusinessOwner: user.isBusinessOwner, currentPassword: '', newPassword: '' });
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: 'firstName' | 'lastName' | 'displayName' | 'city' | 'currentPassword' | 'newPassword') => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(''); setOk('');
    try {
      const body: Record<string, string | boolean> = { firstName: form.firstName, lastName: form.lastName, displayName: form.displayName, city: form.city, isBusinessOwner: form.isBusinessOwner };
      let r: { user: PublicUser; token?: string };
      if (form.newPassword) {
        if (form.newPassword.length < 8) throw new Error('New password must be at least 8 characters.');
        r = await changePassword(form.currentPassword, form.newPassword, body);
        if (r.token) tokenStore.set(r.token); // other devices are signed out
      } else {
        r = await api<{ user: PublicUser }>('/api/auth/profile', { method: 'PUT', body });
      }
      setUser(r.user);
      setForm({ ...form, currentPassword: '', newPassword: '' });
      setOk('Profile saved. Sharp sharp!');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={<span className="inline-flex items-center gap-2"><UserCircle size={20} className="text-emerald" /> Your profile</span>}>
      <form onSubmit={save} className="space-y-4">
        <p className="text-sm text-neutral-600">{user.email}</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="First name"><input className="input" value={form.firstName} onChange={set('firstName')} /></Field>
          <Field label="Last name"><input className="input" value={form.lastName} onChange={set('lastName')} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Display name"><input className="input" value={form.displayName} onChange={set('displayName')} /></Field>
          <Field label="City"><input className="input" value={form.city} onChange={set('city')} placeholder="e.g. Durban" /></Field>
        </div>
        <label className="flex items-center gap-3 rounded-xl border border-line p-3 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-emerald" checked={form.isBusinessOwner} onChange={(e) => setForm({ ...form, isBusinessOwner: e.target.checked })} />
          <span><strong>I'm a business owner</strong> <span className="text-neutral-500">(unlocks Business and Combined budgets)</span></span>
        </label>
        <div className="rounded-xl border border-line bg-canvas/60 p-4">
          <p className="mb-3 text-sm font-bold">Change password</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Current"><input className="input" type="password" value={form.currentPassword} onChange={set('currentPassword')} autoComplete="current-password" /></Field>
            <Field label="New"><input className="input" type="password" minLength={8} value={form.newPassword} onChange={set('newPassword')} autoComplete="new-password" /></Field>
          </div>
        </div>
        <ErrorNote>{error}</ErrorNote>
        <SuccessNote>{ok}</SuccessNote>
        <DeleteAccount />
        <div className="flex items-center justify-between gap-2 pt-1">
          <button type="button" onClick={signOut} className="btn-ghost text-red-600"><LogOut size={16} /> Sign Out</button>
          <button className="btn-primary" disabled={busy}>{busy && <Spinner />} Save changes</button>
        </div>
      </form>
    </Modal>
  );
}

function DeleteAccount() {
  const { signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!open) {
    return <button type="button" onClick={() => setOpen(true)} className="text-xs font-semibold text-neutral-500 hover:text-red-600">Delete my account</button>;
  }
  return (
    <div className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-4">
      <p className="text-sm font-bold text-red-700">Delete your account and all your data?</p>
      <p className="text-sm text-red-700">Your budgets and profile are permanently deleted. This can't be undone. Export anything you want to keep first.</p>
      <Field label="Type your password to confirm"><input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></Field>
      <ErrorNote>{error}</ErrorNote>
      <div className="flex gap-2">
        <button type="button" className="btn-ghost" onClick={() => { setOpen(false); setPassword(''); setError(''); }}>Cancel</button>
        <button type="button" className="btn bg-red-600 text-white hover:bg-red-700" disabled={!password || busy}
          onClick={async () => {
            setBusy(true); setError('');
            try { await deleteAccount(password); signOut(); } catch (e) { setError((e as Error).message); setBusy(false); }
          }}>{busy && <Spinner />} Permanently delete</button>
      </div>
    </div>
  );
}
