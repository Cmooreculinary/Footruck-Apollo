import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': path.resolve(__dirname, 'src') }
  },
  build: {
    // jsPDF can turn web pages and SVG into PDFs with these. We draw our PDFs ourselves, so they stay out of the build.
    rollupOptions: { external: ['html2canvas', 'canvg', 'dompurify'] },
    // Older phones too: an iPhone 6s or 7 stops at iOS 15.
    target: ['chrome87', 'edge88', 'firefox78', 'safari14'],
    outDir: 'build'
  }
})
