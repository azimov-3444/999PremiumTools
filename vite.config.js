import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    // Only scan the real app entry so stray HTML files in repo root don't break dep scanning
    entries: ['index.html'],
  },
  build: {
    target: 'es2020',
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          motion: ['gsap', '@gsap/react'],
          icons: ['lucide-react'],
        },
      },
    },
  },
});
