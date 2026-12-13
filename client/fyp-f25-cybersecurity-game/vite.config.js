import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  build: {
    // The largest chunks are game engines loaded only on their own routes
    // (Phaser + Enable3D on /play, three.js for /play and legacy missions).
    // The entry chunk (React, router, Firebase) stays well under this.
    chunkSizeWarningLimit: 1600,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{js,jsx}'],
  },
})
