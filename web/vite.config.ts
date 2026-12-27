import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * The preview proxy exists only so `vite preview` can drive the real api/
 * handlers locally. Production is served by Vercel, where /api is native.
 */
export default defineConfig({
  plugins: [react()],
  preview: {
    proxy: {
      '/api': {
        target: process.env.QE_API_ORIGIN ?? 'http://localhost:4331',
        changeOrigin: false,
      },
    },
  },
});
