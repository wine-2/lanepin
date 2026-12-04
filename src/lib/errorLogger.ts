import { api } from './tauriBridge';

let globalHandlersInstalled = false;

function getWindowLabel(): string {
  if (typeof window === 'undefined') return 'unknown';
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('window') || 'main';
  } catch {
    return 'main';
  }
}

function formatErrorValue(err: unknown): string {
  if (err instanceof Error) {
    const base = `${err.name}: ${err.message}`;
    if (err.stack) {
      return `${base}\n${err.stack}`;
    }
    return base;
  }
  if (typeof err === 'string') return err;
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

export function reportClientError(context: string, err: unknown, extra?: string): void {
  const win = getWindowLabel();
  const detail = formatErrorValue(err);
  const parts = [`[window=${win}] [${context}] ${detail}`];
  if (extra && extra.trim().length > 0) {
    parts.push(extra.trim());
  }
  void api.logClientError(parts.join('\n'));
}

export function installGlobalErrorHandlers(): void {
  if (typeof window === 'undefined' || globalHandlersInstalled) return;
  globalHandlersInstalled = true;

  window.addEventListener('error', (event: ErrorEvent) => {
    const location = event.filename
      ? `${event.filename}:${event.lineno ?? 0}:${event.colno ?? 0}`
      : 'unknown';
    reportClientError(
      'window.onerror',
      event.error ?? event.message ?? 'Unknown window error',
      `at ${location}`,
    );
  });

  window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
    reportClientError('unhandledrejection', event.reason ?? 'Unhandled promise rejection');
  });
}
