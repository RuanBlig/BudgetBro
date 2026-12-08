import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, X, AlertCircle, CheckCircle2 } from 'lucide-react';

export function Logo({ light = false, size = 'md' }: { light?: boolean; size?: 'md' | 'lg' }) {
  return (
    <span className={`inline-flex items-center gap-2 font-extrabold tracking-tight ${size === 'lg' ? 'text-3xl' : 'text-xl'}`}>
      <img src="/logo.png" alt="" className={`object-contain ${size === 'lg' ? 'h-12 w-12' : 'h-9 w-9'}`} />
      <span className={light ? 'text-white' : 'text-ink'}>
        Budget<span className="text-gold">Bro</span>
      </span>
    </span>
  );
}

export function Modal({ open, onClose, title, children, wide = false, footer }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; wide?: boolean; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open, onClose]);
  if (!open) return null;
  // Render on <body> so a parent card's blur or overflow can't trap the pop-up inside it.
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-[#1e2240]/35 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" className={`card !bg-white flex max-h-[92vh] w-full flex-col rounded-b-none shadow-2xl sm:rounded-2xl ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`} onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-neutral-500 hover:bg-canvas" aria-label="Close"><X size={18} /></button>
        </div>
        <div className="overflow-y-auto px-5 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Spinner({ size = 16 }: { size?: number }) {
  return <Loader2 size={size} className="animate-spin" />;
}

export function ErrorNote({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
      <AlertCircle size={16} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </div>
  );
}

export function SuccessNote({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <div className="flex items-start gap-2 rounded-xl border border-emerald/30 bg-emerald/5 px-3 py-2.5 text-sm text-emerald-deep">
      <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald" />
      <span>{children}</span>
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-neutral-500">{hint}</span>}
    </label>
  );
}

export function PageLoader() {
  return (
    <div className="grid min-h-[50vh] place-items-center text-emerald"><Spinner size={28} /></div>
  );
}

/** Small version label for the bottom of every page. */
export function AppVersion({ className = '' }: { className?: string }) {
  return <p className={`text-center text-xs text-neutral-400 ${className}`}>BudgetBro v{__APP_VERSION__}</p>;
}
