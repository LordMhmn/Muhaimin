import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700-italic.css';
import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/marcellus/latin-400.css';
import '@fontsource/caveat/latin-600.css';
import './styles.css';
import './look.css';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { keepDoor } from './net/door';

createRoot(document.getElementById('root')!).render(<App />);
keepDoor();
