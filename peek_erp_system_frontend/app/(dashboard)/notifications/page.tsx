'use client';

import { useState } from 'react';
import { 
  Bell, 
  Search, 
  Filter, 
  MoreHorizontal, 
  Settings, 
  Trash2, 
  CheckCircle2, 
  AlertTriangle, 
  Info, 
  Zap, 
  ShoppingCart, 
  Package, 
  Users, 
  Landmark,
  Clock,
  ChevronRight,
  ShieldCheck,
  Loader2,
  Mail,
  Phone
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { useNotifications } from '@/hooks/useNotifications';
import { notificationService } from '@/services/notification.service';
import { useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { toast } from 'sonner';

const CONTEXT_UI: Record<string, { icon: any; color: string }> = {
  ORDER:     { icon: ShoppingCart, color: 'emerald' },
  INVENTORY: { icon: Package,      color: 'amber'   },
  USER:      { icon: Users,        color: 'primary' },
  FINANCE:   { icon: Landmark,     color: 'rose'    },
  SYSTEM:    { icon: ShieldCheck,  color: 'indigo'  },
  PUSH:      { icon: Bell,         color: 'primary' },
  EMAIL:     { icon: Mail,         color: 'amber'   },
  SMS:       { icon: Phone,        color: 'emerald' },
};

const PRIORITY_COLOR: Record<string, string> = {
  INFO:     'text-primary  bg-primary/10  border-primary/20',
  WARNING:  'text-amber-500  bg-amber-500/10  border-amber-500/20',
  HIGH:     'text-orange-500 bg-orange-500/10 border-orange-500/20',
  CRITICAL: 'text-rose-500   bg-rose-500/10   border-rose-500/20',
};

// Helper to resolve icon and color based on notification context/priority
const resolveNotificationUI = (notif: any) => {
  const contextType = notif.contextType || notif.metadata?.contextType || notif.type || 'PUSH';
  return CONTEXT_UI[contextType] || { icon: Info, color: 'primary' };
};

export default function NotificationsPage() {
  const [activeTab, setActiveTab] = useState<'all' | 'unread' | 'critical'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  
  const queryClient = useQueryClient();
  const { data: rawNotifications, isLoading, isError } = useNotifications(true);

  // Fallback map if the API changes structure. Assuming it returns an array directly based on the service signature
  const notifications = Array.isArray(rawNotifications) ? rawNotifications : (rawNotifications as any)?.data || [];

  const handleMarkAllAsRead = async () => {
    try {
      await notificationService.markAllAsRead();
      toast.success('All notifications marked as read', { duration: 2000 });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    } catch (error) {
      toast.error('Failed to update notifications');
    }
  };
  
  const handleMarkAsRead = async (id: string, uuid: string) => {
    try {
      // Assuming endpoint relies on UUID
      await notificationService.markAsRead(uuid || id);
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    } catch (error) {
      toast.error('Failed to mark read');
    }
  };

  const unreadCount = notifications.filter((n: any) => !n.isRead).length;

  // Filter Logic
  const filteredNotifications = notifications.filter((n: any) => {
    // 1. Search
    const searchMatch = (n.title || '').toLowerCase().includes(searchQuery.toLowerCase()) || 
                        (n.body || '').toLowerCase().includes(searchQuery.toLowerCase());
    if (!searchMatch) return false;

    // 2. Tab Filter
    if (activeTab === 'unread') return !n.isRead;
    if (activeTab === 'critical') {
      const p = n.priority || n.metadata?.priority || 'INFO';
      return p === 'CRITICAL' || p === 'HIGH';
    }
    return true;
  });

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-12">
      {/* 🏔️ Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-muted-foreground mb-1">
            <Bell className="w-4 h-4 text-primary" />
            <span className="text-xs font-bold uppercase tracking-widest text-primary">Communication Center</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight">Activity Notifications</h1>
          <p className="text-muted-foreground mt-1">Stay updated on real-time business events, system alerts, and team actions.</p>
        </div>
        <div className="flex items-center gap-3">
          <button 
            onClick={handleMarkAllAsRead}
            disabled={unreadCount === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-muted/50 rounded-xl text-sm font-semibold hover:bg-muted transition-all border border-border/50 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <CheckCircle2 className="w-4 h-4" />
            Mark all read
          </button>
          <button className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary/10 text-primary rounded-xl text-sm font-semibold hover:bg-primary/20 transition-all border border-primary/20">
            <Settings className="w-4 h-4" />
            Settings
          </button>
        </div>
      </div>

      {/* 📊 Snapshot Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        {[
          { label: 'Unread Alerts', value: unreadCount.toString(), icon: Bell, color: 'primary' },
          { label: 'Critical Ops', value: notifications.filter((n: any) => { const p = n.priority || n.metadata?.priority || ''; return p === 'CRITICAL' || p === 'HIGH'; }).length.toString(), icon: AlertTriangle, color: 'rose' },
          { label: 'Global Total', value: notifications.length.toString(), icon: Zap, color: 'amber' },
          { label: 'System Health', value: 'Live Updates Active', icon: ShieldCheck, color: 'emerald' },
        ].map((stat, i) => (
          <div key={i} className="glass-card px-4 py-3 rounded-2xl border-border/40 flex items-center justify-between group">
            <div>
              <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest leading-none mb-1">{stat.label}</p>
              <h3 className="text-lg font-black tracking-tight">{stat.value}</h3>
            </div>
            <div className={cn(
                "w-8 h-8 rounded-lg flex items-center justify-center transition-all",
                stat.color === 'primary' ? "bg-primary/10 text-primary" :
                stat.color === 'rose' ? "bg-rose-500/10 text-rose-500" :
                stat.color === 'amber' ? "bg-amber-500/10 text-amber-500" :
                "bg-emerald-500/10 text-emerald-500"
            )}>
              <stat.icon className="w-4 h-4" />
            </div>
          </div>
        ))}
      </div>

      {/* 📑 Filter Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 py-1">
        <div className="flex gap-1 p-1 bg-muted/40 rounded-2xl border border-border/50 w-fit">
          {[
            { id: 'all', label: 'All Activity', icon: Bell },
            { id: 'unread', label: 'Unread Only', icon: Info },
            { id: 'critical', label: 'Critical Alerts', icon: AlertTriangle },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={cn(
                "flex items-center gap-2 py-2 px-6 rounded-xl text-xs font-bold transition-all",
                activeTab === tab.id ? "bg-background text-foreground shadow-sm border border-border/50" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
              {tab.id === 'unread' && unreadCount > 0 && (
                <span className="ml-1 bg-primary text-primary-foreground text-[10px] px-1.5 rounded-full">{unreadCount}</span>
              )}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative group max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
            <input
              placeholder="Search history..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-background border border-border/50 rounded-xl py-2 px-10 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all shadow-sm"
            />
          </div>
          <button className="p-2.5 rounded-xl bg-muted/50 border border-border/50 text-muted-foreground hover:bg-muted transition-all">
            <MoreHorizontal className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 📄 Notification List Loading State */}
      {isLoading && (
        <div className="flex flex-col items-center justify-center py-24 gap-4 glass-card rounded-[2.5rem]">
           <Loader2 className="w-10 h-10 animate-spin text-primary opacity-80" />
           <p className="text-xs uppercase font-bold tracking-widest text-muted-foreground">Syncing Secure Channels...</p>
        </div>
      )}

      {isError && (
        <div className="flex flex-col items-center justify-center py-24 gap-4 glass-card rounded-[2.5rem] border-rose-500/20 bg-rose-500/5">
           <AlertTriangle className="w-10 h-10 text-rose-500 opacity-80" />
           <p className="text-xs uppercase font-bold tracking-widest text-rose-500">Failed to Retrieve Notifications. Target Server may be offline.</p>
        </div>
      )}

      {/* 📄 Notification List Actual Data */}
      {!isLoading && !isError && (
        <div className="space-y-3 relative">
          <div className="absolute left-6 top-6 bottom-6 w-px bg-border/40 hidden sm:block" />
          
          {filteredNotifications.map((notification: any) => {
            const ui = resolveNotificationUI(notification);
            const timeAgo = notification.createdAt ? formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true }) : 'Just now';

            return (
              <div 
                key={notification.uuid || notification.id}
                className={cn(
                  "glass-card p-4 rounded-3xl border transition-all group relative overflow-hidden",
                  notification.isRead ? "border-border/40 opacity-80" : "border-primary/20 bg-primary/5"
                )}
              >
                <div className="flex items-start gap-4 relative z-10">
                  <div className={cn(
                    "w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border",
                    ui.color === 'emerald' ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/10" :
                    ui.color === 'amber' ? "bg-amber-500/10 text-amber-500 border-amber-500/10" :
                    ui.color === 'rose' ? "bg-rose-500/10 text-rose-500 border-rose-500/10" :
                    ui.color === 'indigo' ? "bg-indigo-500/10 text-indigo-500 border-indigo-500/10" :
                    "bg-primary/10 text-primary border-primary/10"
                  )}>
                     <ui.icon className="w-6 h-6" />
                  </div>
                  
                  <div className="flex-1 space-y-1 pr-12">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="font-bold tracking-tight text-sm">{notification.title}</h4>
                      {!notification.isRead && (
                        <span className="w-2 h-2 rounded-full bg-primary flex-shrink-0" />
                      )}
                      {notification.priority && notification.priority !== 'INFO' && (
                        <span className={`text-[9px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded-md border ${PRIORITY_COLOR[notification.priority] || PRIORITY_COLOR.INFO}`}>
                          {notification.priority}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl">{notification.body || (notification as any).description}</p>
                    <div className="flex items-center gap-3 pt-1">
                      <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground font-bold uppercase tracking-widest">
                        <Clock className="w-3 h-3" />
                        {timeAgo}
                      </div>
                      <span className="text-[10px] text-muted-foreground/30">•</span>
                      <span className="text-[10px] text-muted-foreground font-black uppercase tracking-wider">
                        {notification.contextType || notification.type}
                      </span>
                    </div>
                  </div>

                  <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-all">
                    {!notification.isRead && (
                      <button 
                        onClick={() => handleMarkAsRead(notification.id, notification.uuid)}
                        className="p-2 rounded-xl bg-background hover:bg-emerald-500/10 text-muted-foreground hover:text-emerald-500 border border-border/50"
                        title="Mark as Read"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                    )}
                    <button className="p-2 rounded-xl bg-background hover:bg-rose-500/10 text-muted-foreground hover:text-rose-500 border border-border/50">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                
                {/* Priority / unread accent bar */}
                {!notification.isRead && (
                  <div className={cn(
                    "absolute top-0 left-0 w-1 h-full rounded-l-3xl",
                    notification.priority === 'CRITICAL' ? "bg-rose-500" :
                    notification.priority === 'HIGH'     ? "bg-orange-500" :
                    notification.priority === 'WARNING'  ? "bg-amber-500" :
                    ui.color === 'emerald' ? "bg-emerald-500" :
                    ui.color === 'amber'   ? "bg-amber-500" :
                    ui.color === 'rose'    ? "bg-rose-500" :
                    "bg-primary"
                  )} />
                )}
              </div>
            );
          })}

          {filteredNotifications.length === 0 && (
            <div className="p-24 glass-card rounded-[2.5rem] border-dashed border-2 border-border/50 text-center opacity-50 relative z-10 bg-background/50">
               <Bell className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
               <h3 className="text-xl font-black">{searchQuery ? 'No Matches Found' : 'All Caught Up!'}</h3>
               <p className="text-sm text-muted-foreground max-w-xs mx-auto mt-1">
                 {searchQuery ? `No alerts match "${searchQuery}" in this view.` : 'You have no notifications. Sit back and relax while the system handles your business operations.'}
               </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

