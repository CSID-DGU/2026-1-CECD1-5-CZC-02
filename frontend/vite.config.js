import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  // 사내망에서 한 번 받아 두고 쓰는 화면이라 나누지 않는다 (지금 약 610kB)
  build: { chunkSizeWarningLimit: 800 },
})