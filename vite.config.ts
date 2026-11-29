import { defineConfig, Plugin } from 'vite';
import { fileURLToPath } from 'node:url';

// ARTIFACT=1 -> build ringan untuk pratinjau di claude.ai: three.js dari CDN (import map), font dari Google Fonts.
const artifact = process.env.ARTIFACT === '1';
const THREE_VER = '0.170.0';

const artifactHtml = (): Plugin => ({
  name: 'artifact-html',
  transformIndexHtml(html) {
    const importmap = `<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@${THREE_VER}/build/three.module.js","three/examples/jsm/":"https://cdn.jsdelivr.net/npm/three@${THREE_VER}/examples/jsm/"}}</script>`;
    const font = `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bangers&family=Fredoka:wght@400;500;600;700&display=swap">`;
    return html.replace('</title>', `</title>\n${font}\n${importmap}`);
  },
});

export default defineConfig({
  base: './',            // aman di-deploy di root domain maupun subfolder hosting
  plugins: artifact ? [artifactHtml()] : [],
  resolve: artifact ? { alias: [{ find: /^\.\/fonts\/fonts\.css$/, replacement: fileURLToPath(new URL('./src/empty.css', import.meta.url)) }] } : {},
  build: {
    target: 'es2020', assetsInlineLimit: 0, chunkSizeWarningLimit: 900,
    minify: 'terser', terserOptions: { ecma: 2020, toplevel: true, compress: { passes: 3, pure_getters: true }, format: { comments: false } },
    outDir: artifact ? 'dist-artifact' : 'dist',
    copyPublicDir: !artifact,
    rollupOptions: artifact ? { external: [/^three/] } : {},
  },
  server: { host: '127.0.0.1' }, // dev server hanya lokal (jangan diekspos ke jaringan)
});
