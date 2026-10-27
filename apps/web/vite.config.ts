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

/** Campos de jogadores.json que o jogo usa; o resto (wiki, foto, visitas, fama, calibração…) só serve aos scripts de importação. */
const CAMPOS_JOGADOR = ['id', 'nome', 'apelido', 'nasc', 'nac', 'pos', 'pe', 'alt', 'clube', 'ovr', 'pot', 'caps', 'golsSelecao', 'base', 'qid'];

/** Enxuga jogadores.json no pacote do navegador (~40% menor para baixar e interpretar no celular); os seeds em disco não mudam. */
function seedsEnxutos(): Plugin {
  return {
    name: 'seeds-enxutos',
    enforce: 'pre',
    transform(code, id) {
      if (!/seeds[\\/]jogadores\.json$/.test(id)) return null;
      const lista = JSON.parse(code) as Record<string, unknown>[];
      // em colunas ({ c: campos, l: linhas }): os nomes dos campos não se repetem 21 mil vezes e o apelido
      // igual ao nome é omitido; o worker remonta os objetos (engine/seeds.ts → desenrolarJogadores)
      const linhas = lista.map((j) => {
        const l = CAMPOS_JOGADOR.map((k) => (k === 'apelido' && j.apelido === j.nome ? null : (j[k] ?? null)));
        while (l.length && l[l.length - 1] === null) l.pop();
        return l;
      });
      return { code: JSON.stringify({ c: CAMPOS_JOGADOR, l: linhas }), map: null };
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), manifestoAssetsVazio(), seedsEnxutos()],
  // os seeds são carregados dentro do worker do motor
  worker: { format: 'es', plugins: () => [seedsEnxutos()] },
  // JSON.parse("...") é interpretado bem mais rápido que um objeto literal desse tamanho
  json: { stringify: true },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 6000,
  },
  // imagens da API-Football pelo próprio domínio (em produção: rewrites do vercel.json); no dev, pelo site publicado,
  // que funciona mesmo em redes cujo DNS não resolve media.api-sports.io
  server: { port: 5173, proxy: { '/img/af': { target: 'https://pranchetafc.vercel.app', changeOrigin: true } } },
});
