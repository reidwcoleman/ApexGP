// builds this one page, to check what the site will ship: node_modules/.bin/vite build -c tools/yield/build.config.mjs
import { defineConfig } from 'vite'
export default defineConfig({ root: new URL('../../', import.meta.url).pathname, base: './', build: { target: 'es2022', outDir: '/tmp/yield-dist', emptyOutDir: true, chunkSizeWarningLimit: 3000, rollupOptions: { input: 'yieldpoint.html' } } })
