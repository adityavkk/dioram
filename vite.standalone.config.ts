import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    target: 'es2022',
    lib: {
      entry: resolve(__dirname, 'src/integrations/standalone.ts'),
      name: 'Dioram',
      formats: ['iife'],
      fileName: () => 'dioram.standalone.js',
    },
  },
});
