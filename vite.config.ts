import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const server = `http://localhost:${process.env.PORT ?? 8787}`;

export default defineConfig({
  plugins: [react(), process.env.VITE_SOLO === '1' && {
    name: 'solo-page',
    transformIndexHtml: (html: string) => html.replace(/<title>.*<\/title>/, `<title>Palmera driving range (solo preview)</title>
    <meta name="claude:search" content="A playable first-person 3D golf driving range on a tropical coast. Pull back and swipe to swing with a mouse or finger, choose from twelve clubs and aim at greens from 25 to 300 metres. Solo golf simulator game preview; also known as a golf practice or swing game.">`),
  }],
  server: { host: true, proxy: { '/ws': { target: server, ws: true }, '/health': server } },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three/ }] } } },
  },
});
