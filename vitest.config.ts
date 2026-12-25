import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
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
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
