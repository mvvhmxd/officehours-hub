import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Ports are configurable so e2e runs and evidence capture can use their own server + database.
const apiPort = process.env.API_PORT ?? '3001';
const webPort = Number(process.env.WEB_PORT ?? 5173);

export default defineConfig({
  plugins: [react()],
  server: { port: webPort, strictPort: true, proxy: { '/api': `http://localhost:${apiPort}` } },
});
