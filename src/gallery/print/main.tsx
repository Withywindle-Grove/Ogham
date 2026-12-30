// The print trial's entry (gallery-print.html). See PrintTrial.tsx.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../../ui/fonts.css';
import '../../ui/tokens.css';
import '../../ui/base.css';
import '../../ui/buttons.css';
import { PrintTrial } from './PrintTrial.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PrintTrial />
  </StrictMode>,
);
