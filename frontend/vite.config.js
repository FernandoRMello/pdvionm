import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite configuration for the PDV front‑end. During development it serves
// the application on http://localhost:5173 and proxies API requests to
// the backend running on port 4000. The proxy helps avoid CORS issues.

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true
      }
    }
  }
});