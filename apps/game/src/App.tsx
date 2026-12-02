import { Tutorial } from './components/Tutorial';
import { EarthScreen } from './screens/Earth';
import { Play } from './screens/Play';
import { Result } from './screens/Result';
import { Setup } from './screens/Setup';
import { S, useSession } from './session';

export function App() {
  const version = useSession();
  return (
    <>
      {S.screen === 'play' ? (
        <Play version={version} />
      ) : S.screen === 'result' ? (
        <Result />
      ) : S.screen === 'earth' ? (
        <EarthScreen version={version} />
      ) : (
        <Setup />
      )}
      <Tutorial />
    </>
  );
}
