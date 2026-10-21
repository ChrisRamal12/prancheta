import type { MatchEvent, MatchInput } from '@prancheta/engine';

function nome(input: MatchInput, id?: string): string {
  if (!id) return '';
  return input.casa.jogadores[id]?.nome ?? input.fora.jogadores[id]?.nome ?? '';
}

function time(input: MatchInput, tm: 0 | 1): string {
  return tm === 0 ? input.casa.nome : input.fora.nome;
}

function pick<T>(arr: T[], seed: number): T {
  return arr[Math.abs(seed) % arr.length];
}

/** Narração de um evento (null = evento sem narração). */
export function narrar(input: MatchInput, e: MatchEvent, i: number): { txt: string; destaque?: 'gol' | 'cartao' | 'chance' | 'info' } | null {
  const p = nome(input, e.p);
  const r = nome(input, e.r);
  const s = i * 7 + Math.round(e.t);
  switch (e.k) {
    case 'inicio':
      return { txt: `Rola a bola! ${time(input, e.tm)} dá a saída.`, destaque: 'info' };
    case 'intervalo':
      return { txt: 'Fim do primeiro tempo.', destaque: 'info' };
    case 'reinicio':
      return { txt: 'Começa o segundo tempo!', destaque: 'info' };
    case 'prorrogacao':
      return { txt: 'Vamos para a prorrogação!', destaque: 'info' };
    case 'disputa_penaltis':
      return { txt: 'Decisão nos pênaltis!', destaque: 'info' };
    case 'penalti_disputa':
      return { txt: e.v ? `${p} cobra e converte.` : `${p} desperdiça a cobrança!`, destaque: 'chance' };
    case 'fim':
      return { txt: 'Apita o árbitro: fim de jogo!', destaque: 'info' };
    case 'gol':
      return { txt: pick([`GOOOOL! ${p} balança a rede!`, `É GOL! ${p} marca para o ${time(input, e.tm)}!`, `GOL DO ${time(input, e.tm).toUpperCase()}! ${p}!`], s) + (r ? ` Assistência de ${r}.` : ''), destaque: 'gol' };
    case 'chute':
      if (e.v !== undefined && e.v > 0.3) return { txt: pick([`${p} finaliza de dentro da área!`, `Chance clara! ${p} bate!`], s), destaque: 'chance' };
      return { txt: pick([`${p} arrisca o chute.`, `${p} tenta de longe.`, `${p} bate para o gol.`], s) };
    case 'defesa':
      return { txt: pick([`${p} faz a defesa!`, `Defendeu ${p}!`, `Grande defesa de ${p}!`], s), destaque: 'chance' };
    case 'fora':
      return { txt: pick(['Pra fora!', 'Passou perto!', 'Por cima do travessão.'], s) };
    case 'bloqueio':
      return { txt: `${p} trava o chute.` };
    case 'drible':
      return Math.abs(s) % 3 === 0 ? { txt: pick([`${p} passa por ${r} com categoria.`, `Drible de ${p} em cima de ${r}!`, `${p} deixa ${r} no chão!`], s) } : null;
    case 'desarme':
      return Math.abs(s) % 4 === 0 ? { txt: `${p} desarma ${r}.` } : null;
    case 'falta':
      return { txt: `Falta de ${p} em ${r}.` };
    case 'amarelo':
      return { txt: `Cartão amarelo para ${p}.`, destaque: 'cartao' };
    case 'vermelho':
      return { txt: `Cartão vermelho! ${p} está expulso!`, destaque: 'cartao' };
    case 'escanteio':
      return { txt: `Escanteio para o ${time(input, e.tm)}.` };
    case 'penalti':
      return { txt: `PÊNALTI para o ${time(input, e.tm)}! ${p} vai bater.`, destaque: 'chance' };
    case 'impedimento':
      return { txt: `Impedimento de ${r}.` };
    case 'cruzamento':
      return Math.abs(s) % 2 === 0 ? { txt: `${p} cruza na área.` } : null;
    case 'substituicao':
      return { txt: `Substituição no ${time(input, e.tm)}: sai ${r}, entra ${p}.`, destaque: 'info' };
    case 'lesao':
      return { txt: `${p} sente uma lesão e recebe atendimento.`, destaque: 'cartao' };
    case 'tatica':
      return { txt: `${time(input, e.tm)} muda a postura em campo.`, destaque: 'info' };
    case 'passe_longo':
      return Math.abs(s) % 5 === 0 ? { txt: `Lançamento de ${p} para ${r}.` } : null;
    case 'interceptacao':
      return Math.abs(s) % 6 === 0 && p ? { txt: `${p} intercepta.` } : null;
    default:
      return null;
  }
}

export function minutoTexto(e: MatchEvent): string {
  if (e.k === 'penalti_disputa') return 'pên';
  return `${e.min}'`;
}
