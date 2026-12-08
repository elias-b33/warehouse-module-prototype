import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Override with BYGGKMA_API_URL when the backend runs on another port,
// e.g. BYGGKMA_API_URL=http://localhost:5056 npm run dev -- --port 5174
const apiTarget = process.env.BYGGKMA_API_URL ?? 'http://localhost:5055'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true,
      },
      '/health': {
        target: apiTarget,
        changeOrigin: true,
      },
    },
  },
})
