import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, CornerDownLeft } from 'lucide-react';
import type { Language } from '../../../shared/types.js';
import { getText } from '../lib/i18n.js';

export interface PaletteCommand {
  id: string;
  label: string;
  group: string;
  shortcut?: string;
  hint?: string;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  lang: Language;
  commands: PaletteCommand[];
  onClose: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  lang,
  commands,
  onClose,
}) => {
  const t = getText(lang);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (cmd) =>
        cmd.label.toLowerCase().includes(q) ||
        cmd.group.toLowerCase().includes(q) ||
        (cmd.hint && cmd.hint.toLowerCase().includes(q))
    );
  }, [commands, query]);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    setQuery('');
    setActiveIndex(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => {
      window.clearTimeout(timer);
      previousFocusRef.current?.focus?.();
    };
  }, [open]);

  useEffect(() => {
    if (activeIndex >= filtered.length) {
      setActiveIndex(0);
    }
  }, [filtered.length, activeIndex]);

  useEffect(() => {
    if (!open) return;
    const el = optionRefs.current[activeIndex];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, open]);

  if (!open) return null;

  const activeCmd = filtered[activeIndex];
  const listboxId = 'cud-palette-listbox';

  const execute = (cmd: PaletteCommand) => {
    cmd.run();
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    } else if (e.key === 'Tab') {
      // Keep Tab focus trapped inside the Command Palette dialog
      const container = dialogRef.current;
      if (!container) return;
      const focusables = Array.from(
        container.querySelectorAll<HTMLElement>(
          'input, button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filtered.length > 0) setActiveIndex((i) => (i + 1) % filtered.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filtered.length > 0) setActiveIndex((i) => (i - 1 + filtered.length) % filtered.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeCmd) execute(activeCmd);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.commandPaletteAria}
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4 bg-black/60 backdrop-blur-xs"
      onClick={onClose}
      onKeyDown={handleKeyDown}
    >
      <div
        ref={dialogRef}
        className="w-full max-w-lg rounded-2xl overflow-hidden cud-animate-in"
        style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
          boxShadow: 'var(--shadow-modal)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b focus-within:border-[var(--series-ram)]">
          <Search className="w-4 h-4 text-[var(--ink-muted)] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={listboxId}
            aria-autocomplete="list"
            aria-activedescendant={activeCmd ? `cud-cmd-${activeCmd.id}` : undefined}
            aria-label={t.commandSearchPlaceholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.commandSearchPlaceholder}
            className="w-full bg-transparent text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
          />
          <span className="cud-kbd">ESC</span>
        </div>

        <div id={listboxId} role="listbox" className="max-h-72 overflow-y-auto p-1.5">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-[var(--ink-muted)]">
              {t.commandEmpty}
            </div>
          ) : (
            filtered.map((cmd, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={cmd.id}
                  id={`cud-cmd-${cmd.id}`}
                  ref={(el) => {
                    optionRefs.current[idx] = el;
                  }}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => execute(cmd)}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-left text-sm transition-colors cursor-pointer"
                  style={{
                    background: active ? 'var(--bg-elevated)' : 'transparent',
                    color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                  }}
                >
                  <div className="min-w-0 flex items-center gap-2.5">
                    <span className="text-[10.5px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-[var(--bg-inset)] text-[var(--ink-muted)]">
                      {cmd.group}
                    </span>
                    <span className="truncate font-medium">{cmd.label}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {cmd.hint && (
                      <span className="text-[11px] font-mono text-[var(--ink-muted)]">
                        {cmd.hint}
                      </span>
                    )}
                    {cmd.shortcut ? (
                      <span className="cud-kbd">{cmd.shortcut}</span>
                    ) : active ? (
                      <CornerDownLeft className="w-3.5 h-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
                    ) : null}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
