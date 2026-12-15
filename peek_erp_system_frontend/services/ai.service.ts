import apiClient from './apiClient';
import { API_ROUTES } from '@/constants/routes';
import { useAuthStore } from '@/store/authStore';
import type { ActionType, AiAction, Explanation, ExplainRequest, StockPlan, AiLanguage, AiProviderSettings, AiStatus, AiStyle, AiUsage, ChatMessage, Conversation, Insight } from '@/types/ai.types';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '/api/v1';

export type StreamEvent = { event: string; data: Record<string, unknown> };

export const aiService = {
  async getStatus(): Promise<AiStatus> {
    return (await apiClient.get(API_ROUTES.AI.STATUS)).data.data;
  },
  async savePreferences(values: { language?: AiLanguage; style?: AiStyle }): Promise<void> {
    await apiClient.patch(API_ROUTES.AI.PREFERENCES, values);
  },
  async getConversations(): Promise<Conversation[]> {
    return (await apiClient.get(API_ROUTES.AI.CONVERSATIONS)).data.data;
  },
  async getConversation(id: string): Promise<Conversation & { messages: ChatMessage[] }> {
    return (await apiClient.get(API_ROUTES.AI.CONVERSATION(id))).data.data;
  },
  async deleteConversation(id: string): Promise<void> {
    await apiClient.delete(API_ROUTES.AI.CONVERSATION(id));
  },
  async rateMessage(id: string, rating: 'up' | 'down'): Promise<void> {
    await apiClient.post(API_ROUTES.AI.MESSAGE_FEEDBACK(id), { rating });
  },
  async getInsights(branchId?: string): Promise<{ as_of: string; items: Insight[] }> {
    return (await apiClient.get(API_ROUTES.AI.INSIGHTS, { params: { branch_id: branchId || undefined } })).data.data;
  },
  async setInsightStatus(id: string, status: Insight['status']): Promise<void> {
    await apiClient.post(API_ROUTES.AI.RECOMMENDATION_FEEDBACK(id), { status });
  },
  async getActions(filter: { ids?: string[]; open?: boolean }): Promise<AiAction[]> {
    return (await apiClient.get(API_ROUTES.AI.ACTIONS, { params: { ids: filter.ids?.join(','), open: filter.open } })).data.data;
  },
  async prepareAction(type: ActionType, branchId: string | null): Promise<{ ids: string[]; notes: string[] }> {
    return (await apiClient.post(API_ROUTES.AI.ACTIONS, { type, branch_id: branchId })).data.data;
  },
  async approveAction(id: string, lines: { index: number; quantity: number }[]): Promise<{ reference: string }> {
    return (await apiClient.post(API_ROUTES.AI.ACTION(id, 'approve'), { lines })).data.data;
  },
  async rejectAction(id: string): Promise<void> {
    await apiClient.post(API_ROUTES.AI.ACTION(id, 'reject'), {});
  },
  async getProvider(): Promise<AiProviderSettings> {
    return (await apiClient.get(API_ROUTES.AI.PROVIDER)).data.data;
  },
  async saveProvider(values: { provider: string; api_key?: string; model?: string }): Promise<{ warning: string | null }> {
    return (await apiClient.put(API_ROUTES.AI.PROVIDER, values)).data.data;
  },
  async getUsage(days: number): Promise<AiUsage> {
    return (await apiClient.get(API_ROUTES.AI.USAGE, { params: { days } })).data.data;
  },

  async getGuide(): Promise<Record<string, string>> {
    return (await apiClient.get(API_ROUTES.AI.GUIDE)).data.data;
  },
  async getStockPlan(branchId: string | null): Promise<StockPlan> {
    return (await apiClient.get(API_ROUTES.AI.INVENTORY_PLAN, { params: { branch_id: branchId || undefined } })).data.data;
  },

  /** Explain a screen or one chart on it. `onText` gets the text so far while it is being written. */
  async explain(body: ExplainRequest, signal?: AbortSignal, onText?: (text: string) => void): Promise<Explanation> {
    let text = '';
    for await (const { event, data } of aiService.stream(API_ROUTES.AI.EXPLAIN, body, signal)) {
      if (event === 'delta') onText?.((text += data.text as string));
      else if (event === 'error') throw new Error(data.message as string);
      else if (event === 'done') return data as unknown as Explanation;
    }
    throw new Error('The connection was interrupted. Please try again.');
  },

  /** Ask a question. */
  chat: (
    body: { message: string; conversation_id: string | null; context: { branch_id: string | null } },
    signal: AbortSignal,
  ) => aiService.stream(API_ROUTES.AI.CHAT, body, signal),

  /** Answers arrive as server-sent events, which axios cannot stream. */
  async *stream(path: string, body: object, signal?: AbortSignal): AsyncGenerator<StreamEvent> {
    const send = () => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${useAuthStore.getState().accessToken}`,
      };
      const business = localStorage.getItem('active_business_id');
      const branch = localStorage.getItem('active_branch_id');
      if (business) headers['x-business-id'] = business;
      if (branch) headers['x-branch-id'] = branch;
      return fetch(`${API_BASE_URL}${path}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal,
      });
    };

    let res = await send();
    if (res.status === 401) {
      await aiService.getStatus(); // lets apiClient renew the session
      res = await send();
    }
    if (!res.ok || !res.body) {
      const error = await res.json().catch(() => null);
      throw new Error(error?.message || error?.error?.message || 'The assistant is not available right now.');
    }

    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return;
      buffer += value;
      const parts = buffer.split('\n\n');
      buffer = parts.pop() ?? '';
      for (const part of parts) {
        const event = /^event: (.*)$/m.exec(part)?.[1];
        const data = /^data: (.*)$/m.exec(part)?.[1];
        if (event && data) yield { event, data: JSON.parse(data) };
      }
    }
  },
};
