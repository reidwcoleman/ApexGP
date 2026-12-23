import { defineConfig } from 'vite'
export default defineConfig({ root: new URL('../../', import.meta.url).pathname, server: { port: 5297, strictPort: true, hmr: false, fs: { strict: false }, watch: { ignored: ['**/assets-src/**', '**/public/**'] } }, optimizeDeps: { entries: ['trailbrake.html'] }, cacheDir: '/tmp/vite-tb' })
