import { useSyncExternalStore } from 'react';

/** Fingers, or a small window: the menu then shows one thing at a time, with bigger buttons. */
const snug = matchMedia('(pointer: coarse), (max-width: 900px), (max-height: 480px)');
const watch = (f: () => void) => { snug.addEventListener('change', f); return () => snug.removeEventListener('change', f); };
export const useSnug = () => useSyncExternalStore(watch, () => snug.matches);
