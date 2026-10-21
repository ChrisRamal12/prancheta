import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** Sem imagens reais locais (caso do deploy), publica um manifesto vazio: o jogo usa os assets procedurais. */
function manifestoAssetsVazio(): Plugin {
  return {
    name: 'manifesto-assets-vazio',
    apply: 'build',
    generateBundle() {
      if (existsSync(join(import.meta.dirname, 'public', 'assets-local', 'manifest.json'))) return;
      this.emitFile({ type: 'asset', fileName: 'assets-local/manifest.json', source: JSON.stringify({ clubes: {}, jogadores: {} }) });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), manifestoAssetsVazio()],
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 6000,
  },
  server: { port: 5173 },
});
