import { fileURLToPath, URL } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';

/**
 * Content-Security-Policy lewat <meta>, agar berlaku di hosting mana pun.
 * Script hanya dari origin sendiri; gambar & request API boleh ke origin backend (VITE_API_URL).
 * Catatan: frame-ancestors tidak berlaku lewat <meta>; atur header X-Frame-Options di web server produksi.
 */
function contentSecurityPolicy(apiUrl, isDev) {
  const apiOrigin = /^https?:\/\//.test(apiUrl || '') ? new URL(apiUrl).origin : '';
  const policy = {
    'default-src': ["'self'"],
    'script-src': ["'self'"],
    'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
    'font-src': ["'self'", 'https://fonts.gstatic.com'],
    'img-src': ["'self'", 'data:', 'blob:', apiOrigin],
    'connect-src': ["'self'", apiOrigin, isDev && 'ws://localhost:*'],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
  };
  const content = Object.entries(policy)
    .map(([key, values]) => [key, ...values.filter(Boolean)].join(' '))
    .join('; ');
  return {
    name: 'content-security-policy',
    transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content }, injectTo: 'head-prepend' }],
  };
}

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    plugins: [vue(), contentSecurityPolicy(env.VITE_API_URL, command === 'serve')],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        '/api': 'http://localhost:3000',
        '/uploads': 'http://localhost:3000',
      },
    },
  };
});
