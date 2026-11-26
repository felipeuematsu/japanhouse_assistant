import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// base relativo: funciona no GitHub Pages (/japanhouse_assistant/) e localmente
export default defineConfig({
  base: './',
  plugins: [react()],
  test: { environment: 'node' },
});
