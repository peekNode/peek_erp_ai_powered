'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { aiService } from '@/services/ai.service';
import type { ActionType, AiLanguage, AiStyle, Insight } from '@/types/ai.types';

const failed = (text: string) => () => toast.error(text);

export const useAiStatus = (enabled = true) =>
  useQuery({ queryKey: ['ai', 'status'], queryFn: aiService.getStatus, enabled, staleTime: 5 * 60_000 });

export const useAiConversations = () =>
  useQuery({ queryKey: ['ai', 'conversations'], queryFn: aiService.getConversations });

export const useAiInsights = (branchId: string | null) =>
  useQuery({
    queryKey: ['ai', 'insights', branchId],
    queryFn: () => aiService.getInsights(branchId ?? undefined),
    staleTime: 5 * 60_000,
  });

/** What each chart shows, in the user's language. */
export const useAiGuide = () => useQuery({ queryKey: ['ai', 'guide'], queryFn: aiService.getGuide, staleTime: Infinity });

export const useStockPlan = (branchId: string | null, enabled: boolean) =>
  useQuery({ queryKey: ['ai', 'stock-plan', branchId], queryFn: () => aiService.getStockPlan(branchId), enabled, staleTime: 5 * 60_000 });

export const useAiUsage = (days: number) =>
  useQuery({ queryKey: ['ai', 'usage', days], queryFn: () => aiService.getUsage(days) });

/** Other people decide too, so open drafts are looked up again every minute. */
export const useAiActions = (filter: { ids?: string[]; open?: boolean }, enabled = true) =>
  useQuery({
    queryKey: ['ai', 'actions', filter],
    queryFn: () => aiService.getActions(filter),
    enabled,
    refetchInterval: filter.open ? 60_000 : false,
  });

const serverMessage = (e: unknown, fallback: string) =>
  (e as { response?: { data?: { message?: string } } }).response?.data?.message ?? fallback;

export function useActionDecision() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, decision, lines = [] }: { id: string; decision: 'approve' | 'reject'; lines?: { index: number; quantity: number }[] }) =>
      decision === 'approve' ? (await aiService.approveAction(id, lines)).reference : void (await aiService.rejectAction(id)),
    onSuccess: (reference) => {
      toast.success(reference ? `Approved: ${reference}` : 'The draft was closed');
      if (reference) for (const key of ['purchases', 'inventory']) client.invalidateQueries({ queryKey: [key] });
    },
    onError: (e) => toast.error(serverMessage(e, 'This could not be saved. Reload the page to see the present state.')),
    onSettled: () => client.invalidateQueries({ queryKey: ['ai', 'actions'] }),
  });
}

export function usePrepareAction(onReady: (ids: string[]) => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ type, branchId }: { type: ActionType; branchId: string | null }) => aiService.prepareAction(type, branchId),
    onSuccess: ({ ids, notes }) => {
      client.invalidateQueries({ queryKey: ['ai', 'actions'] });
      if (ids.length) onReady(ids);
      else toast.info(notes[0] ?? 'There is nothing to prepare right now');
    },
    onError: (e) => toast.error(serverMessage(e, 'The draft could not be prepared')),
  });
}

/** Saves and reloads: suggested questions and insights come back in the new language. */
export function useAiPreferences() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (values: { language?: AiLanguage; style?: AiStyle }) => aiService.savePreferences(values),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['ai'] });
      client.invalidateQueries({ queryKey: ['settings-bundle'] });
    },
    onError: failed('Could not save your preference'),
  });
}

export const useAiProvider = () => useQuery({ queryKey: ['ai', 'provider'], queryFn: aiService.getProvider });

export function useSaveAiProvider(onSaved: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: aiService.saveProvider,
    gcTime: 0, // the key must not stay in memory
    onSuccess: ({ warning }) => {
      if (warning) toast.warning(warning);
      else toast.success('AI service saved');
      client.invalidateQueries({ queryKey: ['ai'] });
      onSaved();
    },
    onError: (e) => toast.error(serverMessage(e, 'The AI service could not be saved')),
  });
}

export function useDeleteConversation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: aiService.deleteConversation,
    onSuccess: () => client.invalidateQueries({ queryKey: ['ai', 'conversations'] }),
    onError: failed('Could not delete the conversation'),
  });
}

export function useInsightStatus() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: Insight['status'] }) => aiService.setInsightStatus(id, status),
    onSuccess: () => client.invalidateQueries({ queryKey: ['ai', 'insights'] }),
    onError: failed('Could not save'),
  });
}
