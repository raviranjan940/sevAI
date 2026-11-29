import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/figtree';
import '@fontsource-variable/jetbrains-mono';
import './styles/tokens.css';
import './styles/global.css';
import './styles/layout.css';
import './styles/pages.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import { AppProvider } from './context/AppContext';
import { CLERK, loadAuthMode } from './lib/authMode';
import { ClerkBridge, ClerkRoot } from './lib/clerk';

async function boot() {
  // Ask the server which login to use before the first render.
  await loadAuthMode();
  const app = (
    <AppProvider>
      {CLERK && <ClerkBridge />}
      <App />
    </AppProvider>
  );
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <BrowserRouter>{CLERK ? <ClerkRoot>{app}</ClerkRoot> : app}</BrowserRouter>
    </StrictMode>,
  );
}

boot();
