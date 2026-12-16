import { createRoot } from 'react-dom/client';
import './styles.css';
import App from './App.jsx';
import { S, boot } from './store.js';
import { applyBackground, applyMotion } from './lib/backgrounds.js';
import { installBob } from './lib/bob.js';

/* the last background used in this browser, until the account's own setting arrives */
applyBackground(S.bg);
applyMotion(S.motion);
installBob();
createRoot(document.getElementById('root')).render(<App />);
boot();
