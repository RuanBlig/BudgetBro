import React from 'react';

interface FinFixLogoProps {
  className?: string;
  variant?: 'colored' | 'white';
}

export function FinFixLogo({ className = 'h-8', variant = 'colored' }: FinFixLogoProps) {
  const tealColor = variant === 'white' ? '#FFFFFF' : '#159B96';
  const yellowColor = '#F7C600';
  const textColor = variant === 'white' ? '#FFFFFF' : '#159B96';

  return (
    <div className={`inline-flex items-center gap-2 select-none ${className}`}>
      {/* Icon Mark */}
      <svg viewBox="0 0 100 90" className="h-full w-auto shrink-0" fill="none">
        {/* Top bar */}
        <rect x="22" y="12" width="62" height="13" rx="6.5" transform="rotate(-22 22 12)" fill={tealColor} />
        {/* Middle bar */}
        <rect x="22" y="36" width="48" height="13" rx="6.5" transform="rotate(-22 22 36)" fill={tealColor} />
        {/* Bottom bar */}
        <rect x="22" y="60" width="32" height="13" rx="6.5" transform="rotate(-22 22 60)" fill={tealColor} />
        {/* Yellow dot */}
        <circle cx="20" cy="80" r="6.5" fill={yellowColor} />
      </svg>

      {/* Wordmark */}
      <div className="flex flex-col justify-center leading-none">
        <span className="font-black text-lg sm:text-xl tracking-tight" style={{ color: textColor, fontFamily: 'system-ui, sans-serif' }}>
          FinFix
        </span>
        <div className="w-full h-[1.5px] my-0.5 opacity-50" style={{ backgroundColor: textColor }} />
        <span className="text-[7.5px] sm:text-[8px] font-black uppercase tracking-[0.28em] pl-0.5" style={{ color: textColor }}>
          GROUP
        </span>
      </div>
    </div>
  );
}
