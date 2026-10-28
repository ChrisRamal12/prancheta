import type { Competition, Fixture, WorldState } from '../types';
import { atletasDoTime } from '../career/atleta-base';
import { fmtInt, humanosDoTime, noticia, nomeTime } from './news';
import { rngFor } from '../core/rng';
import { noticiaHatTrick } from './jornal';

function placar(w: WorldState, f: Fixture): string {
  const r = f.res!;
  let s = `${nomeTime(w, f.casa)} ${r.gc} x ${r.gf} ${nomeTime(w, f.fora)}`;
  if (r.pc !== undefined) s += ` (pên.: ${r.pc} x ${r.pf})`;
  return s;
}

const TITULOS_VITORIA = ['vence', 'bate', 'supera', 'derrota'];
const TITULOS_GOLEADA = ['atropela', 'goleia', 'massacra'];

export function noticiaResultado(w: WorldState, f: Fixture, comp: Competition): void {
  const r = f.res;
  if (!r) return;
  const humanos = [...new Set([...humanosDoTime(w, f.casa), ...humanosDoTime(w, f.fora), ...atletasDoTime(w, f.casa), ...atletasDoTime(w, f.fora)])];
  const dif = Math.abs(r.gc - r.gf);
  const rng = rngFor(f.id, 'news');
  const grande = comp.importancia >= 4 || f.classico;
  if (!humanos.length && !(grande && dif >= 3) && !(f.classico && rng.chance(0.3))) return;
  const vencedor = r.gc === r.gf ? (r.pc !== undefined ? ((r.pc ?? 0) > (r.pf ?? 0) ? f.casa : f.fora) : null) : r.gc > r.gf ? f.casa : f.fora;
  const perdedor = vencedor ? (vencedor === f.casa ? f.fora : f.casa) : null;
  let titulo: string;
  if (!vencedor) titulo = `${nomeTime(w, f.casa)} e ${nomeTime(w, f.fora)} empatam${f.classico ? ' no clássico' : ''}`;
  else if (dif >= 3) titulo = `${nomeTime(w, vencedor)} ${rng.pick(TITULOS_GOLEADA)} o ${nomeTime(w, perdedor!)}`;
  else titulo = `${nomeTime(w, vencedor)} ${rng.pick(TITULOS_VITORIA)} o ${nomeTime(w, perdedor!)}${f.classico ? ' no clássico' : ''}`;
  const autores = r.gols.map((g) => {
    const p = w.players[g.jogador];
    return `${p?.apelido ?? '?'} ${g.min}'${g.penalti ? ' (pên.)' : ''}`;
  });
  const mvp = r.mvp ? w.players[r.mvp]?.apelido : undefined;
  const texto = `${comp.curto} — ${placar(w, f)}. ${autores.length ? `Gols: ${autores.join(', ')}.` : 'Sem gols.'}${mvp ? ` Destaque: ${mvp}.` : ''} Público: ${fmtInt(r.publico)}.`;
  noticia(w, 'resultado', titulo, texto, { times: [f.casa, f.fora], humanos });
  // hat-trick vira resenha
  const porJogador = new Map<string, { n: number; time: string }>();
  for (const g of r.gols) {
    if (g.contra) continue;
    const t = g.time === 0 ? f.casa : f.fora;
    const x = porJogador.get(g.jogador) ?? { n: 0, time: t };
    x.n++;
    porJogador.set(g.jogador, x);
  }
  for (const [id, x] of porJogador) if (x.n >= 3) noticiaHatTrick(w, id, x.n, x.time);
}
