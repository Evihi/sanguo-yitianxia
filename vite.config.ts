import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => ({
  base: mode === 'pages' ? '/sanguo-yitianxia/' : './',
  server: {
    host: '127.0.0.1',
    watch: { ignored: ['**/.browser-*/**', '**/.pnpm-store/**'] }
  }
}));
