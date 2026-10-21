/**
 * Simulação longa só com IA (F5): verifica estabilidade e economia.
 *   npm run sim:20            (dados reais se existirem; senão mundo sintético)
 *   npx tsx scripts/simulate-seasons.ts 20 sintetico
 */
import { createWorld, mundoSintetico, simularDias, ratingAt, toISO, ageAt, type WorldState } from '../packages/engine/src/index';
import { construirMundo } from '../packages/data/src/build';
import { lerOverrides, lerSeeds, temSeeds } from './seeds';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const anos = Number(process.argv[2] ?? 20);
const presas: string[] = [];
const usarSintetico = process.argv[3] === 'sintetico' || !temSeeds();
const w: WorldState = createWorld(usarSintetico ? mundoSintetico(2026) : construirMundo(lerSeeds(), { seed: Number(process.env.SEED ?? 2026), overrides: lerOverrides() }));
console.log(`simulando ${anos} temporadas (${usarSintetico ? 'sintético' : 'dados reais'})…`);

interface Linha {
  ano: number;
  seg: number;
  jogadores: number;
  livres: number;
  ovrMedio: number;
  ovrTop100: number;
  idadeMedia: number;
  caixaMedianaA: number;
  caixaMedianaB: number;
  dividaMediaBR: number;
  falidos: number;
  folhaSobreReceitaA: number;
  golsPorJogo: number;
  campeaoA: string;
  campeaoLib: string;
  transferencias: number;
  tamanhoJSON: number;
}
const linhas: Linha[] = [];
const mediana = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};
const t0 = performance.now();
for (let i = 0; i < anos; i++) {
  const ano = w.ano;
  // avança em blocos de 7 dias contando transferências; gols medidos antes da virada (jogos antigos são podados)
  let transf = 0;
  let gols = 0;
  let jogos = 0;
  while (w.ano === ano) {
    const antes = w.dia;
    const prox = Object.values(w.fixtures);
    if (w.dia > Math.floor((ano - 2026) * 365.25) + 335) {
      gols = 0;
      jogos = 0;
      for (const f of prox) {
        if (!f.res || w.comps[f.comp]?.base || w.comps[f.comp]?.ano !== ano) continue;
        gols += f.res.gc + f.res.gf;
        jogos++;
      }
    }
    // último dia do ano: o que ainda não terminou seria encerrado à força na virada (= competição presa)
    if (toISO(w.dia).endsWith('-12-31')) for (const c of Object.values(w.comps)) if (c.ano === ano && !c.encerrada && !c.tipo.startsWith('ELI_')) presas.push(c.id);
    simularDias(w, w.dia > Math.floor((ano - 2026) * 365.25) + 335 ? 1 : 7);
    transf += w.transferencias.filter((t) => t.dia >= antes).length;
  }
  const jogs = Object.values(w.players).filter((p) => !p.aposentado);
  const ovrs = jogs.map((p) => ratingAt(p.a, p.pos)).sort((a, b) => b - a);
  const br = Object.values(w.clubs).filter((c) => c.pais === 'BRA');
  const A = br.filter((c) => c.divisao === 'A');
  const B = br.filter((c) => c.divisao === 'B');
  const ult = w.historico.temporadas[w.historico.temporadas.length - 1];
  const nome = (id?: string) => (id ? (w.clubs[id]?.curto ?? w.nations[id]?.nome ?? id) : '-');
  const folhaRec = A.map((c) => {
    const hist = c.fin.hist.slice(-12);
    const rec = hist.reduce((s, m) => s + Object.values(m.rec).reduce((a, b) => a + b, 0), 0);
    const sal = hist.reduce((s, m) => s + (m.desp.salarios ?? 0), 0);
    return rec > 0 ? sal / rec : 0;
  });
  const l: Linha = {
    ano,
    seg: Math.round((performance.now() - t0) / 1000),
    jogadores: jogs.length,
    livres: jogs.filter((p) => !p.clube).length,
    ovrMedio: Math.round((ovrs.reduce((a, b) => a + b, 0) / ovrs.length) * 10) / 10,
    ovrTop100: Math.round((ovrs.slice(0, 100).reduce((a, b) => a + b, 0) / 100) * 10) / 10,
    idadeMedia: Math.round((jogs.reduce((s, p) => s + ageAt(p.nasc, w.dia), 0) / jogs.length) * 10) / 10,
    caixaMedianaA: Math.round(mediana(A.map((c) => c.fin.caixa)) / 1e6),
    caixaMedianaB: Math.round(mediana(B.map((c) => c.fin.caixa)) / 1e6),
    dividaMediaBR: Math.round(br.reduce((s, c) => s + c.fin.divida, 0) / br.length / 1e6),
    falidos: br.filter((c) => c.fin.divida > 3 * Math.max(1, c.fin.hist.slice(-12).reduce((s, m) => s + Object.values(m.rec).reduce((a, b) => a + b, 0), 0))).length,
    folhaSobreReceitaA: Math.round(mediana(folhaRec) * 100) / 100,
    golsPorJogo: Math.round((gols / Math.max(1, jogos)) * 100) / 100,
    campeaoA: nome(ult?.campeoes.find((c) => c.comp === 'BRA_A')?.campeao),
    campeaoLib: nome(ult?.campeoes.find((c) => c.comp === 'LIB')?.campeao),
    transferencias: transf,
    tamanhoJSON: Math.round(JSON.stringify(w).length / 1e5) / 10,
  };
  linhas.push(l);
  console.log(
    `${l.ano} | ${toISO(w.dia)} | ${l.seg}s | jog ${l.jogadores} livres ${l.livres} | ovr ${l.ovrMedio} top100 ${l.ovrTop100} idade ${l.idadeMedia} | caixa med A ${l.caixaMedianaA}M B ${l.caixaMedianaB}M | dívida méd ${l.dividaMediaBR}M | folha/rec A ${l.folhaSobreReceitaA} | quebrados ${l.falidos} | gols/j ${l.golsPorJogo} | camp A ${l.campeaoA} | Lib ${l.campeaoLib} | transf ${l.transferencias} | ${l.tamanhoJSON}MB`,
  );
}
const abertas = [...presas, ...Object.values(w.comps).filter((c) => !c.encerrada && c.ano < w.ano && !c.tipo.startsWith('ELI_')).map((c) => c.id)];
console.log('competições presas:', abertas.join(', ') || 'nenhuma');
mkdirSync(join(import.meta.dirname, '.cache'), { recursive: true });
writeFileSync(join(import.meta.dirname, '.cache', 'sim-relatorio.json'), JSON.stringify(linhas, null, 1));
console.log('relatório: scripts/.cache/sim-relatorio.json');
