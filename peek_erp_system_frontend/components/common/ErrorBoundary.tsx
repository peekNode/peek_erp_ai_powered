'use client';

import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCcw, Home } from 'lucide-react';
import Link from 'next/link';
import { ROUTES } from '@/constants/routes';

interface Props {
  children?: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

/**
 * 🛡️ Global Error Boundary
 * Premium fallback UI for unexpected runtime crashes.
 */
export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background p-6">
           <div className="max-w-md w-full bg-card/40 backdrop-blur-xl border border-border/50 rounded-3xl p-8 text-center space-y-6 shadow-2xl animate-in zoom-in-95 duration-300">
              <div className="w-20 h-20 rounded-full bg-destructive/10 flex items-center justify-center mx-auto">
                 <AlertTriangle className="w-10 h-10 text-destructive" />
              </div>
              <div className="space-y-2">
                 <h1 className="text-2xl font-black tracking-tight">Something went wrong.</h1>
                 <p className="text-sm text-muted-foreground leading-relaxed">
                    A critical application error occurred. Our engineers have been notified.
                 </p>
              </div>
              
              <div className="flex flex-col gap-2">
                 <button 
                    onClick={() => window.location.reload()}
                    className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-primary text-primary-foreground font-bold shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all active:scale-[0.98]"
                 >
                    <RefreshCcw className="w-4 h-4" />
                    Reload Application
                 </button>
                 <Link 
                    href={ROUTES.DASHBOARD.HOME}
                    className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-border/50 font-bold hover:bg-muted transition-all"
                 >
                    <Home className="w-4 h-4" />
                    Back to Dashboard
                 </Link>
              </div>

              {process.env.NODE_ENV === 'development' && (
                 <div className="mt-6 p-4 bg-muted/40 rounded-xl text-left border border-border/20">
                    <p className="text-[10px] font-black uppercase text-muted-foreground mb-2">Debug Info</p>
                    <p className="text-[10px] font-mono break-all opacity-60 line-clamp-3">
                       {this.state.error?.message}
                    </p>
                 </div>
              )}
           </div>
        </div>
      );
    }

    return this.props.children;
  }
}
