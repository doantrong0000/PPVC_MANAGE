import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/* dev: the React app on :5173, API and sign-in proxied to the Node server on :3001 */
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:3001', changeOrigin: false },
      '/auth': { target: 'http://localhost:3001', changeOrigin: false },
    },
  },
});
