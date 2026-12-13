import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/*
 * Từ điển src/i18n/messages/*.js viết vi và en chung một file. Import kèm `?lang=vi` / `?lang=en` thì plugin chỉ
 * giữ phần của ngôn ngữ đó: người dùng tiếng Việt không phải tải bản tiếng Anh (và ngược lại).
 * File phải đúng mẫu `export default {` / `  vi: {` ... `  en: {` ... `};` (sai mẫu thì build báo lỗi ngay).
 */
const MESSAGE_FILE = /[\\/]src[\\/]i18n[\\/]messages[\\/][^\\/?]+\.js\?(?:.*&)?lang=(vi|en)(?:&|$)/;

function splitMessagesByLang() {
  return {
    name: 'i18n-split-by-lang',
    enforce: 'pre',
    transform(code, id) {
      const match = id.match(MESSAGE_FILE);
      if (!match) return null;
      const lang = match[1];
      const lines = code.split(/\r?\n/);
      const start = lines.indexOf('export default {');
      const vi = lines.indexOf('  vi: {');
      const en = lines.indexOf('  en: {');
      let end = lines.length - 1;
      while (end > 0 && lines[end].trim() === '') end -= 1;
      if (start < 0 || vi <= start || en <= vi || lines[end] !== '};') {
        this.error(`${id}: từ điển phải có dạng export default { vi: {...}, en: {...} };`);
      }
      const block = lang === 'vi' ? lines.slice(vi, en) : lines.slice(en, end);
      return { code: ['export default {', ...block, '};', ''].join('\n'), map: null, moduleType: 'js' };
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    splitMessagesByLang(),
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
