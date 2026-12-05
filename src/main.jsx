import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { bootstrapRemoteConfig } from './services/remoteConfig.js'

const bootstrap = async () => {
  // Config must be applied before App is imported (modules read it at load time),
  // but a slow Supabase can no longer hold the page hostage: see remoteConfig.js.
  await bootstrapRemoteConfig();

  const { default: App } = await import('./App.jsx');
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
};

bootstrap();
