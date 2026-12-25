// También se ejecuta cuando npm omite prebuild o predev.
import './guardar.mjs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  publicDir: false,
  envDir: '.vacio',
  resolve: { dedupe: ['react', 'react-dom'] },
});
