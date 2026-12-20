import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite + React 18. The dev server listens on localhost:5173.
export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
});
