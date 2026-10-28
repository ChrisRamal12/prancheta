import type { Club, Coach, EfeitoEntrevista, Entrevista, Fixture, OpcaoEntrevista, WorldState } from '../types';
import type { Rng } from '../core/rng';
import { clamp } from '../core/math';
import { nextId } from '../competition/progress';
import { elencoProfissional } from '../ai/lineup';
import { humanosDoTime, noticia, nomeTime } from '../news/news';

/**
 * Coletiva de imprensa depois do jogo: 2 ou 3 perguntas tiradas de um banco de temas conforme o que
 * aconteceu (resultado, goleada, clássico, expulsão, destaque, sequência, diretoria, organizada, mercado…).
 * Cada resposta mexe em elenco, torcida, diretoria, imprensa e reputação; algumas viram manchete
 * e outras citam um jogador (a moral dele sobe ou desce). Tudo com um pouco de humor de vestiário.
 */

export interface ContextoColetiva {
  w: WorldState;
  coach: Coach;
  club?: Club;
  time: string;
  adv: string;
  advNome: string;
  /** 1 vitória, 0 empate, -1 derrota */
  resultado: number;
  gp: number;
  gc: number;
  classico: boolean;
  /** melhor do meu time no jogo (nota) e pior */
  destaque?: { id: string; nome: string; gols: number };
  pior?: { id: string; nome: string };
  expulso?: { id: string; nome: string };
  /** últimos resultados do clube (mais recente primeiro) */
  sequencia: ('V' | 'E' | 'D')[];
  confianca: number;
  humorTorcida: number;
  janelaAberta: boolean;
}

interface Modelo {
  tema: string;
  quando: (c: ContextoColetiva) => boolean;
  /** jogador citado (quando a pergunta é sobre alguém) */
  jogador?: (c: ContextoColetiva) => { id: string; nome: string } | undefined;
  pergunta: (c: ContextoColetiva) => string;
  opcoes: (c: ContextoColetiva) => OpcaoEntrevista[];
}

const ef = (elenco: number, torcida: number, diretoria: number, imprensa: number, rep = 0): EfeitoEntrevista => ({ elenco, torcida, diretoria, imprensa, rep });

/** Primeira pergunta: sempre sobre o resultado (com variações para goleada e clássico). */
const RESULTADO: Modelo[] = [
  {
    tema: 'goleada',
    quando: (c) => c.resultado > 0 && c.gp - c.gc >= 3,
    pergunta: (c) => `${c.gp} a ${c.gc} no ${c.advNome}. Dá para dizer que foi um passeio, professor?`,
    opcoes: (c) => [
      { texto: 'Respeito o adversário. Foi um dia em que tudo deu certo.', efeito: ef(2, 1, 2, 3, 0.2), reacao: 'Resposta de manual. Os jornalistas anotaram e foram embora satisfeitos.' },
      { texto: 'Passeio é pouco. Hoje teve até city tour.', efeito: ef(3, 5, -1, -2, 0.3), reacao: 'A sala riu, a torcida amou e o técnico adversário não achou graça nenhuma.', manchete: `${c.coach.nome} provoca após goleada: "teve até city tour"` },
      { texto: 'Vou pedir para os jogadores guardarem alguns gols para o próximo jogo.', efeito: ef(4, 3, 0, 1, 0.2), reacao: 'O vestiário riu alto. O auxiliar já está contando quantos gols "sobraram".' },
    ],
  },
  {
    tema: 'classico',
    quando: (c) => c.classico,
    pergunta: (c) => (c.resultado > 0 ? `Vitória no clássico contra o ${c.advNome}. Que recado fica para o rival?` : c.resultado < 0 ? `Derrota no clássico. Como encarar a torcida depois de perder para o ${c.advNome}?` : `Empate no clássico com o ${c.advNome}. Quem saiu mais feliz?`),
    opcoes: (c) =>
      c.resultado > 0
        ? [
            { texto: 'Clássico é clássico. Hoje a cidade é nossa.', efeito: ef(2, 6, 1, 0, 0.3), reacao: 'A frase já virou figurinha no grupo da organizada.', manchete: `${c.coach.nome}: "hoje a cidade é nossa"` },
            { texto: 'Só mais três pontos. Respeito total ao rival.', efeito: ef(1, -1, 2, 3, 0.1), reacao: 'A imprensa elogiou a elegância. Parte da torcida queria mais sangue no olho.' },
            { texto: 'Recado? Mandei um áudio de 3 minutos para o técnico deles.', efeito: ef(3, 5, -2, -2, 0.2), reacao: 'Gargalhada geral. A diretoria pediu para você não repetir isso por escrito.' },
          ]
        : c.resultado < 0
          ? [
              { texto: 'Peço desculpas à torcida. Clássico não se perde assim.', efeito: ef(1, 4, 1, 2), reacao: 'O pedido de desculpas acalmou os ânimos. Um pouco.' },
              { texto: 'Perdemos um jogo, não o campeonato.', efeito: ef(2, -3, 1, 0), reacao: 'Frase correta, hora errada. A torcida queria ouvir outra coisa.' },
              { texto: 'O gramado deles parecia um tapete de academia.', efeito: ef(1, 1, -1, -3, -0.1), reacao: 'Ninguém comprou a desculpa do gramado. Virou meme.', manchete: `${c.coach.nome} culpa o gramado: "parecia tapete de academia"` },
            ]
          : [
              { texto: 'Os dois saíram com vontade de mais. Clássico equilibrado.', efeito: ef(1, 0, 1, 2), reacao: 'Resposta neutra. A sala bocejou com educação.' },
              { texto: 'Nós saímos mais felizes: eles jogaram em casa.', efeito: ef(2, 3, 0, -1, 0.1), reacao: 'A provocação de leve agradou a torcida.' },
              { texto: 'Empate em clássico é igual beijo na irmã.', efeito: ef(1, 2, -1, 1), reacao: 'A frase velha de boleiro arrancou risada até dos mais sérios.' },
            ],
  },
  {
    tema: 'vitoria',
    quando: (c) => c.resultado > 0,
    pergunta: (c) => `Professor, a vitória sobre o ${c.advNome} muda o patamar do time?`,
    opcoes: () => [
      { texto: 'O grupo merece todos os elogios. Trabalho de todos.', efeito: ef(4, 1, 1, 2, 0.2), reacao: 'O elenco gostou de dividir os méritos.' },
      { texto: 'Ainda não fizemos nada. Pés no chão.', efeito: ef(1, 0, 2, 1, 0.1), reacao: 'A diretoria aprovou o discurso. A torcida achou meio sem sal.' },
      { texto: 'Somos favoritos ao título, sem dúvida.', efeito: ef(2, 4, -1, -2, 0.3), reacao: 'A torcida já está fazendo bandeira. A imprensa guardou o recorte para cobrar depois.' },
      { texto: 'Muda. Agora até minha sogra me cumprimenta.', efeito: ef(3, 2, 0, 2, 0.1), reacao: 'Risada geral na sala. O vídeo da coletiva rodou nas redes.' },
    ],
  },
  {
    tema: 'derrota',
    quando: (c) => c.resultado < 0,
    pergunta: (c) => `A derrota para o ${c.advNome} preocupa? O seu cargo está ameaçado?`,
    opcoes: (c) => [
      { texto: 'Assumo a responsabilidade. A culpa é minha.', efeito: ef(3, 1, 0, 2), reacao: 'O vestiário respeitou. Técnico que segura a bronca ganha o grupo.' },
      { texto: 'Alguns jogadores precisam render mais.', efeito: ef(-5, 2, 1, 0, -0.1), reacao: 'A torcida concordou. O vestiário ficou um silêncio daqueles.' },
      { texto: 'A arbitragem decidiu o jogo.', efeito: ef(1, 3, -1, -4, -0.2), reacao: 'Desculpa clássica. A federação anotou seu nome num caderninho.', manchete: `${c.coach.nome} detona a arbitragem após derrota para o ${c.advNome}` },
      { texto: 'Meu cargo está tão firme quanto a internet do CT.', efeito: ef(2, 1, -2, 2), reacao: 'A sala riu. O presidente, que paga a internet do CT, nem tanto.' },
    ],
  },
  {
    tema: 'empate',
    quando: () => true,
    pergunta: (c) => `Empate com o ${c.advNome}: resultado justo?`,
    opcoes: () => [
      { texto: 'Faltou capricho na finalização, vamos corrigir.', efeito: ef(1, 1, 1, 1), reacao: 'Resposta segura. Ninguém reclamou, ninguém se empolgou.' },
      { texto: 'Ponto importante contra um time forte.', efeito: ef(2, -1, 1, 0), reacao: 'O elenco gostou; a torcida queria os três pontos.' },
      { texto: 'Prefiro não comentar.', efeito: ef(0, -1, 0, -3, -0.1), reacao: 'A imprensa odiou. "Prefiro não comentar" virou o título da matéria.' },
      { texto: 'Justo para o meu coração, que não aguentava mais.', efeito: ef(2, 2, 0, 2), reacao: 'Rendeu boas risadas e um carinho da torcida.' },
    ],
  },
];

/** Demais perguntas: só entram se o assunto aconteceu (um de cada tema por coletiva). */
const CONTEXTO: Modelo[] = [
  {
    tema: 'destaque',
    quando: (c) => !!c.destaque && c.resultado >= 0,
    jogador: (c) => c.destaque,
    pergunta: (c) => (c.destaque!.gols >= 2 ? `${c.destaque!.nome} fez ${c.destaque!.gols} gols hoje. Ele já merece seleção?` : `${c.destaque!.nome} foi o melhor em campo. Qual o segredo?`),
    opcoes: (c) => [
      { texto: `${c.destaque!.nome} é craque. Seleção é questão de tempo.`, efeito: ef(1, 2, 0, 1, 0.1), jogador: 10, reacao: `${c.destaque!.nome} saiu da sala sorrindo de orelha a orelha.` },
      { texto: 'Mérito do coletivo. Ninguém ganha sozinho.', efeito: ef(3, 0, 1, 1), jogador: -2, reacao: `O grupo gostou. ${c.destaque!.nome} esperava um elogio um pouquinho maior.` },
      { texto: 'O segredo é a feijoada de quinta no CT.', efeito: ef(3, 2, 0, 2), jogador: 4, reacao: 'A cozinheira do CT virou celebridade. A feijoada de quinta agora é lei.', manchete: `${c.coach.nome} revela segredo do ${c.club?.curto ?? 'time'}: a feijoada de quinta` },
    ],
  },
  {
    tema: 'pior',
    quando: (c) => !!c.pior && c.resultado <= 0,
    jogador: (c) => c.pior,
    pergunta: (c) => `${c.pior!.nome} foi muito mal hoje. Ele continua entre os titulares?`,
    opcoes: (c) => [
      { texto: 'Confio nele. Todo mundo tem dia ruim.', efeito: ef(3, -1, 0, 1), jogador: 8, reacao: `${c.pior!.nome} agradeceu o apoio no vestiário.` },
      { texto: 'Vou avaliar. Ninguém tem vaga garantida.', efeito: ef(0, 2, 1, 1), jogador: -4, reacao: 'Resposta dura, mas justa. O banco ficou de orelha em pé.' },
      { texto: 'Hoje ele jogou de óculos escuros. Vamos conversar.', efeito: ef(-2, 3, 0, 2), jogador: -9, reacao: `A sala gargalhou. ${c.pior!.nome}, nem um pouco.`, manchete: `${c.coach.nome} sobre ${c.pior!.nome}: "jogou de óculos escuros"` },
    ],
  },
  {
    tema: 'expulsao',
    quando: (c) => !!c.expulso,
    jogador: (c) => c.expulso,
    pergunta: (c) => `A expulsão de ${c.expulso!.nome} complicou o jogo. Ele vai ser punido?`,
    opcoes: (c) => [
      { texto: 'Vai pagar multa interna. Desfalcou o time.', efeito: ef(-1, 2, 2, 2), jogador: -8, reacao: 'A diretoria aplaudiu a firmeza.' },
      { texto: 'Foi um lance de jogo. A arbitragem exagerou.', efeito: ef(2, 2, -1, -3), jogador: 6, reacao: `${c.expulso!.nome} se sentiu protegido. A arbitragem, nem tanto.` },
      { texto: 'Ele vai cumprir a suspensão lavando as bolas do treino.', efeito: ef(2, 3, 1, 2), jogador: -3, reacao: 'A punição criativa virou assunto no programa de domingo.', manchete: `Punição criativa: ${c.expulso!.nome} vai lavar as bolas do treino` },
    ],
  },
  {
    tema: 'sequencia_ruim',
    quando: (c) => c.sequencia.slice(0, 3).filter((x) => x === 'D').length >= 2,
    pergunta: () => 'São várias derrotas recentes. O que mudou no time?',
    opcoes: (c) => [
      { texto: 'Nada mudou no trabalho. A fase vai virar.', efeito: ef(2, -2, -1, 0), reacao: 'Confiante, mas a torcida queria ouvir um plano.' },
      { texto: 'Vou mexer no time. Quem não render, sai.', efeito: ef(-3, 3, 2, 1), reacao: 'Recado dado. Os titulares saíram do CT pensativos.' },
      { texto: 'Já chamei até benzedeira para o CT.', efeito: ef(3, 2, -1, 2), reacao: 'A sala riu. Dizem que a benzedeira cobrou em Pix.', manchete: `Fase ruim: ${c.coach.nome} chama benzedeira para o CT` },
    ],
  },
  {
    tema: 'sequencia_boa',
    quando: (c) => c.sequencia.length >= 3 && c.sequencia.slice(0, 3).every((x) => x === 'V'),
    pergunta: () => 'Três vitórias seguidas. Qual é o limite deste time?',
    opcoes: () => [
      { texto: 'O limite é o céu. E o céu é o título.', efeito: ef(2, 5, -1, -1, 0.2), reacao: 'Promessa grande. A torcida já está ensaiando a festa.' },
      { texto: 'Jogo a jogo. Não tem limite, tem trabalho.', efeito: ef(2, 1, 2, 2, 0.1), reacao: 'Discurso de técnico experiente. A diretoria adorou.' },
      { texto: 'Não sei, mas não vou trocar nem a meia da sorte.', efeito: ef(3, 3, 0, 2), reacao: 'O roupeiro confirmou: a meia não é lavada há três jogos.' },
    ],
  },
  {
    tema: 'diretoria',
    quando: (c) => !!c.club && c.confianca < 40,
    pergunta: () => 'Dizem que a diretoria já conversa com outros técnicos. Você se sente prestigiado?',
    opcoes: (c) => [
      { texto: 'Tenho total confiança da diretoria.', efeito: ef(1, 0, 3, -1), reacao: 'A diretoria respirou aliviada. A imprensa não acreditou muito.' },
      { texto: 'Se quiserem trocar, que falem na minha cara.', efeito: ef(2, 3, -5, 2), reacao: 'Frase forte. O presidente leu e não gostou.', manchete: `${c.coach.nome} manda recado à diretoria: "falem na minha cara"` },
      { texto: 'Prestigiado eu sou: até o porteiro me deu bom-dia hoje.', efeito: ef(2, 2, -1, 3), reacao: 'Bom humor na crise. A sala se rendeu.' },
    ],
  },
  {
    tema: 'torcida',
    quando: (c) => c.humorTorcida < 35,
    pergunta: () => 'A organizada protestou no CT. Que recado você manda para a torcida?',
    opcoes: () => [
      { texto: 'A torcida tem razão de cobrar. Vamos dar a resposta em campo.', efeito: ef(0, 5, 1, 1), reacao: 'A organizada baixou o tom. Por enquanto.' },
      { texto: 'Protesto não ganha jogo.', efeito: ef(1, -5, 0, 0), reacao: 'Péssima ideia. A próxima faixa vai ter o seu nome.' },
      { texto: 'Peço que gritem mais alto: o atacante não ouviu da última vez.', efeito: ef(-1, 3, 0, 2), reacao: 'A torcida riu. O atacante não.' },
    ],
  },
  {
    tema: 'mercado',
    quando: (c) => c.janelaAberta,
    pergunta: () => 'A janela está aberta. Vem reforço por aí?',
    opcoes: (c) => [
      { texto: 'Estamos atentos ao mercado, com responsabilidade.', efeito: ef(1, 0, 3, 1), reacao: 'A diretoria aprovou o "com responsabilidade".' },
      { texto: 'Pedi três reforços. Se vier um, já estou feliz.', efeito: ef(-1, 2, -2, 2), reacao: 'O elenco ficou se perguntando quem perde a vaga.' },
      { texto: 'Pedi um camisa 10. Me ofereceram um lateral de 36 anos.', efeito: ef(1, 3, -3, 3), reacao: 'Gargalhada na sala. O diretor de futebol pediu para conversar depois.', manchete: `"Pedi um 10, me ofereceram um lateral de 36 anos", ironiza ${c.coach.nome}` },
    ],
  },
  {
    tema: 'rival',
    quando: (c) => !c.classico && c.resultado > 0 && c.gp - c.gc >= 2,
    pergunta: (c) => `O técnico do ${c.advNome} disse que o seu time teve sorte. Quer responder?`,
    opcoes: (c) => [
      { texto: 'Não respondo provocação. Respeito o colega.', efeito: ef(1, 0, 1, 3, 0.1), reacao: 'Elegante. A imprensa elogiou o fair play.' },
      { texto: `Se foi sorte, que a gente tenha sorte de novo no returno.`, efeito: ef(2, 3, 0, 1, 0.1), reacao: 'Resposta afiada e educada. Ponto para você.' },
      { texto: `Sorte é ele ainda estar empregado.`, efeito: ef(2, 4, -2, -2, 0.1), reacao: `Pesado. O ${c.advNome} prometeu revanche.`, manchete: `${c.coach.nome} rebate rival: "sorte é ele ainda estar empregado"` },
    ],
  },
];

function embaralhar<T>(rng: Rng, xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Últimos resultados do clube (mais recente primeiro), contando o jogo que acabou. */
function sequencia(w: WorldState, time: string): ('V' | 'E' | 'D')[] {
  return Object.values(w.fixtures)
    .filter((f) => f.res && (f.casa === time || f.fora === time) && !w.comps[f.comp]?.base)
    .sort((a, b) => b.dia - a.dia)
    .slice(0, 5)
    .map((f) => {
      const casa = f.casa === time;
      const [a, b] = casa ? [f.res!.gc, f.res!.gf] : [f.res!.gf, f.res!.gc];
      if (a === b && f.res!.pc !== undefined) return (casa ? f.res!.pc > (f.res!.pf ?? 0) : (f.res!.pf ?? 0) > f.res!.pc) ? 'V' : 'D';
      return a > b ? 'V' : a < b ? 'D' : 'E';
    });
}

export function contextoColetiva(w: WorldState, coach: Coach, f: Fixture, time: string, resultado: number): ContextoColetiva {
  const casa = f.casa === time;
  const lado = casa ? 0 : 1;
  const r = f.res!;
  const adv = casa ? f.fora : f.casa;
  const nome = (id: string) => w.players[id]?.apelido ?? id;
  const meus = new Set(w.clubs[time]?.elenco ?? w.nations[time]?.convocados ?? []);
  const gols = new Map<string, number>();
  for (const g of r.gols) if (g.time === lado && !g.contra) gols.set(g.jogador, (gols.get(g.jogador) ?? 0) + 1);
  const notas = Object.entries(r.notas ?? {}).filter(([id]) => meus.has(id)) as [string, number][];
  notas.sort((a, b) => b[1] - a[1]);
  const top = notas[0];
  const fundo = notas.at(-1);
  const exp = r.cartoes.find((c) => c.vermelho && c.time === lado);
  const club = w.clubs[time];
  return {
    w,
    coach,
    club,
    time,
    adv,
    advNome: nomeTime(w, adv),
    resultado,
    gp: casa ? r.gc : r.gf,
    gc: casa ? r.gf : r.gc,
    classico: !!f.classico,
    destaque: top ? { id: top[0], nome: nome(top[0]), gols: gols.get(top[0]) ?? 0 } : undefined,
    pior: fundo && fundo[1] < 6 && fundo !== top ? { id: fundo[0], nome: nome(fundo[0]) } : undefined,
    expulso: exp ? { id: exp.jogador, nome: nome(exp.jogador) } : undefined,
    sequencia: sequencia(w, time),
    confianca: club?.diretoria.confianca ?? 60,
    humorTorcida: club?.organizada.humor ?? 50,
    janelaAberta: !!w.janelaAberta,
  };
}

/** Monta a coletiva (2 ou 3 perguntas) e põe na caixa de entrada do técnico. */
export function gerarColetiva(w: WorldState, coach: Coach, f: Fixture, time: string, resultado: number, rng: Rng): void {
  if (!coach.humano) return;
  const c = contextoColetiva(w, coach, f, time, resultado);
  const primeira = RESULTADO.find((m) => m.quando(c))!;
  const extras = embaralhar(rng, CONTEXTO.filter((m) => m.quando(c))).slice(0, rng.next() < 0.5 ? 1 : 2);
  const modelos = [primeira, ...extras];
  const coletiva = nextId(w, 'col');
  modelos.forEach((m, i) => {
    const alvo = m.jogador?.(c);
    const e: Entrevista = {
      id: nextId(w, 'ent'),
      humano: coach.humano!,
      dia: w.dia,
      pergunta: m.pergunta(c),
      opcoes: m.opcoes(c),
      coletiva,
      tema: m.tema,
      ordem: [i + 1, modelos.length],
      ...(alvo ? { jogador: alvo.id } : {}),
    };
    w.entrevistas.push(e);
  });
  if (w.entrevistas.length > 120) w.entrevistas.splice(0, w.entrevistas.length - 120);
}

/** Aplica a resposta: relações, reputação, moral do elenco e do jogador citado, e a manchete se houver. */
export function aplicarResposta(w: WorldState, e: Entrevista, opcao: number): OpcaoEntrevista {
  const o = e.opcoes[opcao];
  const coach = w.coaches[w.humans[e.humano].coach];
  const ef = o.efeito;
  coach.rel.elenco = clamp(coach.rel.elenco + ef.elenco, 0, 100);
  coach.rel.torcida = clamp(coach.rel.torcida + ef.torcida, 0, 100);
  coach.rel.diretoria = clamp(coach.rel.diretoria + ef.diretoria, 0, 100);
  coach.rel.imprensa = clamp(coach.rel.imprensa + ef.imprensa, 0, 100);
  coach.rep = clamp(coach.rep + ef.rep, 1, 99);
  const club = coach.clube ? w.clubs[coach.clube] : undefined;
  if (club) {
    club.diretoria.confianca = clamp(club.diretoria.confianca + ef.diretoria, 0, 100);
    club.organizada.humor = clamp(club.organizada.humor + ef.torcida * 1.5, 0, 100);
    for (const p of elencoProfissional(w, club.id)) p.moral = clamp(p.moral + ef.elenco * 0.6, 5, 100);
  }
  if (e.jogador && o.jogador) {
    const p = w.players[e.jogador];
    if (p) p.moral = clamp(p.moral + o.jogador, 5, 100);
  }
  if (o.manchete) {
    const time = coach.clube ?? coach.selecao;
    noticia(w, 'imprensa', o.manchete, `Na coletiva, ${coach.nome} respondeu: "${o.texto}"`, { times: time ? [time] : [], humanos: time ? humanosDoTime(w, time) : [e.humano] });
  }
  return o;
}
