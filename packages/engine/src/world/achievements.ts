import type { WorldState } from '../types';
import { noticia } from '../news/news';

/** Registra uma conquista (troféu/medalha) para o humano, uma única vez por id. */
export function conquista(w: WorldState, humano: string, id: string, nome: string, desc: string): void {
  const h = w.humans[humano];
  if (!h) return;
  const idFull = id;
  if (h.conquistas.some((c) => c.id === idFull)) return;
  h.conquistas.push({ id: idFull, nome, desc, dia: w.dia });
  noticia(w, 'carreira', `Conquista desbloqueada: ${nome}`, desc, { humanos: [humano] });
}

/** Checa marcos de carreira (chamado após partidas). */
export function checarMarcos(w: WorldState): void {
  for (const h of Object.values(w.humans)) {
    const c = w.coaches[h.coach];
    if (!c) continue;
    const jogos = c.hist.reduce((a, s) => a + s.j, 0);
    const vit = c.hist.reduce((a, s) => a + s.v, 0);
    if (jogos >= 50) conquista(w, h.id, 'jogos_50', '50 jogos', 'Comandou 50 partidas.');
    if (jogos >= 100) conquista(w, h.id, 'jogos_100', 'Centenário', 'Comandou 100 partidas.');
    if (jogos >= 300) conquista(w, h.id, 'jogos_300', 'Veterano da casamata', 'Comandou 300 partidas.');
    if (vit >= 50) conquista(w, h.id, 'vitorias_50', '50 vitórias', 'Venceu 50 partidas.');
    if (c.selecao) conquista(w, h.id, 'selecao', 'Técnico de seleção', 'Assumiu uma seleção nacional.');
    if (c.hist.filter((s) => s.tipo === 'clube').length >= 3) conquista(w, h.id, 'rodado', 'Rodado', 'Treinou 3 clubes diferentes.');
  }
}
