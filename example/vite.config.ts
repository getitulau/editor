// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Vite serves the example site in development (`npm run dev`) and builds it as static files
 * into example/dist (`npm run build:site`), with relative URLs so it works from any path, such as GitHub Pages.
 */
import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  server: {port: 5173},
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true,
    rolldownOptions: {
      // The HarfBuzz loader imports this module only when it runs in Node.
      external: ['module'],
      output: {
        codeSplitting: {
          groups: [{name: 'react-aria', test: /\/node_modules\/react-aria-components\//}],
        },
      },
    },
  },
});
