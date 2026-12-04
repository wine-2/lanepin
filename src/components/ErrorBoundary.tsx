import { Component, type ErrorInfo, type ReactNode } from 'react';
import { reportClientError } from '../lib/errorLogger';
import { detectSystemLanguage } from '../lib/i18n';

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

    const isJa = detectSystemLanguage() === 'ja';
    const isCompact = this.props.windowName !== 'main';

    const title = isJa ? '画面の表示中にエラーが発生しました' : 'Something went wrong';
    const description = isJa
      ? '予期しないエラーを検出しました。エラー内容は lanepin.log に記録されます。'
      : 'An unexpected error occurred. Details have been recorded to lanepin.log.';
    const reloadLabel = isJa ? '再読み込み' : 'Reload';

    return (
      <div
        className={`error-boundary ${isCompact ? 'error-boundary-compact' : ''}`}
        role="alert"
      >
        <div className="error-boundary-card">
          <div className="error-boundary-title">{title}</div>
          {!isCompact && <p className="error-boundary-desc">{description}</p>}
          {this.state.errorMessage && (
            <pre className="error-boundary-detail">{this.state.errorMessage}</pre>
          )}
          <div className="error-boundary-actions">
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={this.handleReload}
            >
              {reloadLabel}
            </button>
          </div>
        </div>
      </div>
    );
  }
}
