import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { loadFonts } from './app/fonts';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/dialog.css';
import './styles/domain.css';

loadFonts();

const container = document.getElementById('root');
if (!container) throw new Error('Falta #root');
createRoot(container).render(<StrictMode><App /></StrictMode>);
