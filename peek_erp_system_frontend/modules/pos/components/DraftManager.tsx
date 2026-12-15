'use client';

import { useState, useEffect, useCallback } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { motion, AnimatePresence } from 'framer-motion';
import { FileText, Trash2, Clock, Package, User, Truck, FolderOpen } from 'lucide-react';
import { cn } from '@/utils/cn';
import { toast } from 'sonner';

export interface Draft<T = any> {
  id: string;
  label: string;
  data: T;
  itemCount: number;
  entityName?: string;
  createdAt: string;
}

interface DraftManagerProps<T> {
  storageKey: string;
  entityIcon?: 'user' | 'truck';
  currentData: T;
  itemCount: number;
  entityName?: string;
  canSave: boolean;
  onLoad: (draft: Draft<T>) => void;
}

export function DraftManager<T>({
  storageKey,
  entityIcon = 'user',
  currentData,
  itemCount,
  entityName,
  canSave,
  onLoad,
}: DraftManagerProps<T>) {
  const [drafts, setDrafts] = useState<Draft<T>[]>([]);
  const [showModal, setShowModal] = useState(false);

  const loadDrafts = useCallback(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) setDrafts(JSON.parse(raw));
    } catch {
      setDrafts([]);
    }
  }, [storageKey]);

  useEffect(() => { loadDrafts(); }, [loadDrafts]);

  const saveDraft = () => {
    const draft: Draft<T> = {
      id: `draft_${Date.now()}`,
      label: `Draft #${Date.now().toString().slice(-4)}`,
      data: currentData,
      itemCount,
      entityName,
      createdAt: new Date().toISOString(),
    };
    const updated = [draft, ...drafts].slice(0, 10);
    setDrafts(updated);
    localStorage.setItem(storageKey, JSON.stringify(updated));
    toast.success('Draft saved!', { description: `${itemCount} item${itemCount !== 1 ? 's' : ''} saved` });
  };

  const deleteDraft = (id: string) => {
    const updated = drafts.filter(d => d.id !== id);
    setDrafts(updated);
    localStorage.setItem(storageKey, JSON.stringify(updated));
    toast.info('Draft deleted');
  };

  const handleLoad = (draft: Draft<T>) => {
    onLoad(draft);
    setShowModal(false);
    toast.success('Draft loaded!');
  };

  const EntityIcon = entityIcon === 'truck' ? Truck : User;

  return (
    <>
      <div className="flex items-center gap-2">
        {/* Save Draft */}
        <button
          onClick={saveDraft}
          disabled={!canSave}
          className={cn(
            'flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all',
            canSave
              ? 'border-primary/30 bg-primary/5 text-primary hover:bg-primary/10'
              : 'border-border/40 bg-muted/40 text-muted-foreground cursor-not-allowed opacity-50'
          )}
        >
          <FileText className="w-3.5 h-3.5" /> Save Draft
        </button>

        {/* Load Drafts */}
        <button
          onClick={() => setShowModal(true)}
          className={cn(
            'relative flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all',
            drafts.length > 0
              ? 'border-amber-500/30 bg-amber-500/10 text-amber-600 hover:bg-amber-500/20'
              : 'border-border/40 bg-muted/40 text-muted-foreground hover:bg-muted'
          )}
        >
          <FolderOpen className="w-3.5 h-3.5" />
          Drafts
          {drafts.length > 0 && (
            <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-amber-500 text-white text-[9px] font-black flex items-center justify-center">
              {drafts.length}
            </span>
          )}
        </button>
      </div>

      {/* Draft List Modal */}
      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        title="Saved Drafts"
        description="Load a previous draft to continue where you left off."
        size="md"
      >
        {drafts.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <FileText className="w-12 h-12 text-muted-foreground/20 mb-4" />
            <p className="text-sm font-bold text-muted-foreground">No drafts saved yet.</p>
            <p className="text-xs text-muted-foreground/60 mt-1">
              Use "Save Draft" to bookmark a sale in progress.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <AnimatePresence>
              {drafts.map((draft, i) => (
                <motion.div
                  key={draft.id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10, height: 0 }}
                  transition={{ delay: i * 0.04 }}
                  className="flex items-center gap-4 p-4 rounded-2xl bg-muted/30 border border-border/40 hover:border-primary/20 transition-all group"
                >
                  <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center flex-shrink-0">
                    <FileText className="w-5 h-5 text-amber-500" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-bold">{draft.label}</p>
                      <span className="flex items-center gap-1 text-[10px] text-muted-foreground font-bold px-1.5 py-0.5 bg-muted rounded-lg border border-border/30">
                        <Package className="w-2.5 h-2.5" />
                        {draft.itemCount} item{draft.itemCount !== 1 ? 's' : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 mt-1">
                      {draft.entityName && (
                        <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                          <EntityIcon className="w-2.5 h-2.5" />
                          {draft.entityName}
                        </span>
                      )}
                      <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                        <Clock className="w-2.5 h-2.5" />
                        {new Date(draft.createdAt).toLocaleString([], {
                          month: 'short', day: 'numeric',
                          hour: '2-digit', minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" onClick={() => handleLoad(draft)} className="h-8 px-3 rounded-xl text-xs font-bold">
                      Load
                    </Button>
                    <button
                      onClick={() => deleteDraft(draft.id)}
                      className="p-2 rounded-xl hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </Modal>
    </>
  );
}
