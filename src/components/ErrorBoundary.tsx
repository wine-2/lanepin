import { Component, type ErrorInfo, type ReactNode } from 'react';
import { reportClientError } from '../lib/errorLogger';
import { detectSystemLanguage, getMessages, resolveLanguage } from '../lib/i18n';

interface ErrorBoundaryProps {
  windowName: 'main' | 'overlay' | 'postgame';
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const message =
      error instanceof Error
        ? error.message || error.name
        : typeof error === 'string'
          ? error
          : 'Unexpected rendering error';
    return {
      hasError: true,
      errorMessage: message,
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    reportClientError(
      `ErrorBoundary:${this.props.windowName}`,
      error,
      info.componentStack ? `ComponentStack:${info.componentStack}` : undefined,
    );
  }

  private handleReload = (): void => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const docLang =
      typeof document !== 'undefined' ? document.documentElement.lang : undefined;
    const lang = resolveLanguage(docLang, detectSystemLanguage());
    const m = getMessages(lang);
    const isCompact = this.props.windowName !== 'main';

    return (
      <div
        className={`error-boundary ${isCompact ? 'error-boundary-compact' : ''}`}
        role="alert"
      >
        <div className="error-boundary-card">
          <div className="error-boundary-title">{m.errorTitle}</div>
          {!isCompact && <p className="error-boundary-desc">{m.errorDescription}</p>}
          {this.state.errorMessage && (
            <pre className="error-boundary-detail">{this.state.errorMessage}</pre>
          )}
          <div className="error-boundary-actions">
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={this.handleReload}
            >
              {m.errorReload}
            </button>
          </div>
        </div>
      </div>
    );
  }
}
