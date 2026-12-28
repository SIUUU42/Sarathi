import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The browser calls /api on this server, and Vite passes it to the backend.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:3000' } },
});
