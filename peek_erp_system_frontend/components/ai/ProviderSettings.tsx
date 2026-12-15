'use client';

import { useState } from 'react';
import { ExternalLink, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input, Label } from '@/components/ui/Input';
import { useAiProvider, useSaveAiProvider } from '@/hooks/useAi';
import type { AiProviderSettings } from '@/types/ai.types';
import { cn } from '@/utils/cn';

/** Which AI service writes the explanations. Shown in Settings, AI Assistant. */
export function ProviderSettings({ canEdit }: { canEdit: boolean }) {
  const { data, isLoading, isError } = useAiProvider();
  if (isLoading) return <div className="flex justify-center p-6"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;
  if (isError || !data) return <p className="px-6 py-4 text-sm text-destructive">The AI service could not be loaded.</p>;
  // A saved change starts the form again with the new values
  return <Form key={`${data.selected}|${data.model}|${data.key_hint}`} data={data} canEdit={canEdit} />;
}

function Form({ data, canEdit }: { data: AiProviderSettings; canEdit: boolean }) {
  const [selected, setSelected] = useState(data.selected);
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState(data.model ?? '');
  const save = useSaveAiProvider(() => setApiKey(''));

  const provider = data.providers.find((p) => p.id === selected);
  const savedKey = selected === data.selected ? data.key_hint : null;
  const ownKey = Boolean(apiKey.trim() || savedKey);
  const ready = !provider || ownKey || provider.on_server;
  const changed = selected !== data.selected || Boolean(apiKey.trim()) || model.trim() !== (data.model ?? '');

  const choices = [
    { id: 'auto', label: 'Automatic', hint: data.default_label ? `Uses ${data.default_label}` : 'Not set up on the server' },
    ...data.providers.map((p) => ({ id: p.id, label: p.label, hint: p.cost === 'paid' ? 'Paid' : p.needs_key ? 'Free plan' : 'Free, on your own server' })),
    { id: 'none', label: 'No AI service', hint: 'Figures only' },
  ];

  return (
    <form
      className="px-6 py-5"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({ provider: selected, api_key: apiKey.trim() || undefined, model: model.trim() || undefined });
      }}
    >
      <fieldset disabled={!canEdit || save.isPending}>
        <legend className="text-sm font-medium">AI service</legend>
        <p className="mt-1 text-sm text-muted-foreground">
          Writes the explanations for the whole business. Figures, tables and insights work without one.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
          {choices.map((c) => (
            <label
              key={c.id}
              className={cn(
                'cursor-pointer rounded-lg border px-3 py-2 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                selected === c.id ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50',
              )}
            >
              <input
                type="radio"
                name="ai-provider"
                className="sr-only"
                checked={selected === c.id}
                onChange={() => {
                  setSelected(c.id);
                  setApiKey('');
                  setModel(c.id === data.selected ? (data.model ?? '') : '');
                }}
              />
              <span className="block text-sm font-medium">{c.label}</span>
              <span className="block text-xs text-muted-foreground">{c.hint}</span>
            </label>
          ))}
        </div>

        {provider && (
          <div className="mt-4 space-y-4">
            <div className="text-sm">
              <p>{provider.about}</p>
              <p className="mt-1 text-muted-foreground">{provider.privacy}</p>
            </div>
            {provider.needs_key ? (
              <div className="max-w-md">
                <div className="mb-1.5 flex items-center justify-between gap-3">
                  <Label htmlFor="ai-key">Key</Label>
                  <a href={provider.key_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
                    Get a key <ExternalLink className="h-3 w-3" aria-hidden />
                  </a>
                </div>
                <Input
                  id="ai-key"
                  type="password"
                  autoComplete="new-password"
                  value={apiKey}
                  disabled={!data.can_store_keys}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={savedKey ? `Saved, ends in ${savedKey}` : provider.on_server ? 'The key of this server is used' : 'Paste your key'}
                />
                {!data.can_store_keys && <p className="mt-1.5 text-xs text-muted-foreground">Keys cannot be saved here because ENCRYPTION_KEY is not set on the server.</p>}
              </div>
            ) : (
              !provider.on_server && (
                <p className="text-sm">
                  Not set up yet. Whoever runs the server installs{' '}
                  <a href={provider.key_url} target="_blank" rel="noreferrer" className="text-primary hover:underline">Ollama</a> and sets OLLAMA_BASE_URL.
                </p>
              )
            )}
            {(ownKey || (!provider.needs_key && provider.on_server)) && (
              <div className="max-w-md">
                <Label htmlFor="ai-model" className="mb-1.5 block">Model (optional)</Label>
                <Input id="ai-model" value={model} maxLength={100} onChange={(e) => setModel(e.target.value)} placeholder={provider.model} />
              </div>
            )}
          </div>
        )}

        {canEdit && (
          <Button type="submit" size="sm" className="mt-4" disabled={!changed || !ready || save.isPending}>
            {save.isPending && <Loader2 className="animate-spin" />}
            {save.isPending ? 'Testing' : provider ? 'Test and save' : 'Save'}
          </Button>
        )}
      </fieldset>
    </form>
  );
}
