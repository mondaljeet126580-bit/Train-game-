import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'node:path';

const enableHmr = process.env.VITE_HMR === 'true';

const disableWsClientPlugin = {
  name: 'disable-vite-ws-client',
  apply: 'serve' as const,
  enforce: 'pre' as const,
  resolveId(id: string) {
    if (!enableHmr && id === '/@vite/client') return '\0noop-vite-client';
    return null;
  },
  load(id: string) {
    if (id === '\0noop-vite-client') {
      return 'export const createHotContext = () => ({ accept(){}, dispose(){}, invalidate(){}, on(){}, off(){} }); export const injectQuery = (u) => u; export const updateStyle = () => {}; export const removeStyle = () => {};';
    }
    return null;
  },
};

export default defineConfig({
  base: './',
  resolve: {
    alias: {
      '@sim': path.resolve(__dirname, 'src/sim'),
      '@world': path.resolve(__dirname, 'src/world'),
      '@assets': path.resolve(__dirname, 'src/assets'),
      '@render': path.resolve(__dirname, 'src/render'),
      '@player': path.resolve(__dirname, 'src/player'),
      '@audio': path.resolve(__dirname, 'src/audio'),
      '@ui': path.resolve(__dirname, 'src/ui'),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    hmr: enableHmr,
    ws: enableHmr ? undefined : false,
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    strictPort: true,
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 950,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
        },
      },
    },
  },
  plugins: [
    disableWsClientPlugin,
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/icon-192.png', 'icons/icon-512.png'],
      workbox: {
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,png,svg,json,glb}'],
      },
      manifest: {
        name: 'Bharat Rail Sim 3D',
        short_name: 'BharatRail3D',
        description: 'Hyper-realistic mobile-first 3D Indian Railways train simulator.',
        display: 'fullscreen',
        orientation: 'landscape',
        theme_color: '#10151c',
        background_color: '#0c1016',
        icons: [
          { src: './icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: './icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
    }),
  ],
});
