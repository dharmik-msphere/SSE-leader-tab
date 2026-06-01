import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Proxy backend paths to the Express server on :4000 so the browser stays
// same-origin (no CORS, and Step 3's same-origin BroadcastChannel works).
// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/send': 'http://localhost:4000',
      '/notifications': 'http://localhost:4000',
      '/events': 'http://localhost:4000',
    },
  },
})
