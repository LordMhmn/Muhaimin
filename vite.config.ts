import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const server = `http://localhost:${process.env.PORT ?? 8787}`;
const solo = process.env.VITE_SOLO === '1';

export default defineConfig({
  plugins: [react(), !solo && {
    // The waiting page and what shows it. The mark changes with the page, so browsers fetch the new one.
    name: 'door',
    generateBundle(this: { emitFile(f: { type: 'asset'; fileName: string; source: string }): void }) {
      const page = readFileSync('door/wake.html', 'utf8'), mark = createHash('sha256').update(page).digest('hex').slice(0, 10);
      this.emitFile({ type: 'asset', fileName: 'wake.html', source: page }); this.emitFile({ type: 'asset', fileName: 'sw.js', source: readFileSync('door/sw.js', 'utf8').replace('@@V@@', mark) });
    },
  }, solo && {
    name: 'solo-page',
    enforce: 'post' as const,
    // Fold script, styles and fonts into index.html so the preview is one portable file.
    // Vite fills in its preload lists after this runs; with everything in one file there is nothing to preload.
    generateBundle(_: unknown, bundle: Record<string, { type: string; code?: string; source?: string | Uint8Array }>) {
      const page = bundle['index.html'];
      let html = String(page.source);
      for (const [name, f] of Object.entries(bundle)) {
        if (name.endsWith('.js')) {
          html = html.replace(new RegExp(`<script[^>]*${name}[^>]*></script>`), '').replace('</body>', () => `<script type="module">${f.code!.replaceAll(/__VITE_PRELOAD__\w*/g, '[]').replaceAll('</script', '<\\/script')}</script></body>`);
        } else if (name.endsWith('.css')) html = html.replace(new RegExp(`<link[^>]*${name}[^>]*>`), () => `<style>${f.source}</style>`);
        if (name !== 'index.html') delete bundle[name];
      }
      page.source = html;
    },
    transformIndexHtml: (html: string) => html.replace(/<title>.*<\/title>/, `<title>Concede (solo preview)</title>
    <meta name="claude:search" content="A playable first-person 3D golf driving range on a tropical coast. Pull back and swipe to swing with a mouse or finger, choose from thirteen clubs and aim at greens from 25 to 300 metres. Solo golf simulator game preview; also known as a golf practice or swing game.">`),
  }],
  server: { host: true, proxy: { '/ws': { target: server, ws: true }, '/api': server, '/health': server } },
  build: {
    assetsInlineLimit: solo ? 1e6 : 4096,
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rolldownOptions: solo ? { output: { codeSplitting: false } } : { output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three/ }] } } },
  },
  // Some checks walk every metre of three courses: slow on a busy machine, not broken.
  test: { testTimeout: 30000 },
} as Parameters<typeof defineConfig>[0]);
