'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { Supplier } from '@/types/crm.types';
import { supplierService } from '@/services/supplier.service';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { motion, AnimatePresence } from 'framer-motion';
import { Truck, Search, X, Plus, Check, Loader2 } from 'lucide-react';
import { cn } from '@/utils/cn';
import { toast } from 'sonner';

interface SupplierSelectorProps {
  selected: Supplier | null;
  onSelect: (supplier: Supplier | null) => void;
}

export function SupplierSelector({ selected, onSelect }: SupplierSelectorProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Supplier[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [newSupplier, setNewSupplier] = useState({ name: '', phone: '', email: '', contactPerson: '' });
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleSearch = useCallback((value: string) => {
    setQuery(value);
    clearTimeout(debounceRef.current);
    if (!value.trim()) { setResults([]); setIsOpen(false); return; }
    debounceRef.current = setTimeout(async () => {
      setIsSearching(true);
      try {
        const data = await supplierService.getSuppliers({ search: value });
        setResults(data.slice(0, 6));
        setIsOpen(true);
        setShowCreate(data.length === 0);
      } catch {
        setResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 300);
  }, []);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setShowCreate(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleSelect = (s: Supplier) => {
    onSelect(s);
    setQuery('');
    setIsOpen(false);
    setShowCreate(false);
  };

  const handleCreate = async () => {
    if (!newSupplier.name) return toast.error('Supplier name is required');
    setIsSaving(true);
    try {
      const created = await supplierService.createSupplier(newSupplier as any);
      toast.success(`Supplier "${created.name}" created!`);
      handleSelect(created);
      setNewSupplier({ name: '', phone: '', email: '', contactPerson: '' });
    } catch (e: any) {
      toast.error(e.response?.data?.message || 'Failed to create supplier');
    } finally {
      setIsSaving(false);
    }
  };

  if (selected) {
    const contactPerson =
      (selected as any).contactPerson ?? (selected as any).contact_person ?? '';
    return (
      <motion.div
        initial={{ opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center gap-3 p-3 rounded-2xl bg-primary/5 border border-primary/20 group"
      >
        <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
          <Truck className="w-4 h-4 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-bold text-foreground truncate">{selected.name}</p>
          <div className="flex items-center gap-2 mt-0.5">
            {contactPerson && (
              <span className="text-[10px] text-muted-foreground">Contact: {contactPerson}</span>
            )}
            {selected.phone && (
              <span className="text-[10px] text-muted-foreground">{selected.phone}</span>
            )}
          </div>
        </div>
        <button
          onClick={() => onSelect(null)}
          className="p-1.5 rounded-lg hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors opacity-0 group-hover:opacity-100"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </motion.div>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground z-10" />
        {isSearching && (
          <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground animate-spin z-10" />
        )}
        <Input
          value={query}
          onChange={(e) => handleSearch(e.target.value)}
          placeholder="Search supplier by name or phone..."
          className="pl-9 pr-9 h-10 text-xs rounded-xl"
          onFocus={() => query && setIsOpen(true)}
        />
      </div>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.12 }}
            className="absolute z-50 w-full mt-1.5 glass-card rounded-2xl border border-border/60 shadow-2xl overflow-hidden"
          >
            {results.length > 0 && (
              <div className="divide-y divide-border/30 max-h-48 overflow-y-auto">
                {results.map((s) => (
                  <button
                    key={s.uuid}
                    onClick={() => handleSelect(s)}
                    className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/50 transition-colors text-left"
                  >
                    <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                      <Truck className="w-4 h-4 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold truncate">{s.name}</p>
                      <p className="text-[10px] text-muted-foreground">{s.phone || s.email || '—'}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {showCreate && !isSaving && (
              <div className="p-4 border-t border-border/30">
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-3 flex items-center gap-1.5">
                  <Plus className="w-3 h-3" /> No match — Create supplier
                </p>
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      placeholder="Supplier name *"
                      value={newSupplier.name}
                      onChange={(e) => setNewSupplier(p => ({ ...p, name: e.target.value }))}
                      className="h-9 text-xs"
                    />
                    <Input
                      placeholder="Phone"
                      value={newSupplier.phone}
                      onChange={(e) => setNewSupplier(p => ({ ...p, phone: e.target.value }))}
                      className="h-9 text-xs"
                    />
                  </div>
                  <Input
                    placeholder="Contact person"
                    value={newSupplier.contactPerson}
                    onChange={(e) => setNewSupplier(p => ({ ...p, contactPerson: e.target.value }))}
                    className="h-9 text-xs"
                  />
                  <Button
                    size="sm"
                    onClick={handleCreate}
                    disabled={!newSupplier.name}
                    className="w-full h-9 rounded-xl font-bold text-xs gap-2"
                  >
                    <Check className="w-3.5 h-3.5" /> Create Supplier
                  </Button>
                </div>
              </div>
            )}
            {isSaving && (
              <div className="flex items-center justify-center p-6 gap-2 text-xs text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" /> Saving supplier...
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
