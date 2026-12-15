'use client';

import React, { useState, useRef, useEffect, useCallback, useId } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { cn } from '@/utils/cn';

export interface SearchableSelectOption {
  value: string;
  label: string;
  /** Optional smaller secondary text shown below the label (e.g. code) */
  meta?: string;
}

interface SearchableSelectProps {
  options: SearchableSelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
  className?: string;
  /** Allow clearing the selection (shows an ✕ button) */
  clearable?: boolean;
}

export function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = 'Select…',
  searchPlaceholder = 'Search…',
  emptyMessage = 'No results found',
  disabled = false,
  className,
  clearable = false,
}: SearchableSelectProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlighted, setHighlighted] = useState(0);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = options.find(o => o.value === value);

  const filtered = query.trim()
    ? options.filter(o =>
        o.label.toLowerCase().includes(query.toLowerCase()) ||
        o.meta?.toLowerCase().includes(query.toLowerCase()),
      )
    : options;

  // ── Open / close ────────────────────────────────────────────────────────────
  const openDropdown = () => {
    if (disabled) return;
    setQuery('');
    setHighlighted(filtered.findIndex(o => o.value === value) || 0);
    setOpen(true);
  };

  const closeDropdown = useCallback(() => {
    setOpen(false);
    setQuery('');
  }, []);

  // Focus search input when dropdown opens
  useEffect(() => {
    if (open) {
      setTimeout(() => searchRef.current?.focus(), 10);
    }
  }, [open]);

  // Scroll highlighted item into view
  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.children[highlighted] as HTMLElement | undefined;
    el?.scrollIntoView({ block: 'nearest' });
  }, [highlighted, open]);

  // Reset highlighted when filtered list changes
  useEffect(() => {
    setHighlighted(0);
  }, [query]);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) closeDropdown();
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open, closeDropdown]);

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        openDropdown();
      }
      return;
    }
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setHighlighted(h => Math.min(h + 1, filtered.length - 1));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setHighlighted(h => Math.max(h - 1, 0));
        break;
      case 'Enter':
        e.preventDefault();
        if (filtered[highlighted]) {
          onChange(filtered[highlighted].value);
          closeDropdown();
          triggerRef.current?.focus();
        }
        break;
      case 'Escape':
        e.preventDefault();
        closeDropdown();
        triggerRef.current?.focus();
        break;
      case 'Tab':
        closeDropdown();
        break;
    }
  };

  const select = (option: SearchableSelectOption) => {
    onChange(option.value);
    closeDropdown();
    triggerRef.current?.focus();
  };

  const clear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange('');
  };

  return (
    <div ref={containerRef} className={cn('relative', className)} onKeyDown={handleKeyDown}>
      {/* ── Trigger ── */}
      <button
        ref={triggerRef}
        type="button"
        id={id}
        disabled={disabled}
        onClick={() => (open ? closeDropdown() : openDropdown())}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={cn(
          'w-full h-9 px-3 flex items-center justify-between gap-2 rounded-lg border border-border bg-background text-sm transition-all',
          'focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary',
          open && 'ring-2 ring-primary/30 border-primary',
          disabled && 'opacity-50 cursor-not-allowed bg-muted/40',
        )}
      >
        <span className={cn('truncate text-left', !selected && 'text-muted-foreground/50')}>
          {selected ? selected.label : placeholder}
        </span>
        <span className="flex items-center gap-1 shrink-0">
          {clearable && selected && (
            <span
              role="button"
              tabIndex={-1}
              onClick={clear}
              className="p-0.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
            >
              <X className="w-3 h-3" />
            </span>
          )}
          <ChevronDown className={cn('w-3.5 h-3.5 text-muted-foreground transition-transform', open && 'rotate-180')} />
        </span>
      </button>

      {/* ── Dropdown ── */}
      {open && (
        <div
          className={cn(
            'absolute z-50 mt-1 w-full min-w-[220px] rounded-xl border border-border bg-popover shadow-xl shadow-black/10',
            'animate-in fade-in-0 zoom-in-95 duration-100',
          )}
          style={{ maxHeight: 320 }}
        >
          {/* Search input */}
          <div className="flex items-center gap-2 px-3 py-2 border-b border-border/60">
            <Search className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/50"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Options list */}
          <ul
            ref={listRef}
            role="listbox"
            className="overflow-y-auto py-1"
            style={{ maxHeight: 260 }}
          >
            {filtered.length === 0 ? (
              <li className="px-3 py-6 text-center text-sm text-muted-foreground">{emptyMessage}</li>
            ) : (
              filtered.map((option, i) => {
                const isSelected = option.value === value;
                const isHighlighted = i === highlighted;
                return (
                  <li
                    key={option.value}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlighted(i)}
                    onClick={() => select(option)}
                    className={cn(
                      'flex items-center justify-between gap-3 px-3 py-2 cursor-pointer transition-colors',
                      isHighlighted && 'bg-muted/60',
                      isSelected && 'bg-primary/8',
                    )}
                  >
                    <div className="min-w-0">
                      <p className={cn('text-sm truncate', isSelected && 'font-semibold text-primary')}>
                        {option.label}
                      </p>
                      {option.meta && (
                        <p className="text-[10px] font-mono text-muted-foreground">{option.meta}</p>
                      )}
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-primary shrink-0" />}
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
