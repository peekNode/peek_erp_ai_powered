'use client';

import { Languages, Text } from 'lucide-react';
import { useAiPreferences } from '@/hooks/useAi';
import type { AiLanguage, AiStatus, AiStyle } from '@/types/ai.types';

const LANGUAGES: [AiLanguage, string][] = [
  ['Auto', 'Same as my question'],
  ['English', 'English'],
  ['Tamil', 'தமிழ்'],
  ['Sinhala', 'සිංහල'],
];

const selectClass =
  'h-8 max-w-40 rounded-lg border border-input bg-card px-2 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';

/** The user's own answer language and length (also on the Settings page, under AI Assistant). */
export function Preferences({ status, languageOnly = false }: { status: AiStatus; languageOnly?: boolean }) {
  const save = useAiPreferences();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-1.5 text-muted-foreground" title="Answer language">
        <Languages className="h-4 w-4" aria-hidden />
        <span className="sr-only">Answer language</span>
        <select
          className={selectClass}
          disabled={save.isPending}
          value={save.isPending ? (save.variables.language ?? status.language) : status.language}
          onChange={(e) => save.mutate({ language: e.target.value as AiLanguage })}
        >
          {LANGUAGES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {!languageOnly && <label className="flex items-center gap-1.5 text-muted-foreground" title="Answer length">
        <Text className="h-4 w-4" aria-hidden />
        <span className="sr-only">Answer length</span>
        <select
          className={selectClass}
          disabled={save.isPending}
          value={save.isPending ? (save.variables.style ?? status.style) : status.style}
          onChange={(e) => save.mutate({ style: e.target.value as AiStyle })}
        >
          <option value="Short">Short answers</option>
          <option value="Detailed">Detailed answers</option>
        </select>
      </label>}
    </div>
  );
}
