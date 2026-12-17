import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { ALBA_CLASSES } from '../design/tokens';
import { reportClientError } from '../utils/clientErrorReporter';
import { Button, Card } from './ui';

interface Props {
  children: ReactNode;
  variant?: 'fullscreen' | 'tab';
  tabId?: string;
  tabName?: string;
  preserveSessionHint?: boolean;
  onRetry?: () => void;
  onCapturedError?: (error: Error, errorInfo: ErrorInfo) => void;
}

interface State {
  hasError: boolean;
  errorMessage: string;
  resetNonce: number;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
    resetNonce: 0,
  };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return {
      hasError: true,
      errorMessage: error.message || 'Ocurrió un error inesperado.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary capturó un error:', error, errorInfo);
    this.props.onCapturedError?.(error, errorInfo);
    void reportClientError({
      error,
      message: error?.message || 'Error de renderizado en interfaz',
      errorName: error?.name || 'RenderError',
      stack: error?.stack || errorInfo?.componentStack || undefined,
      activeTab: this.props.tabId,
      source: 'error_boundary',
    });
  }

  private handleTabRetry = () => {
    this.setState((prev) => ({
      hasError: false,
      errorMessage: '',
      resetNonce: prev.resetNonce + 1,
    }));
    this.props.onRetry?.();
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.variant === 'tab') {
        const sectionTitle = this.props.tabName
          ? `Algo falló en ${this.props.tabName}`
          : 'Algo falló';

        return (
          <div
            role="alert"
            data-testid={`tab-error-fallback-${this.props.tabId || 'section'}`}
            className="w-full py-6 px-2 sm:px-4 flex items-center justify-center"
          >
            <Card padding="lg" className="w-full max-w-md space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#F04E23]/15 text-[#F04E23] flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="min-w-0 space-y-1">
                  <h2 className={`font-display text-lg font-bold ${ALBA_CLASSES.textPrimary}`}>
                    Algo falló.
                  </h2>
                  <p className={`text-xs sm:text-sm ${ALBA_CLASSES.textMuted}`}>
                    {sectionTitle}. El resto de la aplicación sigue funcionando con normalidad.
                  </p>
                </div>
              </div>

              {this.props.preserveSessionHint && (
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  Tu sesión de entrenamiento activa está guardada y se restaurará al reintentar.
                </div>
              )}

              <Button
                type="button"
                variant="primary"
                fullWidth
                data-testid={`tab-error-retry-${this.props.tabId || 'section'}`}
                leftIcon={<RefreshCw className="w-4 h-4" />}
                onClick={this.handleTabRetry}
              >
                Reintentar
              </Button>
            </Card>
          </div>
        );
      }

      let displayDetail = this.state.errorMessage;
      try {
        const parsed = JSON.parse(this.state.errorMessage);
        if (parsed && parsed.error) {
          displayDetail = `${parsed.error} (${parsed.operationType} en ${parsed.path || 'raíz'})`;
        }
      } catch {
        // Keep plain string message
      }

      const isModuleLoadError =
        /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk .* failed|ChunkLoadError/i.test(
          this.state.errorMessage
        );

      return (
        <div className="min-h-screen flex items-center justify-center bg-[var(--alba-canvas)] p-6">
          <Card padding="lg" className="w-full max-w-md space-y-4">
            <h2 className={`font-display text-xl font-bold ${ALBA_CLASSES.textPrimary}`}>
              No pudimos cargar esta sección
            </h2>
            <p className={`text-sm ${ALBA_CLASSES.textMuted}`}>
              {isModuleLoadError
                ? 'Esta pantalla se actualizó recientemente o se interrumpió la descarga. Recarga para continuar.'
                : 'Ocurrió un inconveniente al sincronizar tus datos del gimnasio.'}
            </p>
            <div
              className={`rounded-xl bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] p-3 text-xs font-mono ${ALBA_CLASSES.textSecondary} break-words`}
            >
              {displayDetail}
            </div>
            <Button
              variant="primary"
              fullWidth
              onClick={() => {
                try {
                  window.sessionStorage.removeItem('alba_chunk_reload_attempted');
                } catch {
                  // Ignore storage access errors
                }
                window.location.reload();
              }}
            >
              Recargar aplicación
            </Button>
          </Card>
        </div>
      );
    }

    if (this.props.variant === 'tab') {
      return <React.Fragment key={this.state.resetNonce}>{this.props.children}</React.Fragment>;
    }

    return this.props.children;
  }
}
