import { ErrorBoundary } from './components/ErrorBoundary';
import { MainWindow } from './windows/MainWindow';
import { OverlayWindow } from './windows/OverlayWindow';
import { PostGameWindow } from './windows/PostGameWindow';

export function App() {
  const params = new URLSearchParams(window.location.search);
  const windowType = params.get('window');

  if (windowType === 'overlay') {
    return (
      <ErrorBoundary windowName="overlay">
        <OverlayWindow />
      </ErrorBoundary>
    );
  }
  if (windowType === 'postgame') {
    return (
      <ErrorBoundary windowName="postgame">
        <PostGameWindow />
      </ErrorBoundary>
    );
  }
  return (
    <ErrorBoundary windowName="main">
      <MainWindow />
    </ErrorBoundary>
  );
}
