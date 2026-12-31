import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// Sites that show a preview of a link do not run the app. The address they read is in index.html,
// so it is put right when the site is built, the way SEO.jsx does it for the app itself.
const siteAddress = () => {
  let site
  return {
    name: 'site-address',
    configResolved: ({ env }) => { site = env.VITE_SITE_URL?.replace(/\/+$/, '') },
    transformIndexHtml: (html) => (site ? html.replaceAll('https://foodtruckapollo.pages.dev', site) : html),
  }
}

export default defineConfig({
  plugins: [react(), siteAddress()],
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
