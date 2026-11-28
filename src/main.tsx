import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/oswald/500.css';
import '@fontsource/oswald/600.css';
import '@fontsource/oswald/700.css';
import '@fontsource-variable/inter';
import './styles.css';
import { App } from './App';
import { ApplyPage } from './apply/ApplyPage';

// Public membership application: /apply/<token> (no sign-in). /apply/preview is for officers.
const applyToken = location.pathname.match(/^\/apply\/([\w-]+)\/?$/)?.[1] ?? null;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {applyToken ? <ApplyPage token={applyToken} /> : <App />}
  </StrictMode>,
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js');
}
