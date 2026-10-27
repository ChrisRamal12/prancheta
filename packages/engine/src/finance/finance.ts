import type { Club, Competition, TipoEstrutura, WorldState } from '../types';
import { clamp } from '../core/math';
import { despesa, fecharMes, folhaMensal, mesChave, receita } from './ledger';
import { noticia, humanosDoTime, fmtDinheiro } from '../news/news';
import { elencoProfissional } from '../ai/lineup';
import { groupStandings } from '../competition/progress';

const M = 1_000_000;

export function escalaDivisao(c: Club): number {
  switch (c.divisao) {
    case 'A':
      return 1;
    case 'B':
      return 0.22;
    case 'C':
      return 0.06;
    case 'D':
      return 0.025;
    default:
      // ligas estrangeiras jogáveis: 1ª divisão no porte da Série A, 2ª no da Série B
      if (c.liga) return c.liga.endsWith('1') ? 1 : 0.25;
      return 0.015;
  }
}

/** Receita mensal de TV. */
export function receitaTV(c: Club): number {
  const r = c.rep / 100;
  switch (c.divisao) {
    case 'A':
      return 4 * M + r * r * 22 * M;
    case 'B':
      return 1 * M + r * r * 4 * M;
    case 'C':
      return 150_000 + r * r * 600_000;
    case 'D':
      return 40_000 + r * r * 100_000;
    default:
      if (c.liga) return (c.liga.endsWith('1') ? 1.5 * M + r * r * 30 * M : 0.6 * M + r * r * 5 * M);
      return 20_000;
  }
}

export function receitaPatrocinio(c: Club): number {
  const r = c.rep / 100;
  return r * r * r * 16 * M * escalaDivisao(c) + 15_000;
}

export function alvoSocios(c: Club): number {
  const base = c.torcida * 1000 * 0.0025;
  const humor = 0.5 + c.organizada.humor / 100;
  const preco = clamp(1.4 - (c.fin.precoSocio / 40) * 0.4, 0.4, 1.4);
  return Math.round(base * humor * preco);
}

/** Custos de estrutura acompanham o porte (divisão) do clube. */
export function custoManutencao(c: Club): number {
  let s = 0;
  for (const k of Object.keys(c.est) as TipoEstrutura[]) s += c.est[k] * c.est[k] * 5_000;
  return Math.round(s * Math.max(0.12, Math.sqrt(escalaDivisao(c))));
}

export function custoOperacional(c: Club): number {
  return Math.round(1.5 * M * escalaDivisao(c) + 12_000);
}

/** Nível máximo de estrutura que a IA busca, por divisão. */
function nivelAlvoEstrutura(c: Club): number {
  switch (c.divisao) {
    case 'A':
      return 10;
    case 'B':
      return 7;
    case 'C':
      return 5;
    case 'D':
      return 4;
    default:
      return 3;
  }
}

/** IA: investe o excedente de caixa em obras (CT primeiro, depois a área mais defasada). */
export function investimentoIA(w: WorldState, c: Club): void {
  if (c.obras.length) return;
  const anual = estimarReceitaAnual(c);
  if (c.fin.divida > anual * 0.2) return;
  const tipos = (Object.keys(c.est) as TipoEstrutura[]).filter((t) => c.est[t] < nivelAlvoEstrutura(c));
  if (!tipos.length) return;
  tipos.sort((a, b) => c.est[a] - c.est[b] || (a === 'ct' ? -1 : b === 'ct' ? 1 : 0));
  const tipo = tipos[0];
  if (c.fin.caixa < custoObra(c, tipo) * 1.2 + anual * 0.25) return;
  iniciarObra(w, c, tipo);
}

export const CUSTO_OBRA: Record<TipoEstrutura, number> = { ct: 3 * M, medico: 1.5 * M, scout: 1 * M, base: 2 * M, estadio: 6 * M };
export const NOMES_ESTRUTURA: Record<TipoEstrutura, string> = {
  ct: 'Centro de treinamento',
  medico: 'Departamento médico',
  scout: 'Departamento de scouting',
  base: 'Categorias de base',
  estadio: 'Estádio',
};
export const EFEITO_ESTRUTURA: Record<TipoEstrutura, string> = {
  ct: 'Acelera a evolução dos jogadores (+5% por nível) e a recuperação física.',
  medico: 'Reduz chance e duração de lesões (−3,5% de duração por nível).',
  scout: 'Aumenta o alcance e a precisão dos relatórios de olheiros.',
  base: 'Melhora qualidade e potencial das promessas da peneira.',
  estadio: 'Aumenta capacidade (+8% por nível) e renda por torcedor.',
};

export function custoObra(c: Club, tipo: TipoEstrutura): number {
  const nivel = c.est[tipo];
  return Math.round(CUSTO_OBRA[tipo] * nivel * nivel * 0.6);
}

export function duracaoObra(tipo: TipoEstrutura, nivel: number): number {
  return (tipo === 'estadio' ? 120 : 60) + nivel * 15;
}

/** Inicia obra (humanos/IA). */
export function iniciarObra(w: WorldState, c: Club, tipo: TipoEstrutura): string | null {
  if (c.est[tipo] >= 10) return 'Nível máximo atingido.';
  if (c.obras.some((o) => o.tipo === tipo)) return 'Já existe uma obra em andamento nesta área.';
  const custo = custoObra(c, tipo);
  if (c.fin.caixa < custo * 0.3) return `Caixa insuficiente: entrada de 30% (${fmtDinheiro(custo * 0.3)}).`;
  despesa(w, c, 'obras', custo * 0.3);
  c.obras.push({ tipo, fim: w.dia + duracaoObra(tipo, c.est[tipo]), custo: Math.round(custo * 0.7) });
  return null;
}

/** Conclui obras vencidas (diário). */
export function processarObras(w: WorldState, c: Club): void {
  if (!c.obras.length) return;
  const restantes = [];
  for (const o of c.obras) {
    if (w.dia >= o.fim) {
      despesa(w, c, 'obras', o.custo);
      c.est[o.tipo] = Math.min(10, c.est[o.tipo] + 1);
      if (o.tipo === 'estadio') c.estadio.cap = Math.round(c.estadio.cap * 1.08);
      const hs = humanosDoTime(w, c.id);
      if (hs.length) noticia(w, 'diretoria', `Obra concluída: ${NOMES_ESTRUTURA[o.tipo]}`, `${NOMES_ESTRUTURA[o.tipo]} do ${c.curto} chega ao nível ${c.est[o.tipo]}.`, { humanos: hs });
    } else restantes.push(o);
  }
  c.obras = restantes;
}

/** Fechamento mensal (dia 1 de cada mês). */
export function fechamentoMensal(w: WorldState): void {
  const novoMes = mesChave(w.dia);
  // salários pagos pelo clube dono de jogadores emprestados
  const pagoOrigem: Record<string, number> = {};
  for (const p of Object.values(w.players)) {
    if (p.emp && p.clube && p.emp.de !== p.clube) pagoOrigem[p.emp.de] = (pagoOrigem[p.emp.de] ?? 0) + (p.contrato.salario * p.emp.salarioPctOrigem) / 100;
  }
  for (const c of Object.values(w.clubs)) {
    // estrangeiros da IA: finanças simplificadas; comandados por humano: contabilidade completa
    if (c.pais !== 'BRA' && !w.coaches[c.tecnico]?.humano) {
      financasEstrangeiro(c);
      continue;
    }
    // receitas
    receita(w, c, 'tv', receitaTV(c));
    receita(w, c, 'patrocinio', receitaPatrocinio(c));
    const alvo = alvoSocios(c);
    c.fin.socios = Math.round(c.fin.socios + (alvo - c.fin.socios) * 0.15);
    receita(w, c, 'socios', c.fin.socios * c.fin.precoSocio);
    // despesas
    despesa(w, c, 'salarios', folhaMensal(w, c) + (pagoOrigem[c.id] ?? 0));
    despesa(w, c, 'estrutura', custoManutencao(c));
    despesa(w, c, 'operacional', custoOperacional(c));
    if (c.temBase) despesa(w, c, 'base', c.est.base * 25_000 * Math.max(0.2, escalaDivisao(c) * 2));
    if (c.olheiros.length) despesa(w, c, 'olheiros', c.olheiros.length * c.est.scout * 8_000);
    // dívida
    if (c.fin.divida > 0) despesa(w, c, 'juros', c.fin.divida * 0.004);
    if (c.fin.caixa < 0) {
      c.fin.divida += -c.fin.caixa;
      c.fin.caixa = 0;
    } else if (c.fin.divida > 0 && c.fin.caixa > receitaTV(c) * 2) {
      const pag = Math.min(c.fin.divida, c.fin.caixa * 0.1);
      c.fin.divida -= pag;
      c.fin.caixa -= pag;
    }
    // torcida organizada
    if (c.organizada.humor < 18 && c.organizada.forca > 40) {
      c.diretoria.confianca = clamp(c.diretoria.confianca - 3, 0, 100);
      const hs = humanosDoTime(w, c.id);
      if (hs.length) noticia(w, 'torcida', 'Protesto da organizada', `Faixas e cobranças no CT do ${c.curto}. A torcida está insatisfeita.`, { humanos: hs });
    }
    // IA: folha converge para a meta (aumentos/bichos ou cortes via vendas)
    if (!c.tecnico || !w.coaches[c.tecnico]?.humano) {
      ajusteSalarialIA(w, c);
      investimentoIA(w, c);
    }
    // bichos/premiações ao elenco: clubes com caixa muito acima da receita anual distribuem parte do excedente
    const excedente = c.fin.caixa - c.fin.divida - estimarReceitaAnual(c) * 0.8;
    if (excedente > 0 && (!c.tecnico || !w.coaches[c.tecnico]?.humano)) despesa(w, c, 'bichos', excedente * 0.04);
    // fair play financeiro simples
    const anual = estimarReceitaAnual(c);
    if (c.fin.divida > anual * 2.5) {
      c.diretoria.confianca = clamp(c.diretoria.confianca - 2, 0, 100);
    }
    // recuperação judicial: dívida impagável é renegociada (corte e alongamento), com punição esportiva/diretiva
    if (c.fin.divida > anual * 3 && anual > 0) {
      c.fin.divida = Math.round(anual * 1.2);
      c.diretoria.confianca = clamp(c.diretoria.confianca - 15, 0, 100);
      c.organizada.humor = clamp(c.organizada.humor - 10, 0, 100);
      noticia(w, 'diretoria', `${c.curto} entra em recuperação judicial`, `Com dívidas impagáveis, o ${c.curto} renegocia com credores. Orçamento apertado nos próximos anos.`, { times: [c.id], humanos: humanosDoTime(w, c.id) });
    }
    fecharMes(c, novoMes);
  }
}

/** Clubes estrangeiros: finanças simplificadas (orçamento proporcional à reputação). */
function financasEstrangeiro(c: Club): void {
  const alvo = c.rep * c.rep * c.rep * (c.mercado ? 250 : 80);
  c.fin.caixa = Math.round(c.fin.caixa + (alvo - c.fin.caixa) * 0.2);
  c.fin.orcTransf = Math.round(c.fin.caixa * 0.6);
  c.fin.mes = { mes: c.fin.mes.mes, rec: {}, desp: {} };
}

export function estimarReceitaAnual(c: Club): number {
  const bilheteria = Math.sqrt(c.torcida * 1000) * 9 * 0.8 * c.fin.ingresso * 25;
  return (receitaTV(c) + receitaPatrocinio(c) + alvoSocios(c) * c.fin.precoSocio) * 12 + bilheteria;
}

/** Planejamento de orçamento no início da temporada. */
export function planejarTemporada(w: WorldState, c: Club): void {
  if (c.pais !== 'BRA') return;
  const anual = estimarReceitaAnual(c);
  // endividados apertam a folha para amortizar; quem tem sobra de caixa a usa em dois anos
  const fator = (c.saf ? 0.8 : 0.72) - (c.fin.divida > anual * 0.5 ? 0.12 : c.fin.divida > 0 ? 0.05 : 0);
  const sobra = Math.max(0, c.fin.caixa - c.fin.divida - anual * 0.5);
  c.fin.orcSalarial = Math.round((anual / 12) * fator + sobra / 24);
  const folga = c.fin.caixa - c.fin.divida * 0.2;
  c.fin.orcTransf = Math.max(0, Math.round(folga * 0.5));
  c.fin.verbaBase = Math.round(Math.max(c.fin.orcTransf, Math.max(0, c.fin.caixa) * 0.5));
  c.fin.gastoTransf = 0;
  c.fin.vendasTransf = 0;
  void w;
}

/** Quanto a diretoria multiplica a verba conforme a confiança no técnico (60 → 1×, 100 → 1,4×, 0 → 0,4×). */
export function fatorVerba(confianca: number): number {
  return 0.4 + clamp(confianca, 0, 100) / 100;
}

/**
 * Verba de contratação do técnico humano: a base da temporada × confiança da diretoria,
 * mais metade das vendas, menos o já gasto; nunca acima do caixa.
 */
export function verbaTransferencias(c: Club): { disponivel: number; liberada: number; gasto: number; vendas: number; fator: number } {
  const base = c.fin.verbaBase ?? Math.max(c.fin.orcTransf, Math.max(0, c.fin.caixa) * 0.5);
  const fator = fatorVerba(c.diretoria.confianca);
  const vendas = c.fin.vendasTransf ?? 0;
  const gasto = c.fin.gastoTransf ?? 0;
  const liberada = Math.round(base * fator + vendas * 0.5);
  const disponivel = Math.max(0, Math.min(Math.max(0, c.fin.caixa), liberada - gasto));
  return { disponivel, liberada, gasto, vendas, fator };
}

/** Premiação por posição nas ligas (fim de temporada). */
export function premiarLiga(w: WorldState, comp: Competition): void {
  if (!comp.divisao) return;
  const tab = groupStandings(w, comp, 0, 0).map((r) => r.time);
  const topo = comp.divisao === 'A' ? 48 * M : comp.divisao === 'B' ? 5 * M : comp.divisao === 'C' ? 1.5 * M : 500_000;
  tab.forEach((t, i) => {
    const c = w.clubs[t];
    if (!c) return;
    const valor = topo * Math.max(0.08, 1 - i * (comp.divisao === 'A' ? 0.045 : 0.06));
    receita(w, c, 'premios', valor);
  });
}

/** Premiação por fase alcançada (ao entrar numa fase) e títulos. */
export function premiarFase(w: WorldState, comp: Competition, fase: number, time: string): void {
  const c = w.clubs[time];
  if (!c) return;
  const v = comp.premio.porFase[fase] ?? 0;
  if (v > 0) receita(w, c, 'premios', v);
}

export function premiarTitulo(w: WorldState, comp: Competition): void {
  const camp = comp.campeao ? w.clubs[comp.campeao] : undefined;
  const vice = comp.vice ? w.clubs[comp.vice] : undefined;
  if (camp && comp.premio.campeao) receita(w, camp, 'premios', comp.premio.campeao);
  if (vice && comp.premio.vice) receita(w, vice, 'premios', comp.premio.vice);
}

export function premiarParticipacao(w: WorldState, comp: Competition): void {
  if (!comp.premio.participacao) return;
  const vistos = new Set<string>();
  for (const s of comp.fases) for (const t of s.participantes) vistos.add(t);
  for (const t of vistos) {
    const c = w.clubs[t];
    if (c) receita(w, c, 'premios', comp.premio.participacao);
  }
}

/** Conversão em SAF (proposta de investidor aceita). */
export function converterSAF(w: WorldState, c: Club): number {
  if (c.saf) return 0;
  const aporte = Math.round(c.rep * c.rep * c.torcida * 3 + 20 * M * escalaDivisao(c));
  c.saf = true;
  receita(w, c, 'investidor', aporte);
  c.fin.divida = Math.round(c.fin.divida * 0.4);
  c.diretoria.paciencia = Math.max(4, c.diretoria.paciencia - 4);
  c.organizada.humor = clamp(c.organizada.humor + 10, 0, 100);
  noticia(w, 'diretoria', `${c.curto} vira SAF`, `Investidor assume o futebol do clube com aporte de ${fmtDinheiro(aporte)}. A cobrança por resultados aumenta.`, { times: [c.id], humanos: humanosDoTime(w, c.id) });
  return aporte;
}

export function mediaMoralClube(w: WorldState, c: Club): number {
  const el = elencoProfissional(w, c.id);
  return el.length ? el.reduce((a, p) => a + p.moral, 0) / el.length : 60;
}

/** IA: ajusta salários aos poucos para a folha ficar perto do orçamento (estabilidade econômica). */
export function ajusteSalarialIA(w: WorldState, c: Club): void {
  const folha = folhaMensal(w, c);
  const meta = c.fin.orcSalarial;
  if (meta <= 0 || folha <= 0) return;
  const razao = folha / meta;
  let fator = 1;
  if (razao < 0.9 && c.fin.caixa > 0) fator = 1 + Math.min(0.06, (0.9 - razao) * 0.15);
  else if (razao > 1.1) fator = 1 - Math.min(0.04, (razao - 1.1) * 0.1);
  if (fator === 1) return;
  for (const id of c.elenco) {
    const p = w.players[id];
    if (p && p.clube === c.id && !p.emp) p.contrato.salario = Math.round(p.contrato.salario * fator);
  }
}
