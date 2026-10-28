import type { MatchEvent, MatchInput } from '@prancheta/engine';

export type Destaque = 'gol' | 'cartao' | 'chance' | 'info';
export interface LinhaNarrada {
  txt: string;
  destaque?: Destaque;
  /** lance menor (falta comum, escanteio, drible…): a narração não mostra */
  menor?: boolean;
}

/** Detalhes do gol para a comemoração na tela. */
export interface InfoGol {
  tm: 0 | 1;
  autor: string;
  assist?: string;
  minuto: number;
  placar: [number, number];
  /** como saiu: de cabeça, de falta, de pênalti, de longe… */
  jeito: string | null;
  /** contexto: abre o placar, empata, vira, amplia, desconta */
  contexto: string;
  /** gols do autor no jogo (2 = doblete, 3 = hat-trick) */
  doAutor: number;
}

function pick<T>(arr: readonly T[], seed: number): T {
  return arr[Math.abs(seed) % arr.length];
}

const W = 105;

/**
 * Narrador com memória da partida: sabe o placar, quem já marcou, como o lance nasceu (cruzamento, falta, pênalti)
 * e o momento do jogo (começo, acréscimos). Os eventos chegam em ordem, um de cada vez.
 */
export class Narrador {
  private placar: [number, number] = [0, 0];
  private golsDe = new Map<string, number>();
  private chutes: [number, number] = [0, 0];
  /** o time esteve atrás no placar em algum momento (para saber se é virada) */
  private esteveAtras: [boolean, boolean] = [false, false];
  private ant: MatchEvent | null = null;
  private antes: MatchEvent | null = null;
  private ultimoComentario = -99;
  private ultimoGolMin = -99;
  /** chute esperando o desfecho (defesa, fora, bloqueio): sai numa frase só */
  private chutePendente: LinhaNarrada | null = null;
  ultimoGol: InfoGol | null = null;

  constructor(private input: MatchInput) {}

  private nome(id?: string): string {
    if (!id) return '';
    return this.input.casa.jogadores[id]?.nome ?? this.input.fora.jogadores[id]?.nome ?? '';
  }
  private time(tm: 0 | 1): string {
    return tm === 0 ? this.input.casa.nome : this.input.fora.nome;
  }
  private dist(e: MatchEvent): number {
    const gx = e.tm === 0 ? W : 0;
    return Math.hypot(gx - e.x, 34 - e.y);
  }

  narrar(e: MatchEvent, i: number): LinhaNarrada | null {
    let r = this.linha(e, i);
    this.antes = this.ant;
    this.ant = e;
    if (e.k === 'chute') {
      // o desfecho vem no próximo evento: guarda a frase do chute
      this.chutePendente = r;
      return null;
    }
    const chute = this.chutePendente;
    this.chutePendente = null;
    if (chute && e.k !== 'gol') {
      r = r ? { txt: `${chute.txt.replace(/[.!]+$/, '')}… ${r.txt.replace(/^…\s*/, '')}`, destaque: chute.destaque ?? r.destaque } : chute;
    }
    // a narração é só o que importa: gols, chances claras, cartões, pênaltis, trocas e os apitos (sem falta comum, passe ou drible)
    if (!r?.destaque) return null;
    return r;
  }

  private linha(e: MatchEvent, i: number): LinhaNarrada | null {
    const p = this.nome(e.p);
    const r = this.nome(e.r);
    const T = this.time(e.tm);
    const s = i * 7 + Math.round(e.t);
    switch (e.k) {
      case 'inicio':
        return { txt: pick([`Rola a bola! ${T} dá a saída.`, `Autoriza o árbitro, começa o jogo! Saída do ${T}.`, `Bola rolando! ${this.input.casa.nome} e ${this.input.fora.nome} começam a decidir a parada.`], s), destaque: 'info' };
      case 'intervalo':
        return { txt: `Fim do primeiro tempo: ${this.input.casa.nome} ${this.placar[0]} × ${this.placar[1]} ${this.input.fora.nome}.${this.resumoChutes()}`, destaque: 'info' };
      case 'reinicio':
        return { txt: pick(['Começa o segundo tempo!', 'Bola rolando para a etapa final!', 'Voltam os times: segundo tempo em andamento.'], s), destaque: 'info' };
      case 'prorrogacao':
        return { txt: 'Empate no tempo normal: vamos para a prorrogação!', destaque: 'info' };
      case 'disputa_penaltis':
        return { txt: 'Tudo igual. A decisão vai para os pênaltis!', destaque: 'info' };
      case 'penalti_disputa':
        return { txt: e.v ? pick([`${p} cobra… e converte!`, `${p} bate no canto: gol!`, `Frieza de ${p}: bola na rede.`], s) : pick([`${p} desperdiça a cobrança!`, `Defendeu! ${p} perde o pênalti!`, `${p} isola! Que drama!`], s), destaque: 'chance' };
      case 'fim': {
        const [a, b] = this.placar;
        const ven = a === b ? null : a > b ? this.input.casa.nome : this.input.fora.nome;
        return { txt: ven ? `Apita o árbitro! Vitória do ${ven}: ${a} × ${b}.` : `Fim de jogo! Tudo igual: ${a} × ${b}.`, destaque: 'info' };
      }
      case 'gol':
        return this.gol(e, p, r, s);
      case 'chute': {
        this.chutes[e.tm]++;
        const longe = this.dist(e) > 22;
        const xg = e.v ?? 0;
        if (this.ant?.k === 'cruzamento') return { txt: pick([`${p} sobe de cabeça!`, `Testada de ${p}!`, `${p} cabeceia firme!`], s), destaque: 'chance' };
        if (this.ant?.k === 'falta' && longe) return { txt: pick([`${p} ajeita a bola… cobra a falta direto!`, `Falta perigosa: ${p} bate por cima da barreira!`], s), destaque: 'chance' };
        if (this.ant?.k === 'penalti') return { txt: `${p} parte para a bola…`, destaque: 'chance' };
        if (xg > 0.3) return { txt: pick([`${p} sai cara a cara!`, `Chance claríssima! ${p} bate!`, `${p} finaliza de dentro da área!`, `Ficou com ${p} na pequena área!`], s), destaque: 'chance' };
        if (longe) return { txt: pick([`${p} arrisca de longe!`, `Bomba de ${p} de fora da área!`, `${p} solta o pé de longe!`], s) };
        return { txt: pick([`${p} arrisca o chute.`, `${p} bate para o gol.`, `${p} tenta a finalização.`, `${p} chuta cruzado.`], s) };
      }
      case 'defesa': {
        const forte = (this.ant?.v ?? 0) > 0.3;
        return { txt: forte ? pick([`…MILAGRE! ${p} salva!`, `…que defesaça de ${p}!`, `…${p} voa e tira!`], s) : pick([`…${p} defende.`, `…defendeu ${p}!`, `…${p} segura firme.`, `…${p} espalma para o lado.`], s), destaque: forte ? 'chance' : undefined };
      }
      case 'fora': {
        const forte = (this.ant?.k === 'chute' ? (this.ant.v ?? 0) : 0) > 0.3;
        return { txt: forte ? pick(['…e não entra! Inacreditável!', '…raspou a trave! Por pouco!', '…e perde uma chance incrível!'], s) : pick(['…pra fora!', '…passou perto!', '…por cima do travessão.', '…longe do gol.', '…tirou tinta da trave!'], s), destaque: forte ? 'chance' : undefined };
      }
      case 'bloqueio':
        return { txt: pick([`…${p} trava!`, `…bloqueio de ${p} na hora certa.`, `…${p} se joga na frente da bola!`], s) };
      case 'drible':
        return Math.abs(s) % 3 === 0 ? { txt: pick([`${p} passa por ${r} com categoria.`, `Drible de ${p} em cima de ${r}!`, `${p} deixa ${r} no chão!`, `Que lindo! ${p} dá um chapéu em ${r}!`, `${p} pedala e sai de ${r}.`], s), menor: true } : null;
      case 'desarme':
        return Math.abs(s) % 4 === 0 ? { txt: pick([`${p} desarma ${r}.`, `Bote certeiro de ${p}.`, `${p} rouba a bola de ${r}.`], s), menor: true } : null;
      case 'falta': {
        const perigosa = this.dist({ ...e, tm: e.tm === 0 ? 1 : 0 }) < 26;
        return { txt: perigosa ? pick([`Falta de ${p} em ${r}, em posição perigosa!`, `${p} derruba ${r} na entrada da área!`], s) : pick([`Falta de ${p} em ${r}.`, `${p} para ${r} com falta.`, `Jogo parado: falta em ${r}.`], s), menor: !perigosa };
      }
      case 'amarelo':
        return { txt: pick([`Cartão amarelo para ${p}.`, `${p} recebe o amarelo.`, `Amarelo para ${p}, que reclama muito.`], s), destaque: 'cartao' };
      case 'vermelho':
        return { txt: pick([`Cartão vermelho! ${p} está expulso!`, `VERMELHO! ${p} vai mais cedo para o chuveiro!`], s), destaque: 'cartao' };
      case 'escanteio':
        return { txt: pick([`Escanteio para o ${T}.`, `Bola na linha de fundo: escanteio.`, `${T} vai cobrar o escanteio.`], s), menor: true };
      case 'penalti':
        return { txt: pick([`PÊNALTI para o ${T}! ${p} vai para a cobrança.`, `O árbitro aponta a marca da cal! ${p} vai bater.`], s), destaque: 'chance' };
      case 'impedimento':
        return { txt: pick([`Impedimento de ${r}.`, `Bandeira levantada: ${r} estava adiantado.`], s), menor: true };
      case 'cruzamento':
        return Math.abs(s) % 2 === 0 ? { txt: pick([`${p} cruza na área.`, `${p} levanta na área!`, `Cruzamento de ${p} procurando ${r || 'o atacante'}.`], s), menor: true } : null;
      case 'substituicao':
        return { txt: `Substituição no ${T}: sai ${r}, entra ${p}.`, destaque: 'info' };
      case 'lesao':
        return { txt: `${p} sente uma lesão e recebe atendimento.`, destaque: 'cartao' };
      case 'tatica':
        return { txt: `${T} muda a postura em campo.`, destaque: 'info' };
      case 'passe_longo':
        return Math.abs(s) % 5 === 0 ? { txt: pick([`Lançamento de ${p} para ${r}.`, `${p} vira o jogo para ${r}.`, `Bola longa de ${p} procurando ${r}.`], s), menor: true } : null;
      case 'interceptacao':
        return Math.abs(s) % 6 === 0 && p ? { txt: pick([`${p} intercepta.`, `${p} lê a jogada e corta.`], s), menor: true } : null;
      case 'afastamento':
        return Math.abs(s) % 4 === 0 && p ? { txt: pick([`${p} afasta o perigo.`, `${p} manda para longe!`, `Chutão de ${p} para aliviar.`], s), menor: true } : null;
      case 'conducao':
      case 'passe':
        return this.comentario(e, s);
      default:
        return null;
    }
  }

  private gol(e: MatchEvent, p: string, r: string, s: number): LinhaNarrada {
    const antes: [number, number] = [...this.placar];
    this.placar[e.tm]++;
    const n = (this.golsDe.get(e.p ?? '') ?? 0) + 1;
    if (e.p) this.golsDe.set(e.p, n);
    const meu = this.placar[e.tm];
    const deles = this.placar[e.tm === 0 ? 1 : 0];
    const contexto =
      antes[0] + antes[1] === 0 ? 'abre o placar' : meu === deles ? 'empata o jogo' : meu === deles + 1 ? (this.esteveAtras[e.tm] ? 'vira o jogo' : 'coloca na frente') : meu > deles ? 'amplia' : 'desconta';
    // depois do gol: quem ficou atrás no placar (para reconhecer uma virada mais tarde)
    for (const t of [0, 1] as const) if (this.placar[t] < this.placar[t === 0 ? 1 : 0]) this.esteveAtras[t] = true;
    const chute = this.ant?.k === 'chute' ? this.ant : null;
    const origem = chute ? this.antes : this.ant;
    let jeito: string | null = null;
    if (origem?.k === 'penalti' || this.ant?.k === 'penalti') jeito = 'de pênalti';
    else if (origem?.k === 'cruzamento') jeito = 'de cabeça';
    else if (origem?.k === 'falta' && chute && this.dist(chute) > 18) jeito = 'de falta';
    else if (chute && this.dist(chute) > 22) jeito = 'de fora da área';
    const T = this.time(e.tm);
    const minuto = e.min;
    this.ultimoGol = { tm: e.tm, autor: p, assist: r || undefined, minuto, placar: [...this.placar], jeito, contexto, doAutor: n };
    const grito = pick(['GOOOOOOL!', 'É GOOOL!', 'GOL! GOL! GOL!', 'GOLAAAÇO!', 'BALANÇOU A REDE!'], s);
    const quem = jeito ? `${p}, ${jeito}` : p;
    const extra = [
      n === 3 ? `HAT-TRICK de ${p}!` : n === 2 ? `É o segundo dele no jogo!` : '',
      minuto >= 88 ? 'No apagar das luzes!' : minuto <= 3 ? 'Logo no começo!' : '',
      r ? `Assistência de ${r}.` : '',
    ]
      .filter(Boolean)
      .join(' ');
    this.ultimoGolMin = minuto;
    return { txt: `${grito} ${quem} ${contexto === 'abre o placar' ? `abre o placar para o ${T}` : contexto === 'empata o jogo' ? 'deixa tudo igual' : contexto === 'vira o jogo' ? `VIRA O JOGO para o ${T}` : contexto === 'coloca na frente' ? `coloca o ${T} na frente` : contexto === 'amplia' ? `amplia para o ${T}` : `desconta para o ${T}`}: ${this.placar[0]} × ${this.placar[1]}! ${extra}`.trim(), destaque: 'gol' };
  }

  private resumoChutes(): string {
    const [a, b] = this.chutes;
    return a + b ? ` Finalizações: ${a} × ${b}.` : '';
  }

  /** Comentários de "cor" de tempos em tempos (no meio dos passes): pressão, momento do jogo, acréscimos. */
  private comentario(e: MatchEvent, s: number): LinhaNarrada | null {
    if (e.min - this.ultimoComentario < 9 || Math.abs(s) % 5 !== 0) return null;
    this.ultimoComentario = e.min;
    const T = this.time(e.tm);
    const [a, b] = this.placar;
    const p = this.nome(e.p);
    if (e.min >= 90) return { txt: pick(['Acréscimos! O tempo está acabando.', 'Último minuto: vale tudo agora!', 'Corre o relógio nos acréscimos!'], s), destaque: 'info' };
    if (e.min >= 80 && a === b) return { txt: pick(['Reta final e tudo igual. Quem vai arriscar?', 'Jogo amarrado nos minutos finais.'], s) };
    if (e.min - this.ultimoGolMin <= 4 && e.min > this.ultimoGolMin) return { txt: pick(['A torcida ainda comemora nas arquibancadas!', 'O gol mexeu com o jogo.'], s) };
    const atras = (e.tm === 0 && a < b) || (e.tm === 1 && b < a);
    if (atras) return { txt: pick([`${T} precisa reagir e vai para cima.`, `${T} busca o empate com a bola no pé.`], s) };
    const linhas = [`${T} troca passes com paciência.`, `${p} comanda a jogada pelo meio.`, `Boa movimentação do ${T}.`, `${T} gira a bola procurando espaço.`, `${p} pede a bola e organiza.`];
    return { txt: pick(linhas, s), menor: true };
  }
}

export function minutoTexto(e: MatchEvent): string {
  if (e.k === 'penalti_disputa') return 'pên';
  return e.min > 90 && e.k !== 'fim' ? `90+${e.min - 90}'` : `${e.min}'`;
}
