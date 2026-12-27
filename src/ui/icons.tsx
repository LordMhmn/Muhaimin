const P = ({ d, fill }: { d: string; fill?: boolean }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill={fill ? 'currentColor' : 'none'} stroke={fill ? 'none' : 'currentColor'} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);
export const Left = () => <P d="M14.5 5.5 8 12l6.5 6.5" />;
export const Right = () => <P d="M9.5 5.5 16 12l-6.5 6.5" />;
export const Gear = () => <P d="M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5" />;
export const Exit = () => <P d="M14 4H6v16h8M11 12h9M16.5 8.5 20 12l-3.5 3.5" />;
export const Ball = () => <P d="M12 15.500a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM5 19.500h14M10.500 9h.01M13 8.500h.01M12 11h.01" />;
export const Step = () => <P d="M10 6 4 12l6 6M4.500 12H14a5 5 0 0 1 5 5v1" />;
export const Target = () => <P d="M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM12 12h.01M12 2.500v4M12 17.500v4M2.500 12h4M17.500 12h4" />;
export const Jump = () => <P d="M12 16V4.500M6.500 10 12 4.500l5.500 5.500M6 20h12" />;
export const Person = () => <P d="M12 9.500a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM6.500 20.500c0-4.500 2-8 5.500-8s5.500 3.500 5.500 8" />;
export const Close = () => <P d="M6 6l12 12M18 6 6 18" />;
export const Link = () => <P d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1" />;
export const People = () => <P d="M9 11a3.200 3.200 0 1 0 0-6.400A3.200 3.200 0 0 0 9 11ZM3 19.500c.4-3.300 2.800-5 6-5s5.600 1.700 6 5M16 5a3 3 0 0 1 0 5.800M18 14.800c1.800.7 2.800 2.300 3 4.700" />;
export const Cart = () => <P d="M3.500 17V8h9l3 5.500h5V17M6 8V4.500h9M7 19.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM17 19.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM9 17.500h6" />;
export const Plus = () => <P d="M12 5v14M5 12h14" />;
export const Minus = () => <P d="M5 12h14" />;
export const Save = () => <P d="M12 4v11M7 10.500 12 15.500l5-5M5 20h14" />;
export const Check = () => <P d="m5 12.500 4.500 4.500L19 7.500" />;
export const Flag = () => <P d="M7 21V3.500l10 4-10 4" />;
export const Curve = () => <P d="M6 21C4 14 7 7 17 5M12.500 3.500 17.500 5l-2 4.800" />;
export const Rehearse = () => <P d="M5 5c1 8 5 13 13 13M18 18l-3.500-3M18 18l-3.500 3M17 8.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />;
export const Book = () => <P d="M6 6.500h12V20H6ZM8.500 4v4M12 4v4M15.500 4v4M9 12.500h6M9 16h4" />;
export const Scope = () => <P d="M12 18.500a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13ZM12 3v4.500M12 16.500V21M3 12h4.500M16.500 12H21" />;
export const Eye = () => <P d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />;
