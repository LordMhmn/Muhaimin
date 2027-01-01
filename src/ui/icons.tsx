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
/** Somebody in the air over the ground they left. */
export const Leap = () => <P d="M13.500 5.200a1.700 1.700 0 1 0 0-3.400 1.700 1.700 0 0 0 0 3.400ZM12.500 7.500 10.500 12l3.500 1.500-1 4M12.500 7.500l3.200 1.700 2.800-2M12.500 7.500 8.500 8.200 6.500 11M10.500 12 7.500 14.500 4.500 13.500M7 21.500h10" />;
export const Person = () => <P d="M12 9.500a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM6.500 20.500c0-4.500 2-8 5.500-8s5.500 3.500 5.500 8" />;
export const Close = () => <P d="M6 6l12 12M18 6 6 18" />;
export const Link = () => <P d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1" />;
export const People = () => <P d="M9 11a3.200 3.200 0 1 0 0-6.400A3.200 3.200 0 0 0 9 11ZM3 19.500c.4-3.300 2.800-5 6-5s5.600 1.700 6 5M16 5a3 3 0 0 1 0 5.800M18 14.800c1.800.7 2.800 2.300 3 4.700" />;
export const Chair = () => <P d="M7 11V5.500h10V11M5 10.500v5h14v-5M7 15.500V19.500M17 15.500V19.500M7 13h10" />;
export const Cart = () => <P d="M3.500 17V8h9l3 5.500h5V17M6 8V4.500h9M7 19.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM17 19.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM9 17.500h6" />;
export const Plus = () => <P d="M12 5v14M5 12h14" />;
export const Minus = () => <P d="M5 12h14" />;
export const Save = () => <P d="M12 4v11M7 10.500 12 15.500l5-5M5 20h14" />;
export const Check = () => <P d="m5 12.500 4.500 4.500L19 7.500" />;
export const Flag = () => <P d="M7 21V3.500l10 4-10 4" />;
/** A thing left off. */
export const None = () => <P d="M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM6.500 6.500l11 11" />;
export const Coin = () => <P d="M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17ZM12 16.500a4.500 4.500 0 1 0 0-9 4.500 4.500 0 0 0 0 9Z" />;
export const Goal = () => <P d="M7 4h10v5a5 5 0 0 1-10 0ZM7 5.500H3.500C3.500 9 5 10.500 7.500 11M17 5.500h3.500C20.500 9 19 10.500 16.500 11M12 14v4M8 20.500h8M9.500 18h5" />;
export const Loft = () => <P d="M3 20h18M4 17C8 8 13 5 20 5M16.500 2.500 20 5l-2.500 3.500" />;
export const Curve = () => <P d="M6 21C4 14 7 7 17 5M12.500 3.500 17.500 5l-2 4.800" />;
export const Rehearse = () => <P d="M5 5c1 8 5 13 13 13M18 18l-3.500-3M18 18l-3.500 3M17 8.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />;
export const Book = () => <P d="M6 6.500h12V20H6ZM8.500 4v4M12 4v4M15.500 4v4M9 12.500h6M9 16h4" />;
export const Scope = () => <P d="M12 18.500a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13ZM12 3v4.500M12 16.500V21M3 12h4.500M16.500 12H21" />;
export const Star = () => <P d="m12 3.500 2.600 5.400 5.900.800-4.300 4.100 1.100 5.900L12 16.800 6.700 19.700l1.100-5.900L3.500 9.700l5.900-.800Z" />;
export const MapPin = () => <P d="M12 21s6.500-6.200 6.500-11.300a6.500 6.500 0 0 0-13 0C5.500 14.800 12 21 12 21ZM12 12a2.400 2.400 0 1 0 0-4.800 2.400 2.400 0 0 0 0 4.800Z" />;
export const Quad = () => <P d="M9.500 10.500h5v4h-5zM9.500 10.500 6 7.500M14.500 10.500 18 7.500M9.500 14.500 6 17.500M14.500 14.500 18 17.500M3 7.500h6M15 7.500h6M3 17.500h6M15 17.500h6" />;
export const Eye = () => <P d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />;
export const Smile = () => <P d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8 14c1 2 2.400 3 4 3s3-1 4-3M9 9.500v.500M15 9.500v.500" />;
export const Sad = () => <P d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8.500 16.500c1-1.400 2.200-2 3.500-2s2.500.600 3.500 2M9 9.500v.500M15 9.500v.500" />;
export const Clap = () => <P d="m7 13 5.500-6.500M9.500 15.500l6-7M12.500 17.500l5-6M7 13c-1.500 3.500 1 7.500 5 7.500 4.500 0 6.500-4 5.500-9M6 7 4.500 5.500M10 4.500V2.500M3.500 11H1.500" />;
export const Cheer = () => <P d="M12 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5ZM4.500 3l3.500 8.500h8L19.500 3M9.500 11.500V16L7 21M14.500 11.500V16l2.500 5" />;
export const Crash = () => <P d="m4 3.500 9.500 11.500M13.500 15l3.500 1M3 20.500h18M8 17.500 6 15M19.500 17.500l1.500-2.500M14 18.500V17" />;
export const Note = () => <P d="M9 18V5.500l10-2V16M9 18a2.750 2.750 0 1 1-5.500 0A2.750 2.750 0 0 1 9 18ZM19 16a2.750 2.750 0 1 1-5.500 0A2.750 2.750 0 0 1 19 16Z" />;
export const Shuffle = () => <P d="M3 7h3.500c5 0 5.500 10 10.500 10h4M3 17h3.500c1.700 0 2.900-1.200 3.900-2.800M13.600 9.800C14.600 8.200 15.500 7 17 7h4M18.500 4.500 21 7l-2.500 2.500M18.500 14.500 21 17l-2.500 2.500" />;
export const Hanger = () => <P d="M9.500 7.500a2.500 2.500 0 1 1 3.700 2.200c-.800.400-1.200.900-1.200 1.800L3 17.500c-.900.700-.500 2 .700 2h16.600c1.200 0 1.600-1.300.700-2l-9-6" />;
export const Hurry = () => <P d="m4 6 7.500 6L4 18ZM12.500 6l7.500 6-7.500 6Z" />;
export const Bag = () => <P d="M8 9.500h8l-.800 11H8.800ZM9.500 9.500V5l-3-1.500M12 9.500V4l2.500-1.500M14.500 9.500V6.500l3-.500M10.500 14.500h3" />;
export const Shopping = () => <P d="M5 8.500h14l-1 12H6ZM8.500 11V7a3.500 3.500 0 0 1 7 0v4" />;
/** A cup on its foot, for the tournaments. */
export const Bell = () => <P d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15ZM10 20.500h4M12 5V3.500" />;
export const Trophy = () => <P d="M8 4h8v4.500a4 4 0 0 1-8 0ZM8 5.500H5a3 3 0 0 0 3 4M16 5.500h3a3 3 0 0 1-3 4M12 12.500V17M9 20h6M10 17h4" />;
export const Crown = () => <P d="M4 17.500 3 7.500l5 4 4-6.500 4 6.500 5-4-1 10ZM4 20.500h16" />;
export const Turn = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 13.500c0 3-3.600 5-8 5s-8-2-8-5s3.600-5 8-5h4.500M13.500 5.500l3.200 3l-3.200 3" /></svg>;
export const MapIcon = () => <P d="M9 4 3.500 6.500v13.500L9 17.500l6 2.500 5.500-2.500V4L15 6.500ZM9 4v13.500M15 6.500V20" />;
export const Bars = () => <P d="M4.500 7h15M4.500 12h15M4.500 17h15" />;
export const Card = () => <P d="M4 5h16v14H4ZM4 10h16M9.300 5v14M14.700 5v14" />;
export const Camera = () => <P d="M4 8h3.500l1.500-2.500h6L16.500 8H20v11H4ZM12 16.500a3.200 3.200 0 1 0 0-6.400 3.200 3.200 0 0 0 0 6.400Z" />;
