import { create } from 'zustand';
import { aiService } from '@/services/ai.service';
import type { Block, ChatMessage } from '@/types/ai.types';
import { useAuthStore } from './authStore';
import { useBusinessStore } from './business.store';

/** One conversation, shared by the floating assistant and the Peek Intelligence page. */
interface AiState {
  open: boolean;
  conversationId: string | null;
  messages: ChatMessage[];
  /** Branch to look at; null = every branch the user may see. */
  branchId: string | null;
  busy: boolean;
  setOpen: (open: boolean) => void;
  setBranch: (branchId: string | null) => void;
  ask: (question: string) => Promise<void>;
  stop: () => void;
  load: (id: string) => Promise<void>;
  startNew: () => void;
}

let controller: AbortController | null = null;
let counter = 0;
const localId = () => `local-${++counter}`;

export const useAiStore = create<AiState>((set, get) => ({
  open: false,
  conversationId: null,
  messages: [],
  branchId: null,
  busy: false,

  setOpen: (open) => set({ open }),
  setBranch: (branchId) => set({ branchId }),

  ask: async (question) => {
    const message = question.trim();
    if (!message || get().busy) return;
    const own = new AbortController();
    controller = own;
    let id = localId();
    const update = (change: (m: ChatMessage) => Partial<ChatMessage>) => {
      if (controller !== own) return; // the conversation was changed meanwhile
      set((s) => ({ messages: s.messages.map((m) => (m.id === id ? { ...m, ...change(m) } : m)) }));
    };
    set((s) => ({
      busy: true,
      messages: [
        ...s.messages,
        { id: localId(), role: 'user', content: message },
        { id, role: 'assistant', content: '', blocks: [] },
      ],
    }));

    try {
      let finished = false;
      const events = aiService.chat(
        { message, conversation_id: get().conversationId, context: { branch_id: get().branchId } },
        own.signal,
      );
      for await (const { event, data } of events) {
        if (controller !== own) return;
        if (event === 'meta') set({ conversationId: data.conversation_id as string });
        else if (event === 'block') update((m) => ({ blocks: [...(m.blocks ?? []), data as unknown as Block] }));
        else if (event === 'delta') update((m) => ({ content: m.content + (data.text as string) }));
        else if (event === 'replace') update(() => ({ content: data.text as string }));
        else if (event === 'error') throw new Error(data.message as string);
        else if (event === 'done') {
          finished = true;
          const messageId = data.message_id as string;
          update(() => ({
            id: messageId,
            saved: true,
            content: data.answer as string,
            sources: data.sources as ChatMessage['sources'],
            suggestions: data.suggestions as string[],
            notice: data.notice as string | null,
            usage: data.usage as ChatMessage['usage'],
          }));
          id = messageId;
        }
      }
      if (!finished) throw new Error('The connection was interrupted. Please try again.');
    } catch (e) {
      update(() => ({ error: own.signal.aborted ? 'Stopped.' : (e as Error).message }));
    } finally {
      if (controller === own) {
        controller = null;
        set({ busy: false });
      }
    }
  },

  stop: () => controller?.abort(),

  load: async (id) => {
    const conversation = await aiService.getConversation(id);
    get().startNew();
    set({
      conversationId: id,
      messages: conversation.messages.map((m) => ({ ...m, saved: m.role === 'assistant' })),
    });
  },

  startNew: () => {
    const running = controller;
    controller = null;
    running?.abort();
    set({ conversationId: null, messages: [], busy: false });
  },
}));

// Answers belong to one person in one business: never show them to the next one.
if (typeof window !== 'undefined') {
  const reset = () => {
    useAiStore.getState().startNew();
    useAiStore.setState({ branchId: null, open: false });
  };
  useAuthStore.subscribe((s, prev) => {
    if (s.user?.id !== prev.user?.id) reset();
  });
  useBusinessStore.subscribe((s, prev) => {
    if (prev.activeBusiness && s.activeBusiness?.uuid !== prev.activeBusiness.uuid) reset();
  });
}
