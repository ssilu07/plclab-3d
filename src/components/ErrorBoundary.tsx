import React from 'react';
import { AlertTriangle, RotateCcw, Trash2 } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  scope?: 'app' | 'viewport3d';
  storageKeysToReset?: string[];
  onResetWorkspace?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering error',
    };
  }

  public componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error(`[PLCLab ErrorBoundary:${this.props.scope ?? 'app'}]`, error, info.componentStack);
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  private handleResetAndReload = (): void => {
    try {
      const keys = this.props.storageKeysToReset ?? ['plclab3d_v1_state'];
      for (const k of keys) {
        localStorage.removeItem(k);
      }
      this.props.onResetWorkspace?.();
    } catch {
      // ignore storage access issues
    }
    window.location.reload();
  };

  public render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const is3D = this.props.scope === 'viewport3d';

    return (
      <div
        role="alert"
        className={`flex flex-col items-center justify-center gap-3 bg-[#090f1d] p-4 text-center text-slate-100 ${
          is3D ? 'h-full w-full' : 'h-dvh w-full'
        }`}
      >
        <div className="flex max-w-md flex-col items-center rounded-2xl border border-rose-500/40 bg-slate-900/95 p-5 shadow-2xl">
          <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full border border-rose-500/40 bg-rose-500/15 text-rose-400">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h2 className="text-sm font-bold text-white">
            {is3D ? '3D Factory Viewport Interrupted' : 'PLCLab 3D Recovery Mode'}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            {is3D
              ? 'The WebGL 3D scene hit a graphics error. Your Ladder Logic program is safe.'
              : 'A runtime error occurred. You can retry or reset corrupted saved workspace data.'}
          </p>
          <p className="mt-2 max-w-full truncate rounded bg-slate-950 px-2.5 py-1 font-mono text-[10px] text-rose-300">
            {this.state.errorMessage}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={this.handleRetry}
              className="touch-target flex items-center gap-1.5 rounded-lg border border-sky-500/50 bg-sky-500/20 px-3 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/30"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retry
            </button>
            <button
              type="button"
              onClick={this.handleResetAndReload}
              className="touch-target flex items-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-600/25 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-600/35"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Reset Workspace & Reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}
