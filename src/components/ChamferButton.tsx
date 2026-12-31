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
      ? 'min-h-[48px] px-7 py-3 text-sm sm:text-base tracking-[0.12em]'
      : size === 'sm'
        ? 'min-h-[44px] px-3.5 py-2 text-xs tracking-[0.1em]'
        : 'min-h-[44px] px-5 py-2.5 text-xs sm:text-sm tracking-[0.1em]';

  if (variant === 'gold') {
    return (
      <button
        type="button"
        className={`btn-hoa ${chamferClass} inline-flex items-center justify-center p-[2px] whitespace-nowrap shrink-0 bg-gradient-to-b from-[#fff0b8] via-[#d6a336] to-[#8c5a14] shadow-[0_6px_18px_rgba(8,12,22,0.58)] disabled:opacity-45 disabled:grayscale-[0.55] disabled:pointer-events-none ${className}`}
        {...props}
      >
        <span
          className={`${chamferClass} ${paddingClass} w-full h-full inline-flex items-center justify-center gap-2 font-ui font-bold uppercase text-[#1c140a] bg-gradient-to-b from-[#f7c948] to-[#d4941a] shadow-[inset_0_1px_0_rgba(255,248,214,0.82),inset_0_-2px_0_rgba(110,70,12,0.55)]`}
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
        className={`btn-hoa ${chamferClass} inline-flex items-center justify-center p-[2px] whitespace-nowrap shrink-0 bg-gradient-to-b from-[#c4acff] via-[#6d4aa8] to-[#2a3441] shadow-[0_4px_14px_rgba(10,6,20,0.5)] ${className}`}
        {...props}
      >
        <span
          className={`${chamferClass} ${paddingClass} w-full h-full inline-flex items-center justify-center gap-2 font-ui font-bold uppercase text-[#f6efff] ${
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
          ? 'bg-gradient-to-b from-[#fff0b8] via-[#d6a336] to-[#8c5a14]'
          : 'bg-gradient-to-b from-[#4a5568] to-[#2a3441]'
      } shadow-[0_4px_12px_rgba(8,12,22,0.5)] ${className}`}
      {...props}
    >
      <span
        className={`${chamferClass} ${paddingClass} w-full h-full inline-flex items-center justify-center gap-2 font-ui font-bold uppercase ${
          active
            ? 'text-[#fff0b8] bg-gradient-to-b from-[#1e324d] to-[#132238]'
            : 'text-[#e5eef6] bg-[#1b2d45]'
        } shadow-[inset_0_1px_0_rgba(220,235,250,0.14)]`}
      >
        {children}
      </span>
    </button>
  );
}
