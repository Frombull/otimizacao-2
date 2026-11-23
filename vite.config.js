import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' deixa os caminhos relativos: funciona na raiz do domínio
// e também se o site ficar dentro de uma subpasta do public_html.
export default defineConfig({
  base: './',
  plugins: [react()],
})
