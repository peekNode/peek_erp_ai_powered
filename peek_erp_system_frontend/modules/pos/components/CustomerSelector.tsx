'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { Customer } from '@/types/crm.types';
import { customerService } from '@/services/customer.service';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { motion, AnimatePresence } from 'framer-motion';
import {
  User, Phone, Search, X, Plus, Star, ShoppingBag,
  Check, ChevronDown, Mail, MapPin, Loader2,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { toast } from 'sonner';

interface CustomerSelectorProps {
  selected: Customer | null;
  onSelect: (customer: Customer | null) => void;
}

export function CustomerSelector({ selected, onSelect }: CustomerSelectorProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Customer[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [newCustomer, setNewCustomer] = useState({ name: '', phone: '', email: '', address: '' });
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const containerRef = useRef<HTMLDivElement>(null);

  // Debounced search
  const handleSearch = useCallback((value: string) => {
    setQuery(value);
    clearTimeout(debounceRef.current);
    if (!value.trim()) { setResults([]); setIsOpen(false); return; }
    debounceRef.current = setTimeout(async () => {
      setIsSearching(true);
      try {
        const data = await customerService.getCustomers({ search: value });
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

  // Close on outside click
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

  const handleSelect = (c: Customer) => {
    onSelect(c);
    setQuery('');
    setIsOpen(false);
    setShowCreate(false);
  };

  const handleCreate = async () => {
    if (!newCustomer.name || !newCustomer.phone) return toast.error('Name and phone are required');
    setIsSaving(true);
    try {
      const created = await customerService.createCustomer(newCustomer as any);
      toast.success(`Customer "${created.name}" created!`);
      handleSelect(created);
      setNewCustomer({ name: '', phone: '', email: '', address: '' });
    } catch (e: any) {
      toast.error(e.response?.data?.message || 'Failed to create customer');
    } finally {
      setIsSaving(false);
    }
  };

  if (selected) {
    const loyaltyPoints =
      (selected as any).loyaltyPoints ?? (selected as any).loyalty_points ?? 0;
    return (
      <motion.div
        initial={{ opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center gap-3 p-3 rounded-2xl bg-primary/5 border border-primary/20 group"
      >
        <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
          <User className="w-4 h-4 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-bold text-foreground truncate">{selected.name}</p>
          <div className="flex items-center gap-2 mt-0.5">
            {selected.phone && (
              <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                <Phone className="w-2.5 h-2.5" />{selected.phone}
              </span>
            )}
            {loyaltyPoints > 0 && (
              <span className="text-[10px] text-amber-500 flex items-center gap-1 font-bold">
                <Star className="w-2.5 h-2.5 fill-amber-500" />{loyaltyPoints} pts
              </span>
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
      {/* Search Input */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground z-10" />
        {isSearching && (
          <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground animate-spin z-10" />
        )}
        <Input
          value={query}
          onChange={(e) => handleSearch(e.target.value)}
          placeholder="Search customer by phone or name... (optional)"
          className="pl-9 pr-9 h-10 text-xs rounded-xl"
          onFocus={() => query && setIsOpen(true)}
        />
      </div>

      {/* Dropdown */}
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
              <div className="divide-y divide-border/30 max-h-56 overflow-y-auto">
                {results.map((c) => {
                  const loyaltyPoints =
                    (c as any).loyaltyPoints ?? (c as any).loyalty_points ?? 0;
                  return (
                    <button
                      key={c.uuid}
                      onClick={() => handleSelect(c)}
                      className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/50 transition-colors text-left"
                    >
                    <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                      <User className="w-4 h-4 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold truncate">{c.name}</p>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-muted-foreground">{c.phone}</span>
                        {loyaltyPoints > 0 && (
                          <span className="text-[10px] text-amber-500 font-bold flex items-center gap-0.5">
                            <Star className="w-2.5 h-2.5 fill-amber-500" />{loyaltyPoints}pts
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-[10px] text-muted-foreground font-bold">
                      {((c as any).totalPurchases ?? (c as any).total_purchases ?? 0) as number} orders
                    </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Create Customer */}
            {showCreate && !isSaving && (
              <div className="p-4 border-t border-border/30">
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-3 flex items-center gap-1.5">
                  <Plus className="w-3 h-3" /> No match — Create new customer
                </p>
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      placeholder="Full name *"
                      value={newCustomer.name}
                      onChange={(e) => setNewCustomer(p => ({ ...p, name: e.target.value }))}
                      className="h-9 text-xs"
                    />
                    <Input
                      placeholder="Phone *"
                      value={newCustomer.phone}
                      onChange={(e) => setNewCustomer(p => ({ ...p, phone: e.target.value }))}
                      className="h-9 text-xs"
                    />
                  </div>
                  <Input
                    placeholder="Email (optional)"
                    value={newCustomer.email}
                    onChange={(e) => setNewCustomer(p => ({ ...p, email: e.target.value }))}
                    className="h-9 text-xs"
                  />
                  <Button
                    size="sm"
                    onClick={handleCreate}
                    disabled={!newCustomer.name || !newCustomer.phone}
                    className="w-full h-9 rounded-xl font-bold text-xs gap-2"
                  >
                    <Check className="w-3.5 h-3.5" /> Create & Add to Sale
                  </Button>
                </div>
              </div>
            )}
            {isSaving && (
              <div className="flex items-center justify-center p-6 gap-2 text-xs text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" /> Saving customer...
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
