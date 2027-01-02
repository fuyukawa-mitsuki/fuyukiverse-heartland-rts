import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const appBuild = Number(process.env.APP_VERSION_CODE || '18') || 18;
const appVersion = process.env.APP_VERSION_NAME || `1.2.${appBuild}`;
const appBuildDate = process.env.APP_BUILD_DATE || new Date().toISOString().slice(0, 10);

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __APP_BUILD__: JSON.stringify(appBuild),
    __APP_BUILD_DATE__: JSON.stringify(appBuildDate),
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/') || id.includes('node_modules/scheduler/')) {
            return 'react-vendor';
          }
          if (id.includes('node_modules/pixi.js') || id.includes('node_modules/@pixi/')) {
            return 'pixi-vendor';
          }
          if (id.includes('node_modules/@capacitor/')) {
            return 'capacitor-vendor';
          }
          if (id.includes('generatedProvinces.json') || id.includes('bakedGeoPaths.json') || id.includes('src/data/worldMap.ts')) {
            return 'world-data';
          }
          if (id.includes('src/engine/strategic/') || id.includes('src/data/events.ts')) {
            return 'strategic-engine';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    host: '127.0.0.1',
  },
  preview: {
    port: 5173,
    host: '127.0.0.1',
  },
});
