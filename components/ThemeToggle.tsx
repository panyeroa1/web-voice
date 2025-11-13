import React from 'react';
import { useTheme } from '../contexts/ThemeContext';
import { MoonIcon, SunIcon } from './icons';

interface ThemeToggleProps {
  className?: string;
  showLabel?: boolean;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ className = '', showLabel = true }) => {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';
  const label = `Switch to ${isDark ? 'light' : 'dark'} mode`;

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      aria-pressed={isDark}
      className={`inline-flex items-center gap-2 rounded-xl border border-eburon-border bg-eburon-panel/70 px-3 py-2 text-sm font-semibold text-eburon-fg transition-colors hover:border-eburon-accent hover:text-eburon-accent focus:outline-none focus:ring-2 focus:ring-eburon-accent/60 ${className}`}
    >
      <span className="relative flex h-6 w-10 items-center justify-between rounded-full bg-eburon-bg/80 px-1">
        <SunIcon className={`h-4 w-4 transition-opacity ${isDark ? 'opacity-40' : 'opacity-100 text-eburon-accent'} relative z-10`} />
        <MoonIcon className={`h-4 w-4 transition-opacity ${isDark ? 'opacity-100 text-eburon-accent' : 'opacity-40'} relative z-10`} />
        <span
          className={`absolute inset-y-0 h-5 w-5 rounded-full bg-eburon-accent transition-transform duration-300 ${isDark ? 'translate-x-[12px]' : 'translate-x-0'}`}
        ></span>
      </span>
      {showLabel && <span>{isDark ? 'Dark' : 'Light'} mode</span>}
    </button>
  );
};
