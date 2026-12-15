'use client';

import React, { useState, useEffect } from 'react';
import { 
  Building2, 
  MapPin, 
  Plus, 
  Search, 
  MoreVertical, 
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Loader2
} from 'lucide-react';
import { businessService } from '@/services/business.service';
import { Business } from '@/types/business.types';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/utils/cn';
import { toast } from 'sonner';

/**
 * 🏙️ Business Management Page
 * Allows SUPER_ADMIN to oversee all businesses in the platform.
 */
export default function BusinessManagementPage() {
  const { canAny } = useAuth();
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    fetchBusinesses();
  }, []);

  const fetchBusinesses = async () => {
    setIsLoading(true);
    try {
      const data = await businessService.getBusinesses();
      setBusinesses(data);
    } catch (error) {
      toast.error('Failed to load businesses.');
    } finally {
      setIsLoading(false);
    }
  };

  const filteredBusinesses = businesses.filter(b => 
    b.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (b.email ?? '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  const canManageBusinesses = canAny(['business:business:list', 'business:business:read']);

  if (!canManageBusinesses) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center space-y-4">
        <div className="w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center">
          <AlertCircle className="w-8 h-8 text-destructive" />
        </div>
        <h2 className="text-xl font-bold">Unauthorized Access</h2>
        <p className="text-muted-foreground max-w-sm">
          You do not have the required permissions to manage businesses.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* 🔝 Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Business Management</h1>
          <p className="text-muted-foreground">Oversee and manage all business entities across the platform.</p>
        </div>
        <div className="flex items-center gap-3">
          <button 
            onClick={() => toast.info('Creating businesses via UI is coming soon.')}
            className="inline-flex items-center justify-center rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-md shadow-primary/20 hover:bg-primary/90 transition-all active:scale-[0.98]"
          >
            <Plus className="w-4 h-4 mr-2" />
            New Business
          </button>
        </div>
      </div>

      {/* 🔍 Controls */}
      <div className="flex items-center gap-4">
        <div className="relative flex-1 group">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
          <input
            type="text"
            placeholder="Search by name, email or registration number..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-card/40 border border-border/50 rounded-xl py-3 px-10 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:bg-card transition-all"
          />
        </div>
      </div>

      {/* 📦 Business List */}
      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
        {isLoading ? (
          Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-48 rounded-2xl bg-card/40 border border-border/50 animate-pulse" />
          ))
        ) : filteredBusinesses.length > 0 ? (
          filteredBusinesses.map((biz) => (
            <div 
              key={biz.uuid}
              className="group bg-card/40 backdrop-blur-sm border border-border/50 rounded-2xl p-6 hover:border-primary/50 hover:shadow-xl hover:shadow-primary/5 transition-all relative overflow-hidden"
            >
              {/* ✨ Status Indicator */}
              <div className="flex items-start justify-between mb-4 relative z-10">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary border border-primary/10 group-hover:scale-110 transition-transform">
                    <Building2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-lg leading-tight truncate max-w-[180px]">{biz.name}</h3>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className={cn(
                        "w-2 h-2 rounded-full",
                        biz.status === 'ACTIVE' ? "bg-green-500" : "bg-zinc-500"
                      )} />
                      <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                        {biz.status}
                      </span>
                    </div>
                  </div>
                </div>
                <button className="w-8 h-8 rounded-lg hover:bg-muted flex items-center justify-center transition-colors">
                  <MoreVertical className="w-4 h-4 text-muted-foreground" />
                </button>
              </div>

              {/* 📊 Metrics / Info */}
              <div className="space-y-4 relative z-10">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <MapPin className="w-4 h-4 text-primary/60" />
                  <span className="truncate">{biz.address || 'No address registered'}</span>
                </div>
                <div className="flex items-center justify-between pt-4 border-t border-border/30">
                  <div className="flex -space-x-2">
                     <div className="w-7 h-7 rounded-full bg-muted border-2 border-background flex items-center justify-center text-[10px] font-bold">
                        {biz.name[0]}
                     </div>
                  </div>
                  <button className="text-xs font-bold text-primary flex items-center gap-1 hover:underline">
                    View Details
                    <ExternalLink className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* 🌌 Background Decoration */}
              <div className="absolute -bottom-6 -right-6 w-24 h-24 bg-primary/5 rounded-full blur-2xl group-hover:bg-primary/10 transition-colors" />
            </div>
          ))
        ) : (
          <div className="col-span-full py-20 text-center">
            <div className="w-20 h-20 rounded-full bg-muted/40 flex items-center justify-center mx-auto mb-4">
              <Building2 className="w-10 h-10 text-muted-foreground/40" />
            </div>
            <p className="text-muted-foreground">No businesses found matching your search.</p>
          </div>
        )}
      </div>
    </div>
  );
}
