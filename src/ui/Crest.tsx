import type { SiteId } from '../../shared/course';

/**
 * The emblem of each club, drawn for this game: a palm before the rainforest hills and the warm sea for Palmera; beach stones
 * piled up over a cold breaking wave for Cobble Cove; a magnolia in bloom for Magnolia National; the old bridge over the burn for Auldhaven; a heron in the reeds before a coral sun for Heron Lagoon. Flat shapes that read at 40 pixels.
 */
const frond = 'M0 0C3-6 10-8 17-3 11-4 5-2 0 0Z';
const petal = 'M0 1C-9-4-10-15 0-23 10-15 9-4 0 1Z';
const ART = [
  <><circle cx="40" cy="40" r="37" fill="#0f5a50" stroke="#e8b653" strokeWidth="3" />
    <clipPath id="crest-0"><circle cx="40" cy="40" r="32.500" /></clipPath><g clipPath="url(#crest-0)"><path d="M0 0h80v80H0Z" fill="#fbdf9c" /><circle cx="54" cy="34" r="11" fill="#ee8a3c" /><path d="M0 52 14 40 24 45 40 30 53 43 62 38 80 50V60H0Z" fill="#2f8a5b" /><path d="M0 54H80V80H0Z" fill="#16828a" /><path d="M8 61q5-4 10 0t10 0 10 0 10 0 10 0 10 0 10 0M16 68q5-4 10 0t10 0 10 0 10 0 10 0" fill="none" stroke="#c9efe2" strokeWidth="2.200" strokeLinecap="round" />
      <path d="M22 74C27 59 28 45 27 31L31 31C33 46 33 60 31 74Z" fill="#5b3620" /><g fill="#0d4436" transform="translate(29 31)">{[[-20, 1.25], [18, 1.2], [58, 1.05], [-62, 1.05]].map(([a, k]) => <path key={a} d={frond} transform={`rotate(${a}) scale(${k})`} />)}{[[18, 1.2], [-18, 1.25], [58, 1.05], [-62, 1]].map(([a, k]) => <path key={`l${a}`} d={frond} transform={`scale(-1 1) rotate(${a}) scale(${k})`} />)}</g></g></>,
  <><path d="M40 3C52 9 63 11 74 11V40C74 58 60 70 40 77 20 70 6 58 6 40V11C17 11 28 9 40 3Z" fill="#24485c" stroke="#d9d3c0" strokeWidth="3" strokeLinejoin="round" />
    <clipPath id="crest-1"><path d="M40 8C51 13 60 15 69.500 15.500V40C69.500 55 57 66 40 72 23 66 10.500 55 10.500 40V15.500C20 15 29 13 40 8Z" /></clipPath><g clipPath="url(#crest-1)"><path d="M0 0h80v80H0Z" fill="#cfdfe3" /><path d="M0 34C18 30 30 36 48 32S70 30 80 33V80H0Z" fill="#8fb4c0" />
      <ellipse cx="41" cy="55" rx="19" ry="8" fill="#5d6670" /><ellipse cx="38" cy="42.500" rx="14.500" ry="6.500" fill="#a49a88" /><ellipse cx="42" cy="32" rx="10.500" ry="5.200" fill="#47525e" /><ellipse cx="39.500" cy="23.500" rx="7" ry="4.200" fill="#d8cdb6" />
      <path d="M0 62C8 52 18 52 22 60 27 67 36 66 41 60 46 54 55 54 59 60 64 67 73 65 80 58V80H0Z" fill="#2b6d86" /><path d="M2 61C9 53 17 54 21 61 26 68 36 67 41 61 46 55 55 55 59 61 64 67 72 66 79 59" fill="none" stroke="#fff" strokeWidth="3.200" strokeLinecap="round" /></g>
    <path d="M52 22q4-4 7 0 3-4 7 0" fill="none" stroke="#24485c" strokeWidth="2.200" strokeLinecap="round" /></>,
  <><path d="M40 3 66 14 77 40 66 66 40 77 14 66 3 40 14 14Z" fill="#17442c" stroke="#e2bf72" strokeWidth="3" strokeLinejoin="round" />
    <g transform="translate(40 42)"><g fill="#4f9150">{[-118, 118, 180].map((a) => <path key={a} d="M0-8C-7-16-6-26 0-32 6-26 7-16 0-8Z" transform={`rotate(${a})`} />)}</g>
      <g fill="#f6dfe0" stroke="#c98a98" strokeWidth="1.100">{[-72, 72, -144, 144, 0].map((a) => <path key={a} d={petal} transform={`rotate(${a}) scale(1.120)`} />)}</g><g fill="#fffaf2" stroke="#d9a5ae" strokeWidth="1">{[-108, 108, 180, -36, 36].map((a) => <path key={a} d={petal} transform={`rotate(${a}) scale(.74)`} />)}</g>
      <circle r="5.400" fill="#d99a2b" /><g fill="#8a4a2c">{[0, 60, 120, 180, 240, 300].map((a) => <circle key={a} cy="-3" r="1" transform={`rotate(${a})`} />)}</g></g></>,
  <><path d="M40 3H70V44C70 60 57 71 40 77 23 71 10 60 10 44V3Z" fill="#1c2947" stroke="#d8c08a" strokeWidth="3" strokeLinejoin="round" />
    <clipPath id="crest-3"><path d="M14.500 7.500H65.500V44C65.500 57 54.500 67 40 72.500 25.500 67 14.500 57 14.500 44Z" /></clipPath><g clipPath="url(#crest-3)"><path d="M0 0H80V80H0Z" fill="#e9dcb8" /><circle cx="55" cy="22" r="7" fill="#f0a94a" /><path d="M0 40C18 33 34 37 48 34S72 34 80 32V80H0Z" fill="#8a9a4c" /><path d="M0 48C20 43 60 43 80 48V80H0Z" fill="#a9ad5c" />
      <path d="M12 58C22 38 58 38 68 58V64H57C55 50 25 50 23 64H12Z" fill="#6f6a60" /><path d="M12 58C22 38 58 38 68 58L64 59C56 43 24 43 16 59Z" fill="#cfc6b0" /><g stroke="#4a463f" strokeWidth="1.300">{[-58, -36, -13, 13, 36, 58].map((a) => <path key={a} d="M40 49V42.500" transform={`rotate(${a} 40 66)`} />)}</g><path d="M23 64C25 50 55 50 57 64V80H23Z" fill="#2c5c78" /><path d="M24 65q4-3 8 0t8 0 8 0 8 0M20 70q4-3 8 0t8 0 8 0 8 0 8 0" fill="none" stroke="#dfe9ea" strokeWidth="1.700" strokeLinecap="round" /></g>
    <path d="M29 34V12" stroke="#1c2947" strokeWidth="2.200" strokeLinecap="round" /><path d="M29 12 44 16.500 29 21Z" fill="#8f2530" /></>,
  <><path d="M40 3C62 3 74 17 74 38 74 60 60 77 40 77 20 77 6 60 6 38 6 17 18 3 40 3Z" fill="#12464e" stroke="#d99a62" strokeWidth="3" />
    <clipPath id="crest-4"><path d="M40 7.500C59 7.500 69.500 19.500 69.500 38 69.500 57.500 57 72.500 40 72.500 23 72.500 10.500 57.500 10.500 38 10.500 19.500 21 7.500 40 7.500Z" /></clipPath><g clipPath="url(#crest-4)"><path d="M0 0H80V80H0Z" fill="#f9e3bd" /><circle cx="50" cy="35" r="15" fill="#ee7f5c" /><path d="M0 50H80V80H0Z" fill="#2a8088" /><path d="M41 54H62M44 59.500H58" stroke="#f3a583" strokeWidth="2" strokeLinecap="round" />
      <g fill="none" stroke="#12464e" strokeLinecap="round"><path d="M31 67V50M36 67V49" strokeWidth="1.800" /><path d="M41 38C50 33 37 26 42 18" strokeWidth="4" /></g><path d="M44 36C40 48 27 50 13 53 20 42 31 34 44 36Z" fill="#12464e" /><path d="M39.500 17C40 12.500 45.500 12.500 47 15.500L60 17.500 46.500 19.500C43 21.500 39.500 20.500 39.500 17Z" fill="#12464e" /><path d="M41 14.500C36 13 33 14.500 30 17.500 34 17 37 17.500 40 17.500Z" fill="#12464e" />
      <g stroke="#0d3a34" strokeWidth="2.200" strokeLinecap="round" fill="none"><path d="M57 74C58 62 59 54 63 46M62 74C63 64 65 58 70 52M19 74C18 66 16 62 13 58" /></g></g></>,
] as const;
export const Crest = ({ site }: { site: SiteId }) => <svg className="crest" viewBox="0 0 80 80" aria-hidden="true">{ART[site]}</svg>;
