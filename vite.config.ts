import { defineConfig } from 'vite'
import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'

const vendorChunkGroups = [
  {
    name: 'recharts-vendor',
    includes: ['recharts'],
  },
  {
    name: 'd3-vendor',
    includes: ['d3-'],
  },
  {
    name: 'qr-vendor',
    includes: ['jsqr', 'qrcode'],
  },
  {
    name: 'motion-vendor',
    includes: ['motion', 'framer-motion'],
  },
  {
    name: 'form-vendor',
    includes: ['react-hook-form', 'react-day-picker', 'date-fns'],
  },
  {
    name: 'router-vendor',
    includes: ['react-router'],
  },
  {
    name: 'radix-vendor',
    includes: ['@radix-ui'],
  },
]

const resolveManualChunk = (id: string) => {
  if (!id.includes('node_modules')) {
    return undefined
  }

  const normalizedId = id.replace(/\\/g, '/')

  for (const group of vendorChunkGroups) {
    if (group.includes.some((token) => normalizedId.includes(`/node_modules/${token}`) || normalizedId.includes(token))) {
      return group.name
    }
  }

  return undefined
}

export default defineConfig({
  plugins: [
    // The React and Tailwind plugins are both required for Make, even if
    // Tailwind is not being actively used – do not remove them
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      // Alias @ to the src directory
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    host: true,
    port: 5173,
  },
  preview: {
    host: true,
    port: 4173,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: resolveManualChunk,
      },
    },
  },

  // File types to support raw imports. Never add .css, .tsx, or .ts files to this.
  assetsInclude: ['**/*.svg', '**/*.csv'],
})
