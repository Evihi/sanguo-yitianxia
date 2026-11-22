import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    host: '127.0.0.1',
    watch: { ignored: ['**/.browser-profile/**', '**/.browser-cdp/**', '**/.browser-direct/**', '**/.pnpm-store/**'] }
  }
});
