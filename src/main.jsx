import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { bootstrapRemoteConfig, prepareSeasonControl } from './services/remoteConfig.js'
import { initBackgroundAudio } from './services/backgroundAudio.js'
import { EntryScreen, entryScreenWanted } from './components/entry-screen'

const bootstrap = async () => {
  const root = createRoot(document.getElementById('root'));
  // The entry screen needs nothing but its own code, so it shows at once while the rest loads.
  const showEntry = entryScreenWanted();
  const render = (App) =>
    root.render(
      <StrictMode>
        {App ? <App /> : null}
        {showEntry ? <EntryScreen /> : null}
      </StrictMode>,
    );
  render(null);

  // Config must be applied before App is imported (modules read it at load time),
  // but a slow Supabase can no longer hold the page hostage: see remoteConfig.js.
  const applySeasons = prepareSeasonControl(); // requested now, applied after the config override below
  await bootstrapRemoteConfig();
  await applySeasons();
  initBackgroundAudio(); // needs the remote AUDIO settings; a tap on the entry screen may already have happened

  const { default: App } = await import('./App.jsx');
  render(App);
};

bootstrap();
