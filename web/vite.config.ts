import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// APP_BASE is the path the app is served from: "/app/" while the legacy site
// still owns the root of lilasi.eu, "/" after the cutover.
export default defineConfig({
  base: process.env.APP_BASE ?? '/',
  plugins: [react()],
  server: { port: 5173, strictPort: true },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
})
