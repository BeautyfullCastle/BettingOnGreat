import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// GitHub Pages는 https://<user>.github.io/<repo>/ 에 서비스되므로 에셋 경로에 리포명이
// 붙어야 한다. 로컬 개발은 '/'여야 하니 배포 워크플로에서만 VITE_BASE를 넘긴다.
const base = process.env.VITE_BASE ?? '/'

// https://vite.dev/config/
export default defineConfig({
  base,
  plugins: [react(), tailwindcss()],
})
