import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/esp32': {
        target: 'http://10.85.209.175',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/esp32/, ''),
        bypass(req, _res, options) {
          const headerOrigin = req.headers['x-esp32-origin']
          const origin = Array.isArray(headerOrigin)
            ? headerOrigin[0]
            : headerOrigin
          if (origin && /^https?:\/\/[^/\s]+$/i.test(origin.trim())) {
            options.target = origin.trim()
          } else {
            options.target = 'http://10.85.209.175'
          }
        },
      },
    },
  },
  preview: {
    proxy: {
      '/esp32': {
        target: 'http://10.85.209.175',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/esp32/, ''),
        bypass(req, _res, options) {
          const headerOrigin = req.headers['x-esp32-origin']
          const origin = Array.isArray(headerOrigin)
            ? headerOrigin[0]
            : headerOrigin
          if (origin && /^https?:\/\/[^/\s]+$/i.test(origin.trim())) {
            options.target = origin.trim()
          } else {
            options.target = 'http://10.85.209.175'
          }
        },
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/recharts') || id.includes('node_modules/d3-') || id.includes('node_modules/victory-vendor')) {
            return 'charts'
          }
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/') || id.includes('node_modules/scheduler/')) {
            return 'react-vendor'
          }
        },
      },
    },
  },
})
