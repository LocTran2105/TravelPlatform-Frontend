import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  build: {
    rolldownOptions: {
      output: {
        // Thư viện ít thay đổi tách file riêng: cập nhật web thì trình duyệt không phải tải lại chúng,
        // và trang không có bản đồ thì không tải Leaflet.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[/\\](react|react-dom|react-router|react-router-dom|scheduler)[/\\]/, priority: 20 },
            { name: 'leaflet', test: /node_modules[/\\](leaflet|react-leaflet|@react-leaflet)[/\\]/, priority: 20 },
            { name: 'motion', test: /node_modules[/\\](motion|motion-dom|motion-utils|framer-motion)[/\\]/, priority: 20 },
          ],
        },
      },
    },
  },
})
