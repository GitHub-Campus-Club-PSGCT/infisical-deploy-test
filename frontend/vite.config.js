import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `base` is the URL prefix the app is served under, e.g. "/infisical-test/".
// It comes from the BASE_PATH build arg in the Dockerfile. It is NOT a secret
// and it is the ONLY build-time setting. Everything else (the API URL) is
// read at runtime from config.js, so one image works everywhere.
//
// We deliberately do not use any VITE_* variables: anything in them is baked
// into the public JavaScript bundle where anyone can read it.
let base = process.env.BASE_PATH || '/infisical-test/';
if (!base.startsWith('/')) base = `/${base}`;
if (!base.endsWith('/')) base = `${base}/`;

export default defineConfig({
  base,
  plugins: [react()],
});
