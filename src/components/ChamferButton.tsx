import type { ButtonHTMLAttributes, ReactNode } from 'react';

type ButtonVariant = 'gold' | 'steel' | 'violet';

interface ChamferButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  active?: boolean;
  children: ReactNode;
}

export function ChamferButton({
  variant = 'steel',
  size = 'md',
  active = false,
  className = '',
  children,
  ...props
}: ChamferButtonProps) {
  const chamferClass = size === 'lg' ? 'chamfer-md' : 'chamfer-sm';
  const paddingClass =
    size === 'lg'
      ? 'px-8 py-3.5 text-base md:text-lg tracking-wider'
      : size === 'sm'
        ? 'px-3.5 py-2 text-xs tracking-wider'
        : 'px-5 py-2.5 text-sm tracking-wider';

  if (variant === 'gold') {
    return (
      <button
        type="button"
        className={`btn-hoa ${chamferClass} inline-flex items-center justify-center p-[2px] whitespace-nowrap shrink-0 bg-gradient-to-b from-[#fff2b2] via-[#f4c430] to-[#9b6b0e] shadow-[0_6px_18px_rgba(8,12,22,0.55)] disabled:opacity-45 disabled:grayscale-[0.55] disabled:pointer-events-none ${className}`}
        {...props}
      >
        <span
          className={`${chamferClass} ${paddingClass} w-full h-full inline-flex items-center justify-center gap-2 font-ui font-bold uppercase text-[#1b1507] bg-gradient-to-b from-[#ffe48a] via-[#f4c430] to-[#d99e1a] shadow-[inset_0_1px_0_rgba(255,252,230,0.8),inset_0_-2px_0_rgba(128,84,12,0.55)]`}
        >
          {children}
        </span>
      </button>
    );
  }

  if (variant === 'violet') {
    return (
      <button
        type="button"
        className={`btn-hoa ${chamferClass} inline-flex items-center justify-center p-[2px] whitespace-nowrap shrink-0 bg-gradient-to-b from-[#c4acff] via-[#6d4aa8] to-[#2b1445] shadow-[0_4px_14px_rgba(10,6,20,0.5)] ${className}`}
        {...props}
      >
        <span
          className={`${chamferClass} ${paddingClass} w-full h-full inline-flex items-center justify-center gap-2 font-ui font-semibold uppercase text-[#f6efff] ${
            active
              ? 'bg-gradient-to-b from-[#5d3da1] to-[#341c5d]'
              : 'bg-gradient-to-b from-[#3f286e] to-[#25133e]'
          } shadow-[inset_0_1px_0_rgba(220,200,255,0.28)]`}
        >
          {children}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      className={`btn-hoa ${chamferClass} inline-flex items-center justify-center p-[2px] whitespace-nowrap shrink-0 ${
        active
          ? 'bg-gradient-to-b from-[#ffe07d] via-[#f4c430] to-[#8f6410]'
          : 'bg-gradient-to-b from-[#7cb0ce] via-[#2d6f89] to-[#132238]'
      } shadow-[0_4px_12px_rgba(8,12,22,0.45)] ${className}`}
      {...props}
    >
      <span
        className={`${chamferClass} ${paddingClass} w-full h-full inline-flex items-center justify-center gap-2 font-ui font-semibold uppercase ${
          active
            ? 'text-[#fff3c2] bg-gradient-to-b from-[#2b4c7e] to-[#182e4f]'
            : 'text-[#e5eef6] bg-gradient-to-b from-[#1e4a6d] to-[#132238]'
        } shadow-[inset_0_1px_0_rgba(210,235,250,0.2)]`}
      >
        {children}
      </span>
    </button>
  );
}
