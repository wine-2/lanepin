import { useEffect, useMemo, useRef, useState } from 'react';
import { Command } from 'cmdk';
import { formatChampionName, searchChampions } from '../lib/champions';
import { getMessages } from '../lib/i18n';
import { getChampionMonogram } from '../lib/uiLogic';
import type { Language } from '../types';

interface ChampionPickerProps {
  value: string;
  onChange: (canonicalId: string) => void;
  lang: Language;
  placeholder?: string;
  allowEmpty?: boolean;
  ariaLabel?: string;
  accent?: 'self' | 'enemy' | 'neutral';
  openSignal?: number;
}

export function ChampionPicker({
  value,
  onChange,
  lang,
  placeholder,
  allowEmpty = false,
  ariaLabel,
  accent = 'neutral',
  openSignal = 0,
}: ChampionPickerProps) {
  const m = getMessages(lang);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastSignalRef = useRef(openSignal);

  const results = useMemo(() => searchChampions(query), [query]);

  useEffect(() => {
    if (openSignal > 0 && openSignal !== lastSignalRef.current) {
      lastSignalRef.current = openSignal;
      setOpen(true);
    }
  }, [openSignal]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 10);

    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const displayLabel = value
    ? formatChampionName(value, lang, 'full')
    : (placeholder ?? m.pickerPlaceholder);

  const monogram = value ? getChampionMonogram(value) : '';

  return (
    <div className="champ-picker" ref={containerRef}>
      <button
        type="button"
        className={`champ-picker-trigger champ-picker-${accent} ${open ? 'open' : ''} ${!value ? 'is-empty' : ''}`}
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
      >
        <span className="champ-picker-main">
          {accent !== 'neutral' && (
            <span
              className={`champ-monogram champ-monogram-${accent} ${!value ? 'empty' : ''}`}
              aria-hidden="true"
            >
              {monogram || '?'}
            </span>
          )}
          <span className="champ-picker-value">{displayLabel}</span>
        </span>
        <span className="champ-picker-chevron" aria-hidden="true">
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
            <path
              d="M4 6L8 10L12 6"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </button>

      {open && (
        <div className="champ-picker-popover">
          <Command shouldFilter={false} loop className="champ-cmdk">
            <div className="champ-cmdk-input-wrap">
              <svg
                className="champ-cmdk-search-icon"
                width="14"
                height="14"
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
              >
                <circle cx="7" cy="7" r="4.8" stroke="currentColor" strokeWidth="1.5" />
                <path
                  d="M10.8 10.8L14 14"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
              <Command.Input
                ref={inputRef}
                value={query}
                onValueChange={setQuery}
                placeholder={m.pickerSearchPlaceholder}
                className="champ-cmdk-input"
              />
              {query && (
                <button
                  type="button"
                  className="champ-cmdk-clear-query"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                >
                  ×
                </button>
              )}
            </div>

            <Command.List className="champ-cmdk-list">
              {allowEmpty && value && !query && (
                <Command.Item
                  value="__clear__"
                  onSelect={() => {
                    onChange('');
                    setOpen(false);
                  }}
                  className="champ-cmdk-item champ-cmdk-item-clear"
                >
                  <span>{m.pickerClear}</span>
                </Command.Item>
              )}

              {results.length === 0 ? (
                <div className="champ-cmdk-empty">{m.pickerEmpty}</div>
              ) : (
                results.map((champ) => {
                  const isSelected = value.toLowerCase() === champ.id.toLowerCase();
                  return (
                    <Command.Item
                      key={champ.id}
                      value={champ.id}
                      onSelect={() => {
                        onChange(champ.id);
                        setOpen(false);
                      }}
                      className={`champ-cmdk-item ${isSelected ? 'selected' : ''}`}
                    >
                      <span className="champ-cmdk-primary">
                        {lang === 'ja' ? champ.ja : champ.id}
                      </span>
                      <span className="champ-cmdk-secondary">
                        {lang === 'ja' ? champ.id : ''}
                      </span>
                    </Command.Item>
                  );
                })
              )}
            </Command.List>
          </Command>
        </div>
      )}
    </div>
  );
}
