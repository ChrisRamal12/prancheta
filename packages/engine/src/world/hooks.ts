import type { Competition, WorldState } from '../types';
import { atletasAtivos, atletasDoTime } from '../career/atleta-base';
import { hooks } from '../competition/progress';
import { premiarFase, premiarParticipacao, premiarTitulo } from '../finance/finance';
import { coachDoTime } from '../career/career';
import { noticia, humanosDoTime, nomeTime } from '../news/news';
import { registrarClassificadosCopa } from '../nations/nations';
import { conquista } from './achievements';

const PONTOS_TITULO: Record<string, number> = {
  WC: 120,
  LIB: 70,
  BRA_A: 60,
  CDB: 45,
  SUL: 35,
  COPA_AMERICA: 50,
  EURO: 50,
  CAN: 35,
  COPA_ASIA: 35,
  GOLD_CUP: 30,
  BRA_B: 25,
  RECOPA: 15,
  SUPER: 15,
  NE: 15,
  BRA_C: 15,
  BRA_D: 10,
  SULSE: 10,
  VERDE: 10,
  NORTE: 8,
  CO: 8,
  COPINHA: 5,
  SUB20: 5,
};

export function pontosTitulo(tipo: string): number {
  if (tipo.startsWith('EST_')) return 10;
  return PONTOS_TITULO[tipo] ?? 5;
}

export function instalarHooks(): void {
  hooks.faseGerada = (w, comp, idx) => {
    if (comp.selecoes) return;
    if (idx === 0) premiarParticipacao(w, comp);
    for (const t of comp.fases[idx].participantes) premiarFase(w, comp, idx, t);
  };
  hooks.compEncerrada = (w, comp) => aoEncerrar(w, comp);
}

function aoEncerrar(w: WorldState, comp: Competition): void {
  if (comp.tipo === 'AMI') return;
  if (comp.tipo.startsWith('ELI_')) {
    registrarClassificadosCopa(w, comp);
    return;
  }
  premiarTitulo(w, comp);
  const camp = comp.campeao;
  if (!camp) return;
  (w.historico.titulos[comp.tipo] ??= []).push({ ano: comp.ano, time: camp, vice: comp.vice });
  const club = w.clubs[camp];
  const nation = w.nations[camp];
  const ent = club ?? nation;
  if (ent) ent.conquistas.push({ comp: comp.tipo, nome: comp.nome, ano: comp.ano });
  // jogadores campeões
  const ids = club ? club.elenco : nation ? nation.convocados : [];
  for (const id of ids) {
    const p = w.players[id];
    if (p && Object.keys(p.temp).includes(comp.id)) p.car.titulos++;
  }
  const coach = coachDoTime(w, camp);
  if (coach) {
    coach.conquistas.push(`${comp.nome} ${comp.ano}`);
    const sp = [...coach.hist].reverse().find((s) => s.time === camp && s.fim === undefined);
    if (sp) sp.titulos.push(`${comp.curto} ${comp.ano}`);
    coach.rep = Math.min(99, coach.rep + pontosTitulo(comp.tipo) / 12);
    if (coach.humano) {
      const h = w.humans[coach.humano];
      if (h) {
        h.pontos += pontosTitulo(comp.tipo);
        conquista(w, h.id, `titulo_${comp.tipo}`, `Campeão: ${comp.curto}`, `Conquistou ${comp.nome} ${comp.ano}.`);
        if (coach.conquistas.length === 1) conquista(w, h.id, 'primeiro_titulo', 'Primeira taça', 'Seu primeiro título como treinador.');
      }
    }
  }
  // carreira de jogador: título do time do atleta (se ele atuou na competição)
  for (const { h, p } of atletasAtivos(w)) {
    if ((p.clube === camp || p.convocado === camp || ids.includes(p.id)) && p.temp[comp.id]?.j) conquista(w, h.id, `atleta_titulo_${comp.tipo}_${comp.ano}`, `Campeão: ${comp.curto} ${comp.ano}`, `${p.apelido} conquistou ${comp.nome} ${comp.ano} pelo ${nomeTime(w, camp)}.`);
  }
  const relevante = comp.importancia >= 3 || !!humanosDoTime(w, camp).length || !!atletasDoTime(w, camp).length;
  if (relevante) {
    noticia(w, 'titulo', `${nomeTime(w, camp)} é campeão: ${comp.curto} ${comp.ano}!`, `${nomeTime(w, camp)} conquista ${comp.nome}${comp.vice ? ` superando o ${nomeTime(w, comp.vice)}` : ''}.`, {
      times: [camp, ...(comp.vice ? [comp.vice] : [])],
      humanos: [...new Set([...humanosDoTime(w, camp), ...(comp.vice ? humanosDoTime(w, comp.vice) : []), ...atletasDoTime(w, camp), ...(comp.vice ? atletasDoTime(w, comp.vice) : [])])],
    });
  }
}
