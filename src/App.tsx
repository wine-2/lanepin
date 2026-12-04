import { MainWindow } from './windows/MainWindow';
import { OverlayWindow } from './windows/OverlayWindow';
import { PostGameWindow } from './windows/PostGameWindow';

export function App() {
  const params = new URLSearchParams(window.location.search);
  const windowType = params.get('window');

  if (windowType === 'overlay') {
    return <OverlayWindow />;
  }
  if (windowType === 'postgame') {
    return <PostGameWindow />;
  }
  return <MainWindow />;
}
