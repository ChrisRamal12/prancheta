import type { Club, Player, WorldState } from '../types';
import { rngFor, type Rng } from '../core/rng';
import { clamp } from '../core/math';
import { ratingAt } from '../player/attributes';
import { elencoProfissional } from '../ai/lineup';
import { humanosDoTime, noticia } from './news';

/**
 * Jornal da Prancheta: polêmicas e fofocas do dia sobre jogadores e técnicos, com humor de resenha.
 * São ficção do jogo e sempre leves (atrasos, visual, indiretas, dancinhas, recados), nunca nada ofensivo,
 * porque os nomes são de jogadores reais. Algumas mexem um pouco na moral ou na forma de quem foi citado.
 */

interface Pauta {
  titulo: string;
  texto: string;
  /** moral/forma do jogador citado */
  moral?: number;
  forma?: number;
}

const PAUTAS_JOGADOR: ((p: Player, c: Club, rng: Rng) => Pauta | null)[] = [
  (p, c) => ({ titulo: `${p.apelido} chega atrasado ao treino e culpa o GPS`, texto: `Segundo a assessoria do ${c.curto}, o aplicativo mandou ${p.apelido} para o CT do rival. A multa interna foi uma caixa de bombom para o elenco.`, forma: -2 }),
  (p, c) => ({ titulo: `${p.apelido} aparece com visual novo e divide a torcida`, texto: `O corte inédito de ${p.apelido} virou enquete nas redes do ${c.curto}. O barbeiro garante: "é tendência na Europa".`, moral: 3 }),
  (p, c) => (p.ritmo < 45 || p.insatisfeito ? { titulo: `${p.apelido} posta indireta depois de ficar no banco`, texto: `"Paciência tem limite", escreveu ${p.apelido}, acompanhado de um emoji de relógio. No ${c.curto}, ninguém confirma para quem era o recado.`, moral: -3 } : null),
  (p) => ({ titulo: `${p.apelido} promete gol e dancinha nova no próximo jogo`, texto: `O ensaio da comemoração já circula nos bastidores. Os companheiros pediram que ele treine finalização com a mesma dedicação.`, moral: 2 }),
  (p, c) => ({ titulo: `${p.apelido} esquece a chuteira e treina com a do roupeiro`, texto: `Dois números maiores, segundo testemunhas. Mesmo assim, ${p.apelido} fez dois gols no coletivo do ${c.curto}.` }),
  (p, c) => (p.pos !== 'GOL' ? { titulo: `${p.apelido} se oferece para jogar até no gol`, texto: `"Se o professor precisar, eu vou de luva", disse ${p.apelido}. O preparador de goleiros do ${c.curto} agradeceu e recusou educadamente.` } : null),
  (p, c) => (p.valor > 15_000_000 ? { titulo: `Empresário de ${p.apelido} fala em "sondagens da Europa e da Arábia"`, texto: `O ${c.curto} diz que não recebeu nada oficial. O empresário diz que "o telefone não para". O telefone, procurado, não comentou.`, moral: -2 } : null),
  (p, c) => ({ titulo: `${p.apelido} vence torneio de pênaltis contra as crianças da escolinha`, texto: `Placar apertado, 5 a 4. As crianças do ${c.curto} já pedem revanche e ${p.apelido} jura que deixou ganhar o primeiro.`, moral: 2 }),
  (p, c) => ({ titulo: `${p.apelido} adota um cachorro e ele já tem mais seguidores que o clube`, texto: `O vira-lata, batizado de "Gol", virou mascote informal do CT do ${c.curto}.`, moral: 3 }),
  (p, c) => (p.pers.temp >= 15 ? { titulo: `${p.apelido} discute com companheiro no rachão e o treino termina em abraço`, texto: `Testemunhas dizem que a briga foi por um lateral cobrado "no lugar errado". Dez minutos depois, os dois dividiam o mesmo açaí no refeitório do ${c.curto}.`, moral: -1 } : null),
  (p, c) => ({ titulo: `${p.apelido} encontra a mãe na arquibancada e faz "coração" depois do aquecimento`, texto: `A cena viralizou e a torcida do ${c.curto} adotou a dona da arquibancada como talismã.`, moral: 3 }),
  (p, c) => ({ titulo: `${p.apelido} perde no videogame para o roupeiro e paga o lanche do elenco`, texto: `O roupeiro do ${c.curto} está invicto há 14 jogos no console do CT e já fala em "aposentar ${p.apelido}".` }),
  (p, c) => ({ titulo: `${p.apelido} lança música no pagode do bairro e pede votos da torcida`, texto: `A faixa se chama "Ritmo de Jogo". Os companheiros do ${c.curto} dizem que o refrão é melhor que o cruzamento dele.`, moral: 2 }),
  (p, c) => (p.pos === 'GOL' ? { titulo: `${p.apelido} pega pênalti no treino e comemora como final de Copa`, texto: `O batedor, um garoto da base do ${c.curto}, pediu para não ter o nome divulgado.`, moral: 3 } : null),
  (p, c) => ({ titulo: `${p.apelido} usa chuteira cor-de-rosa e diz que ela "pede gol"`, texto: `A torcida do ${c.curto} já fez uma enquete: se ele marcar, a cor vira obrigatória no elenco.` }),
  (p, c) => ({ titulo: `${p.apelido} aprende a fazer café e agora serve o elenco toda manhã`, texto: `"Forte e sem açúcar, igual o meu jogo", explicou. No ${c.curto}, há quem prefira o da máquina.` }),
  (p, c) => ({ titulo: `${p.apelido} faz embaixadinha com laranja e o vídeo explode`, texto: `Foram 37 toques segundo os colegas do ${c.curto}, 52 segundo o próprio ${p.apelido}.`, moral: 2 }),
  (p, c) => (p.valor > 25_000_000 ? { titulo: `${p.apelido} é visto "por acaso" no aeroporto e a torcida do ${c.curto} entra em pânico`, texto: `Era só uma viagem para visitar a avó, garantiu a assessoria. A avó confirmou e mandou beijo para a torcida.` } : null),
];

const PAUTAS_TECNICO: ((nome: string, c: Club, rng: Rng) => Pauta | null)[] = [
  (n, c, rng) => (c.diretoria.confianca < 40 ? { titulo: `${n} pede paciência pela ${3 + rng.int(0, 6)}ª vez no mês`, texto: `"O trabalho está sendo feito", repetiu o técnico do ${c.curto}. A torcida já sabe o discurso de cor.` } : null),
  (n, c) => (c.diretoria.confianca < 30 ? { titulo: `Prestigiado: diretoria do ${c.curto} garante ${n} "até o próximo jogo"`, texto: `O presidente afirmou que o técnico está "100% mantido". Em off, alguns dirigentes já consultam a agenda de outros nomes.` } : null),
  (n, c) => ({ titulo: `${n} estreia prancheta nova e jura que agora vai`, texto: `A antiga, segundo o técnico do ${c.curto}, "estava com as jogadas do campeonato passado".` }),
  (n, _c) => ({ titulo: `${n} reclama do gramado: "parecia um tapete de academia"`, texto: `O comentário rendeu nota oficial do dono do estádio e um convite para ${n} testar o tapete pessoalmente.` }),
  (n, c) => ({ titulo: `${n} garante que o time "está bem treinado, só falta a bola entrar"`, texto: `A bola, procurada pela reportagem, preferiu não se manifestar. O ${c.curto} segue buscando a eficiência.` }),
  (n, c) => (c.organizada.humor < 30 ? { titulo: `Organizada do ${c.curto} estende faixa: "${n}, cadê o futebol?"`, texto: `O protesto foi pacífico e criativo. A faixa tinha até desenho de uma bola com lupa.` } : null),
  (n, c) => (c.organizada.humor > 75 ? { titulo: `Torcida do ${c.curto} já chama ${n} de "professor pardal"`, texto: `No bom sentido, garantem os torcedores: "cada invenção dele dá certo".` } : null),
  (n, c) => ({ titulo: `${n} treina pênaltis com o elenco e erra todos`, texto: `"Era para mostrar o que não fazer", explicou o técnico do ${c.curto}, sem convencer ninguém.` }),
  (n, c) => ({ titulo: `${n} usa a mesma camisa há cinco jogos por superstição`, texto: `A comissão técnica do ${c.curto} já pediu, com todo o respeito, que ela seja lavada antes do próximo clássico.` }),
  (n, c) => ({ titulo: `${n} aparece de chinelo na coletiva e explica: "o tênis está de castigo"`, texto: `O tênis, segundo o técnico do ${c.curto}, "não deu sorte no último jogo".` }),
];

/** Personagens com mais chance de aparecer: jogadores dos clubes grandes e do clube do humano. */
function sortearJogador(w: WorldState, clubes: Club[], rng: Rng): { p: Player; c: Club } | null {
  const c = clubes[Math.floor(rng.next() * clubes.length)];
  if (!c) return null;
  const el = elencoProfissional(w, c.id).sort((a, b) => ratingAt(b.a, b.pos) - ratingAt(a.a, a.pos)).slice(0, 18);
  const p = el[Math.floor(rng.next() * el.length)];
  return p ? { p, c } : null;
}

/** Pautas que já saíram há pouco (não repete a mesma piada nas próximas 12 resenhas). */
function recentes(w: WorldState): Set<string> {
  const out = new Set<string>();
  for (let i = w.noticias.length - 1, n = 0; i >= 0 && n < 12; i--) {
    const x = w.noticias[i];
    if (x.tipo !== 'polemica') continue;
    n++;
    if (x.pauta) out.add(x.pauta);
  }
  return out;
}

/** Uma pauta entre as que valem agora e não saíram há pouco. */
function escolher(rng: Rng, candidatas: (Pauta | null)[], prefixo: string, usadas: Set<string>): { pauta: Pauta; chave: string } | null {
  const ok = candidatas.map((pauta, i) => ({ chave: `${prefixo}${i}`, pauta })).filter((x): x is { chave: string; pauta: Pauta } => !!x.pauta && !usadas.has(x.chave));
  return ok.length ? ok[Math.floor(rng.next() * ok.length)] : null;
}

function publicar(w: WorldState, c: Club, pauta: Pauta, chave: string, p?: Player): void {
  if (p) {
    if (pauta.moral) p.moral = clamp(p.moral + pauta.moral, 5, 100);
    if (pauta.forma) p.forma = clamp(p.forma + pauta.forma, 0, 100);
  }
  // humanos: [] = só na aba "Todo o mundo"; do meu clube = também em "Para mim"
  noticia(w, 'polemica', pauta.titulo, pauta.texto, { times: [c.id], humanos: humanosDoTime(w, c.id), pauta: chave, jogador: p?.id });
}

/** Todo dia: uma pauta do mundo (às vezes) e, com chance menor, uma sobre o clube de cada técnico humano. */
export function jornalDoDia(w: WorldState): void {
  const rng = rngFor(w.seed, 'jornal', w.dia);
  const grandes = Object.values(w.clubs).filter((c) => c.rep >= 72);
  const humanos = Object.values(w.clubs).filter((c) => c.tecnico && w.coaches[c.tecnico]?.humano);
  // do mundo: mais ou menos um dia sim, um dia não
  if (grandes.length && rng.next() < 0.5) pauta(w, grandes, rng);
  for (const c of humanos) if (rng.next() < 0.1) pauta(w, [c], rng, true);
}

function pauta(w: WorldState, clubes: Club[], rng: Rng, doHumano = false): void {
  // técnico só nas pautas do mundo (o humano tem as dele, pela coletiva e pela torcida)
  if (!doHumano && rng.next() < 0.3) {
    const c = clubes[Math.floor(rng.next() * clubes.length)];
    const coach = c?.tecnico ? w.coaches[c.tecnico] : undefined;
    if (c && coach && !coach.humano) {
      const e = escolher(rng, PAUTAS_TECNICO.map((f) => f(coach.nome, c, rng)), 't', recentes(w));
      if (e) return publicar(w, c, e.pauta, e.chave);
    }
  }
  const s = sortearJogador(w, clubes, rng);
  if (!s) return;
  const e = escolher(rng, PAUTAS_JOGADOR.map((f) => f(s.p, s.c, rng)), 'j', recentes(w));
  if (e) publicar(w, s.c, e.pauta, e.chave, s.p);
}

/** Hat-trick vira manchete de resenha. */
export function noticiaHatTrick(w: WorldState, jogador: string, gols: number, time: string): void {
  const p = w.players[jogador];
  const c = w.clubs[time];
  if (!p || !c) return;
  noticia(w, 'polemica', `${p.apelido} faz ${gols} e já pede música no Fantástico`, `Depois dos ${gols} gols pelo ${c.curto}, ${p.apelido} levou a bola do jogo para casa e avisou que vai dormir abraçado com ela.`, { times: [time], humanos: humanosDoTime(w, time), jogador: p.id });
}
