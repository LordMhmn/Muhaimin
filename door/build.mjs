/** Makes the front door: the waiting page as a site of its own, on a host that never sleeps, leading to the game. Usage: node door/build.mjs https://address-of-the-game out-folder */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const [, , home, out = 'door-dist'] = process.argv; if (!/^https?:\/\/[^/]+$/.test(home ?? '')) throw new Error('Give the address of the game, without a slash at the end.');
const page = readFileSync(new URL('./wake.html', import.meta.url), 'utf8'), made = page.replace("const HOME = '';", `const HOME = '${home}';`); if (made === page) throw new Error('The page has no HOME to fill in.');
mkdirSync(out, { recursive: true }); writeFileSync(`${out}/index.html`, made);
