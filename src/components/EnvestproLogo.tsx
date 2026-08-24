import React from 'react';

interface EnvestproLogoProps {
  className?: string;
  variant?: 'colored' | 'white';
}

export function EnvestproLogo({ className = 'h-8', variant = 'colored' }: EnvestproLogoProps) {
  const brandBlue = variant === 'white' ? '#FFFFFF' : '#0B2545';
  const accentTeal = '#00C389';
  const goldAccent = '#F4C430';

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      {/* Icon Mark: Stylized E & Shield/Growth Bars */}
      <svg viewBox="0 0 100 100" className="h-full w-auto shrink-0" fill="none">
        {/* Outer Shield Arch */}
        <path
          d="M 20 25 C 20 25 50 15 50 15 C 50 15 80 25 80 25 C 80 55 70 80 50 90 C 30 80 20 55 20 25 Z"
          fill={variant === 'white' ? 'rgba(255,255,255,0.12)' : 'rgba(11,37,69,0.06)'}
          stroke={accentTeal}
          strokeWidth="4"
        />
        {/* Ascending Wealth Growth Pillars */}
        <rect x="35" y="52" width="7" height="20" rx="3.5" fill={brandBlue} />
        <rect x="46.5" y="42" width="7" height="30" rx="3.5" fill={accentTeal} />
        <rect x="58" y="32" width="7" height="40" rx="3.5" fill={goldAccent} />
        {/* Top Connecting Arch */}
        <path d="M 32 30 Q 50 20 68 30" stroke={accentTeal} strokeWidth="3" strokeLinecap="round" />
      </svg>

      {/* Wordmark */}
      <div className="flex flex-col justify-center leading-none">
        <span
          className="font-black text-lg sm:text-xl tracking-tight"
          style={{ color: brandBlue, fontFamily: 'system-ui, -apple-system, sans-serif' }}
        >
          ENVESTPRO
        </span>
        <div className="w-full h-[1.5px] my-0.5 opacity-40" style={{ backgroundColor: accentTeal }} />
        <span
          className="text-[7px] sm:text-[7.5px] font-black uppercase tracking-[0.25em] pl-0.5"
          style={{ color: variant === 'white' ? '#E2E8F0' : '#475569' }}
        >
          FINANCIAL SERVICES
        </span>
      </div>
    </div>
  );
}
