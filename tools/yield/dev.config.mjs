import { defineConfig } from 'vite'
export default defineConfig({ root: new URL('../../', import.meta.url).pathname, server: { port: 5299, strictPort: true, hmr: false, fs: { strict: false }, watch: { ignored: ['**/assets-src/**', '**/public/**'] } }, worker: { format: 'es' }, optimizeDeps: { entries: ['yieldpoint.html'] }, cacheDir: '/tmp/vite-yield' })
