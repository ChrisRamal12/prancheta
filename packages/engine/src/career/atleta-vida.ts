import type { CarreiraAtleta, EventoAtleta, Human, Player, WorldState } from '../types';
import { clamp, dpow } from '../core/math';
import { ageAt, toCivil } from '../core/date';
import { rngFor, type Rng } from '../core/rng';
import { PESOS_VET, ratingAt, roundSalario } from '../player/attributes';
import { noticia, fmtDinheiro } from '../news/news';

/**
 * Vida fora de campo do atleta (carreira de jogador): salário líquido, patrocínios, fama,
 * compras (bens), equipe pessoal (custo mensal) e as escolhas do dia a dia.
 * Os efeitos são reais: personal acelera a evolução, nutricionista recupera, fisioterapeuta encurta lesões etc.
 */

type Res = { ok: boolean; msg: string };
const OK = (msg: string): Res => ({ ok: true, msg });
const ERRO = (msg: string): Res => ({ ok: false, msg });

/** Desconto de IR + INSS sobre o salário (aproximado). */
export const DESCONTO_SALARIO = 0.27;
export const ALUGUEL = 1_500;

export interface ItemLoja {
  id: string;
  nome: string;
  desc: string;
  preco: number;
  /** pode comprar mais de uma vez */
  repetivel?: boolean;
  efeito: { moral?: number; fama?: number };
}

export const LOJA: ItemLoja[] = [
  { id: 'chuteira', nome: 'Chuteira de alta performance', desc: 'Conforto e confiança em campo.', preco: 2_500, efeito: { moral: 2 } },
  { id: 'videogame', nome: 'Videogame de última geração', desc: 'Para relaxar na concentração.', preco: 4_000, efeito: { moral: 3 } },
  { id: 'relogio', nome: 'Relógio importado', desc: 'Chama atenção nas fotos.', preco: 45_000, efeito: { moral: 3, fama: 2 } },
  { id: 'carro_popular', nome: 'Carro zero', desc: 'Chega de ônibus para o CT.', preco: 70_000, efeito: { moral: 4, fama: 1 } },
  { id: 'academia_casa', nome: 'Academia em casa', desc: 'Treino extra todo dia: evolução 4% mais rápida.', preco: 90_000, efeito: { moral: 2 } },
  { id: 'apartamento', nome: 'Apartamento próprio', desc: 'Sem aluguel: a moradia sai dos custos do mês.', preco: 600_000, efeito: { moral: 6 } },
  { id: 'carro_luxo', nome: 'Carro esportivo', desc: 'Para quem já chegou lá.', preco: 650_000, efeito: { moral: 8, fama: 4 } },
  { id: 'mansao', nome: 'Mansão com campo', desc: 'Sem aluguel e com estrutura de clube em casa.', preco: 4_500_000, efeito: { moral: 12, fama: 6 } },
  { id: 'doacao', nome: 'Doação ao projeto social da sua cidade', desc: 'A torcida reconhece quem não esquece as origens.', preco: 20_000, repetivel: true, efeito: { moral: 3, fama: 4 } },
];

export interface Profissional {
  id: string;
  nome: string;
  desc: string;
  /** custo mensal fixo (R$) ou fração do salário */
  custo: number;
  pctSalario?: number;
}

export const STAFF: Profissional[] = [
  { id: 'personal', nome: 'Personal trainer', desc: 'Evolução 8% mais rápida e menos lesões no treino forte.', custo: 6_000 },
  { id: 'nutricionista', nome: 'Nutricionista', desc: 'Recupera +2 de condição física por dia.', custo: 4_000 },
  { id: 'fisioterapeuta', nome: 'Fisioterapeuta', desc: 'Volta de lesão cerca de 30% mais rápido.', custo: 5_000 },
  { id: 'psicologo', nome: 'Psicólogo do esporte', desc: 'A moral nunca cai abaixo de 45.', custo: 4_000 },
  { id: 'assessor', nome: 'Assessor de imprensa', desc: 'Mais fama todo mês e patrocínios 20% maiores.', custo: 5_000 },
  { id: 'empresario', nome: 'Empresário de peso', desc: 'Mais propostas e salários 10% maiores nas transferências.', custo: 0, pctSalario: 0.08 },
];

export const temStaff = (at: CarreiraAtleta, id: string) => !!at.staff?.includes(id);
export const temBem = (at: CarreiraAtleta, id: string) => !!at.bens?.includes(id);

/** Moradia e dia a dia acompanham o salário: no começo é o alojamento do clube; casa própria zera a moradia. */
export function custoVida(at: CarreiraAtleta, liquido: number): { moradia: number; estilo: number } {
  const propria = temBem(at, 'apartamento') || temBem(at, 'mansao');
  return {
    moradia: propria ? 0 : roundSalario(clamp(liquido * 0.25, 300, ALUGUEL * 6)),
    estilo: roundSalario(Math.max(250, liquido * 0.12)),
  };
}

export function custoStaff(p: Player, s: Profissional): number {
  return s.pctSalario ? roundSalario(p.contrato.salario * s.pctSalario) : s.custo;
}

/** Saves do primeiro beta não tinham a vida fora de campo. */
export function garantirVida(at: CarreiraAtleta): void {
  at.saldo ??= 3_000;
  at.fama ??= 5;
  at.bens ??= [];
  at.staff ??= [];
  at.patrocinios ??= [];
  at.extrato ??= [];
  at.extrasMes ??= 0;
}

function ajustar(w: WorldState, at: CarreiraAtleta, p: Player, e: { moral?: number; conf?: number; forma?: number; fama?: number; saldo?: number; cond?: number }): void {
  if (e.moral) p.moral = clamp(p.moral + e.moral, 5, 100);
  if (e.conf) p.confTec = clamp((p.confTec ?? 50) + e.conf, 5, 95);
  if (e.forma) p.forma = clamp(p.forma + e.forma, 0, 100);
  if (e.cond) p.cond = clamp(p.cond + e.cond, 20, 100);
  if (e.fama) at.fama = clamp((at.fama ?? 5) + e.fama, 0, 100);
  if (e.saldo) {
    at.saldo = (at.saldo ?? 0) + e.saldo;
    at.extrasMes = (at.extrasMes ?? 0) + e.saldo;
  }
  void w;
}

// ───────────── compras e equipe ─────────────

export function comprar(w: WorldState, h: Human, p: Player, id: string): Res {
  const at = h.atleta!;
  garantirVida(at);
  const item = LOJA.find((x) => x.id === id);
  if (!item) return ERRO('Item inexistente.');
  if (!item.repetivel && temBem(at, id)) return ERRO('Você já tem isso.');
  if ((at.saldo ?? 0) < item.preco) return ERRO(`Saldo insuficiente: faltam ${fmtDinheiro(item.preco - (at.saldo ?? 0))}.`);
  ajustar(w, at, p, { saldo: -item.preco, moral: item.efeito.moral, fama: item.efeito.fama });
  if (!item.repetivel) at.bens!.push(id);
  return OK(`${item.nome}: comprado!`);
}

export function contratarStaff(w: WorldState, h: Human, p: Player, id: string, contratar: boolean): Res {
  const at = h.atleta!;
  garantirVida(at);
  const s = STAFF.find((x) => x.id === id);
  if (!s) return ERRO('Profissional inexistente.');
  if (!contratar) {
    at.staff = at.staff!.filter((x) => x !== id);
    return OK(`${s.nome} dispensado.`);
  }
  if (temStaff(at, id)) return ERRO('Já faz parte da sua equipe.');
  const custo = custoStaff(p, s);
  if ((at.saldo ?? 0) < custo) return ERRO(`Você precisa de ao menos ${fmtDinheiro(custo)} em caixa para o primeiro mês.`);
  at.staff!.push(id);
  void w;
  return OK(`${s.nome} contratado (${fmtDinheiro(custo)}/mês).`);
}

// ───────────── mês: salário, patrocínios, custos e fama ─────────────

export function mensalAtleta(w: WorldState, h: Human, at: CarreiraAtleta, p: Player): void {
  garantirVida(at);
  const { y, m } = toCivil(w.dia - 1);
  const mes = `${y}-${String(m).padStart(2, '0')}`;
  const salario = p.clube ? Math.round(p.contrato.salario * (1 - DESCONTO_SALARIO)) : 0;
  at.patrocinios = at.patrocinios!.filter((x) => x.fim > w.dia);
  const patrocinio = at.patrocinios.reduce((a, x) => a + x.valorMes, 0);
  const { moradia, estilo } = custoVida(at, salario);
  const equipe = at.staff!.reduce((a, id) => a + custoStaff(p, STAFF.find((s) => s.id === id)!), 0);
  const gastos = moradia + estilo + equipe;
  at.saldo = (at.saldo ?? 0) + salario + patrocinio - gastos;
  at.extrato!.push({ mes, salario, patrocinio, gastos, extras: at.extrasMes ?? 0, saldo: at.saldo });
  if (at.extrato!.length > 24) at.extrato!.splice(0, at.extrato!.length - 24);
  at.extrasMes = 0;
  if (at.saldo < 0 && at.staff!.length) {
    at.staff = [];
    noticia(w, 'carreira', 'Contas no vermelho', 'Sem dinheiro para pagar a equipe pessoal, você dispensou todos os profissionais. Controle os gastos!', { humanos: [h.id] });
  }
  // fama: clube, nível, gols, notas, seleção e títulos (com o assessor, um pouco mais)
  const club = p.clube ? w.clubs[p.clube] : undefined;
  const recentes = at.jogos.filter((j) => j.nota !== undefined && w.dia - j.dia <= 90);
  const media = recentes.length ? recentes.reduce((a, j) => a + (j.nota ?? 0), 0) / recentes.length : 6.3;
  const golsAno = Object.entries(p.temp).reduce((a, [, st]) => a + st.g, 0);
  const alvo = (club?.rep ?? 20) * 0.3 + Math.max(0, ratingAt(p.a, p.pos) - 50) * 0.7 + (p.sel.j > 0 ? 12 : 0) + Math.min(12, golsAno * 0.4) + (media - 6.5) * 8 + Math.min(10, p.car.titulos * 2);
  at.fama = Math.round(clamp((at.fama ?? 5) + (alvo - (at.fama ?? 5)) * 0.15 + (temStaff(at, 'assessor') ? 1.5 : 0), 0, 100) * 10) / 10;
}

// ───────────── escolhas (dilemas) ─────────────

interface Ctx {
  w: WorldState;
  h: Human;
  at: CarreiraAtleta;
  p: Player;
  rng: Rng;
}

interface DefEvento {
  id: string;
  /** peso do sorteio (0 = não pode aparecer agora) */
  peso: (c: Ctx) => number;
  montar: (c: Ctx) => Omit<EventoAtleta, 'id' | 'prazo'>;
  /** efeito de cada opção; devolve a mensagem do resultado */
  escolher: (c: Ctx, opcao: number, ev: EventoAtleta) => string;
}

const MARCAS = ['Chuteiras Arrancada', 'Isotônico Fôlego', 'Banco Virada', 'Óculos Visão', 'Fone Torcida', 'App Placar', 'Energético Raça'];

/** Valor mensal de patrocínio pela fama (≈ R$ 2 mil com fama 20, R$ 25 mil com 50, R$ 270 mil com 80). */
export function valorPatrocinio(fama: number, assessor: boolean): number {
  return roundSalario(200 * dpow(1.083, fama) * (assessor ? 1.2 : 1));
}

const EVENTOS: DefEvento[] = [
  {
    id: 'festa',
    peso: () => 1,
    montar: () => ({
      titulo: 'Festa na véspera do jogo',
      texto: 'Um companheiro de elenco faz aniversário e chamou todo mundo para uma festa hoje à noite.',
      opcoes: [
        { texto: 'Ir à festa', dica: 'moral sobe, mas o corpo sente (e o técnico pode ficar sabendo)' },
        { texto: 'Ficar em casa descansando', dica: 'recupera e passa boa imagem' },
      ],
    }),
    escolher: ({ w, at, p, rng }, o) => {
      if (o === 0) {
        ajustar(w, at, p, { moral: 6, forma: -8, cond: -10 });
        if (rng.chance(0.35)) {
          ajustar(w, at, p, { conf: -6 });
          return 'A festa foi ótima… mas fotos vazaram e o técnico não gostou nada.';
        }
        return 'Noite animada com o grupo. Amanhã o corpo vai cobrar.';
      }
      ajustar(w, at, p, { cond: 5, conf: 1 });
      return 'Você descansou. O técnico reparou na sua postura.';
    },
  },
  {
    id: 'hospital',
    peso: () => 0.8,
    montar: () => ({
      titulo: 'Visita a um hospital infantil',
      texto: 'Um torcedor mirim internado pediu para conhecer você. O clube pergunta se dá para ir amanhã.',
      opcoes: [{ texto: 'Ir com prazer', dica: 'fama e moral' }, { texto: 'Não tenho como ir' }],
    }),
    escolher: ({ w, at, p }, o) => {
      if (o === 0) {
        ajustar(w, at, p, { fama: 3, moral: 4 });
        return 'A visita emocionou todo mundo e rodou as redes sociais.';
      }
      ajustar(w, at, p, { fama: -1 });
      return 'O clube mandou outro jogador.';
    },
  },
  {
    id: 'imprensa_banco',
    peso: ({ at }) => (at.jogos.slice(-3).length === 3 && at.jogos.slice(-3).every((j) => !j.titular) ? 2 : 0),
    montar: () => ({
      titulo: 'Repórter pergunta sobre o banco',
      texto: '“Você tem sido reserva. Acha que merece mais chances?”',
      opcoes: [
        { texto: 'Elogiar o grupo e o técnico', dica: 'o técnico gosta' },
        { texto: 'Dizer que merece jogar', dica: 'a torcida gosta, o técnico não' },
        { texto: 'Desconversar' },
      ],
    }),
    escolher: ({ w, at, p }, o) => {
      if (o === 0) {
        ajustar(w, at, p, { conf: 4 });
        return 'Resposta madura. O técnico comentou no vestiário.';
      }
      if (o === 1) {
        ajustar(w, at, p, { conf: -6, fama: 2, moral: 2 });
        return 'A frase virou manchete. O técnico não gostou.';
      }
      return 'Você saiu pela tangente. Ninguém deu bola.';
    },
  },
  {
    id: 'treino_extra',
    peso: () => 1.2,
    montar: () => ({
      titulo: 'Treino extra',
      texto: 'O treino acabou, mas o preparador topa ficar mais uma hora com você no campo.',
      opcoes: [{ texto: 'Ficar e treinar mais', dica: 'melhora um atributo, cansa' }, { texto: 'Ir para casa descansar' }],
    }),
    escolher: ({ w, at, p, rng }, o) => {
      if (o === 1) {
        ajustar(w, at, p, { cond: 4 });
        return 'Descanso também é treino.';
      }
      // melhora um dos atributos que mais pesam na posição
      const pesos = PESOS_VET[p.pos];
      const chave = pesos.map((v, i) => ({ v, i })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 5);
      const alvo = rng.pick(chave).i;
      const ganho = temStaff(at, 'personal') ? 0.9 : 0.6;
      p.a[alvo] = clamp(Math.round((p.a[alvo] + ganho) * 100) / 100, 1, 99);
      ajustar(w, at, p, { cond: -8 });
      return `Hora a mais de campo: ${['finalização', 'cabeceio', 'passe', 'cruzamento', 'drible', 'técnica', 'desarme', 'marcação', 'visão', 'decisão', 'posicionamento', 'garra', 'liderança', 'compostura', 'velocidade', 'resistência', 'força', 'agilidade', 'reflexos', 'jogo de mãos', 'saída do gol'][alvo]} melhorou um pouco.`;
    },
  },
  {
    id: 'briga',
    peso: () => 0.6,
    montar: () => ({
      titulo: 'Discussão no treino',
      texto: 'Depois de uma dividida forte, um veterano partiu para cima de você na frente de todo mundo.',
      opcoes: [{ texto: 'Pedir desculpas e seguir', dica: 'bom para o grupo' }, { texto: 'Bater de frente', dica: 'ganha respeito de uns, irrita o técnico' }],
    }),
    escolher: ({ w, at, p }, o) => {
      if (o === 0) {
        ajustar(w, at, p, { moral: 2, conf: 1 });
        return 'Clima resolvido. O veterano até elogiou sua atitude.';
      }
      ajustar(w, at, p, { conf: -5, moral: -3, fama: 1 });
      return 'O bate-boca terminou com os dois afastados do treino.';
    },
  },
  {
    id: 'viral',
    peso: ({ at }) => (at.jogos.at(-1)?.g ? 2.5 : 0),
    montar: () => ({
      titulo: 'Seu gol viralizou',
      texto: 'O vídeo do seu último gol passou de um milhão de visualizações.',
      opcoes: [{ texto: 'Postar e curtir o momento', dica: 'fama' }, { texto: 'Manter o foco no próximo jogo', dica: 'o técnico gosta' }],
    }),
    escolher: ({ w, at, p }, o) => {
      if (o === 0) {
        ajustar(w, at, p, { fama: 5, moral: 3 });
        return 'Seguidores novos chegando aos milhares.';
      }
      ajustar(w, at, p, { conf: 2 });
      return 'Cabeça no lugar: o técnico elogiou o foco.';
    },
  },
  {
    id: 'familia',
    peso: ({ at }) => ((at.saldo ?? 0) >= 8_000 ? 0.7 : 0),
    montar: ({ at }) => {
      const valor = roundSalario(Math.min(150_000, (at.saldo ?? 0) * 0.3));
      return {
        titulo: 'A família precisa de ajuda',
        texto: `Seus pais querem reformar a casa onde você cresceu. A obra sai por ${fmtDinheiro(valor)}.`,
        opcoes: [{ texto: `Pagar a reforma (${fmtDinheiro(valor)})`, dica: 'moral alta' }, { texto: 'Agora não dá', dica: 'moral cai' }],
        dados: { valor },
      };
    },
    escolher: ({ w, at, p }, o, ev) => {
      if (o === 0) {
        const valor = Number(ev.dados?.valor ?? 0);
        if ((at.saldo ?? 0) < valor) return 'O dinheiro não deu. Fica para a próxima.';
        ajustar(w, at, p, { saldo: -valor, moral: 8 });
        return 'A casa ficou nova e a família não para de falar de você.';
      }
      ajustar(w, at, p, { moral: -4 });
      return 'Eles entenderam, mas ficou um clima.';
    },
  },
  {
    id: 'live',
    peso: ({ at }) => ((at.fama ?? 0) >= 10 ? 1 : 0.3),
    montar: ({ at }) => {
      const cache = roundSalario(800 + (at.fama ?? 0) * 180);
      return {
        titulo: 'Convite para uma live',
        texto: `Um streamer famoso quer você numa live de videogame. Cachê de ${fmtDinheiro(cache)}.`,
        opcoes: [{ texto: 'Aceitar', dica: 'dinheiro e fama, cansa um pouco' }, { texto: 'Recusar' }],
        dados: { cache },
      };
    },
    escolher: ({ w, at, p }, o, ev) => {
      if (o === 0) {
        ajustar(w, at, p, { saldo: Number(ev.dados?.cache ?? 0), fama: 2, cond: -3 });
        return 'A live bombou e o cachê caiu na conta.';
      }
      return 'Você preferiu descansar.';
    },
  },
  {
    id: 'investimento',
    peso: ({ at }) => ((at.saldo ?? 0) >= 30_000 ? 0.6 : 0),
    montar: ({ at }) => {
      const valor = roundSalario((at.saldo ?? 0) * 0.25);
      return {
        titulo: 'Proposta de sociedade',
        texto: `Um amigo de infância quer abrir uma hamburgueria com seu nome e pede ${fmtDinheiro(valor)}.`,
        opcoes: [{ texto: `Investir ${fmtDinheiro(valor)}`, dica: 'pode dobrar… ou sumir' }, { texto: 'Recusar' }],
        dados: { valor },
      };
    },
    escolher: ({ w, at, p, rng }, o, ev) => {
      if (o === 1) return 'Você preferiu não arriscar.';
      const valor = Number(ev.dados?.valor ?? 0);
      if ((at.saldo ?? 0) < valor) return 'O dinheiro não deu. Seu amigo achou outro sócio.';
      if (rng.chance(0.45)) {
        ajustar(w, at, p, { saldo: Math.round(valor * 1.2), moral: 4, fama: 1 });
        return `A hamburgueria virou sucesso: você recebeu ${fmtDinheiro(Math.round(valor * 2.2))} de volta.`;
      }
      ajustar(w, at, p, { saldo: -valor, moral: -5 });
      return 'O negócio fechou em seis meses. O dinheiro foi embora.';
    },
  },
  {
    id: 'patrocinio',
    peso: ({ at }) => ((at.fama ?? 0) >= 18 && (at.patrocinios?.length ?? 0) < 3 ? 1.6 : 0),
    montar: ({ at, rng }) => {
      const marca = rng.pick(MARCAS.filter((m) => !at.patrocinios?.some((x) => x.marca === m)));
      const valorMes = valorPatrocinio(at.fama ?? 0, temStaff(at, 'assessor'));
      return {
        titulo: 'Proposta de patrocínio',
        texto: `A ${marca} quer você como garoto-propaganda: ${fmtDinheiro(valorMes)} por mês durante 12 meses.`,
        opcoes: [{ texto: 'Assinar', dica: 'dinheiro todo mês' }, { texto: 'Recusar' }],
        dados: { marca, valorMes },
      };
    },
    escolher: ({ w, at, p }, o, ev) => {
      if (o === 1) return 'Você recusou o patrocínio.';
      garantirVida(at);
      at.patrocinios!.push({ id: `pat${w.dia}`, marca: String(ev.dados?.marca), valorMes: Number(ev.dados?.valorMes ?? 0), fim: w.dia + 365 });
      ajustar(w, at, p, { fama: 1, moral: 3 });
      return `Contrato com a ${ev.dados?.marca} assinado!`;
    },
  },
  {
    id: 'rival',
    peso: ({ at }) => ((at.fama ?? 0) >= 15 ? 0.7 : 0.2),
    montar: () => ({
      titulo: 'Provocação nas redes',
      texto: 'A torcida rival encheu seu perfil de memes depois da última partida.',
      opcoes: [{ texto: 'Responder à altura', dica: 'fama, mas o técnico não curte' }, { texto: 'Ignorar' }],
    }),
    escolher: ({ w, at, p }, o) => {
      if (o === 0) {
        ajustar(w, at, p, { fama: 3, conf: -3 });
        return 'Sua resposta virou meme também. A diretoria pediu mais cuidado.';
      }
      ajustar(w, at, p, { conf: 1, moral: -1 });
      return 'Você deixou passar.';
    },
  },
  {
    id: 'sacrificio',
    peso: ({ p }) => (p.lesao && p.lesao.dias <= 8 && p.lesao.dias >= 3 ? 3 : 0),
    montar: ({ p }) => ({
      titulo: 'Jogar no sacrifício?',
      texto: `Faltam ${p.lesao?.dias} dias para você se recuperar. Dá para acelerar e pedir para jogar antes.`,
      opcoes: [{ texto: 'Acelerar a volta', dica: 'arriscado: pode piorar' }, { texto: 'Respeitar o departamento médico' }],
    }),
    escolher: ({ w, at, p, rng }, o) => {
      if (o === 1 || !p.lesao) return 'Paciência: você volta 100%.';
      if (rng.chance(0.4)) {
        p.lesao.dias += 12;
        ajustar(w, at, p, { moral: -6 });
        return 'A lesão voltou mais forte. Mais 12 dias fora.';
      }
      p.lesao.dias = Math.max(1, p.lesao.dias - 4);
      ajustar(w, at, p, { conf: 4 });
      return 'Deu certo: você volta antes e o técnico valorizou a entrega.';
    },
  },
  {
    id: 'capa',
    peso: ({ at }) => {
      const j = at.jogos.at(-1);
      return j && ((j.nota ?? 0) >= 8 || j.g >= 2) ? 2.5 : 0;
    },
    montar: () => ({
      titulo: 'Convite para a capa de uma revista',
      texto: 'Depois da última atuação, uma revista esportiva quer você na capa e um ensaio de fotos no dia de folga.',
      opcoes: [{ texto: 'Fazer o ensaio', dica: 'fama e moral, mas gasta a folga' }, { texto: 'Recusar e focar no treino', dica: 'o técnico gosta' }],
    }),
    escolher: ({ w, at, p }, o) => {
      if (o === 0) {
        ajustar(w, at, p, { fama: 4, moral: 3, cond: -4 });
        return 'A capa fez sucesso e seus seguidores dispararam.';
      }
      ajustar(w, at, p, { conf: 3 });
      return 'Você ficou no CT. O técnico anotou a postura.';
    },
  },
  {
    id: 'mentoria',
    peso: ({ w, p }) => (ageAt(p.nasc, w.dia) >= 26 ? 0.9 : 0),
    montar: () => ({
      titulo: 'Garoto da base pede conselhos',
      texto: 'Um jovem da base, ansioso por espaço, te procurou depois do treino para pedir dicas de posicionamento.',
      opcoes: [{ texto: 'Ficar e ensinar', dica: 'moral e boa imagem no vestiário' }, { texto: 'Dizer que está sem tempo' }],
    }),
    escolher: ({ w, at, p }, o) => {
      if (o === 0) {
        ajustar(w, at, p, { moral: 4, conf: 2, fama: 1 });
        return 'O garoto agradeceu em público. O elenco comentou que você é um líder.';
      }
      ajustar(w, at, p, { moral: -1 });
      return 'O garoto entendeu, mas ficou um clima estranho.';
    },
  },
  {
    id: 'arbitro',
    peso: ({ at }) => (at.jogos.at(-1)?.resultado === 'D' ? 1.8 : 0.2),
    montar: () => ({
      titulo: 'Lance polêmico com o árbitro',
      texto: 'Você reclamou muito de uma marcação no último jogo e o vídeo rodou a internet. A federação pode abrir um processo.',
      opcoes: [{ texto: 'Pedir desculpas publicamente', dica: 'evita punição' }, { texto: 'Sustentar o que disse', dica: 'torcida apoia, mas é arriscado' }],
    }),
    escolher: ({ w, at, p, rng }, o) => {
      if (o === 0) {
        ajustar(w, at, p, { conf: 3, fama: -1 });
        return 'Você pediu desculpas e o caso morreu ali.';
      }
      if (rng.chance(0.45)) {
        ajustar(w, at, p, { conf: -5, moral: -3, fama: 1 });
        return 'A federação multou você e o clube ficou irritado.';
      }
      ajustar(w, at, p, { fama: 3, moral: 2 });
      return 'Nada aconteceu e a torcida adorou a atitude.';
    },
  },
  {
    id: 'sondagem',
    peso: ({ at }) => ((at.fama ?? 0) >= 25 ? 1.2 : 0),
    montar: () => ({
      titulo: 'Rumor de interesse do exterior',
      texto: 'Um jornal europeu publicou que você está na mira de um grande clube. A imprensa quer saber se você vai ficar.',
      opcoes: [{ texto: 'Dizer que está aberto a propostas', dica: 'fama, mas o clube estranha' }, { texto: 'Declarar amor ao clube', dica: 'o técnico e a torcida adoram' }, { texto: 'Deixar o empresário falar' }],
    }),
    escolher: ({ w, at, p }, o) => {
      if (o === 0) {
        ajustar(w, at, p, { fama: 4, moral: 2, conf: -3 });
        return 'A fala rendeu manchetes e deixou a diretoria desconfiada.';
      }
      if (o === 1) {
        ajustar(w, at, p, { conf: 5, moral: 3, fama: 1 });
        return 'A torcida fez barulho nas redes e o técnico elogiou a postura.';
      }
      ajustar(w, at, p, { fama: 1 });
      return 'O empresário disse que “há conversas, mas nada oficial”.';
    },
  },
  {
    id: 'amigo_lesionado',
    peso: () => 0.6,
    montar: () => ({
      titulo: 'Companheiro se lesiona feio',
      texto: 'Um colega de quarto rompeu o ligamento no treino. Ele está abatido e pediu para você aparecer.',
      opcoes: [{ texto: 'Passar a tarde com ele', dica: 'moral do grupo sobe' }, { texto: 'Mandar uma mensagem de apoio' }],
    }),
    escolher: ({ w, at, p }, o) => {
      if (o === 0) {
        ajustar(w, at, p, { moral: 3, conf: 2, cond: -3 });
        return 'Vocês conversaram horas. Ele disse que vai voltar mais forte.';
      }
      ajustar(w, at, p, { moral: 1 });
      return 'Ele agradeceu a mensagem.';
    },
  },
  {
    id: 'fas',
    peso: ({ at }) => ((at.fama ?? 0) >= 12 ? 1 : 0.3),
    montar: () => ({
      titulo: 'Torcida te espera na saída do CT',
      texto: 'Uma multidão de torcedores aguarda você com camisas e bolas para autografar.',
      opcoes: [{ texto: 'Parar e atender a todos', dica: 'fama sobe, mas o dia fica longo' }, { texto: 'Acenar e seguir direto para casa' }],
    }),
    escolher: ({ w, at, p }, o) => {
      if (o === 0) {
        ajustar(w, at, p, { fama: 3, moral: 4, cond: -3 });
        return 'Você ficou quase uma hora. As fotos viralizaram.';
      }
      ajustar(w, at, p, { fama: -1 });
      return 'Alguns torcedores reclamaram nas redes.';
    },
  },
  {
    id: 'comercial',
    peso: ({ at }) => ((at.fama ?? 0) >= 18 ? 1 : 0),
    montar: ({ at }) => ({
      titulo: 'Comercial de TV na folga',
      texto: 'Uma rede de lojas da região quer você num comercial. A gravação toma o dia inteiro de folga.',
      opcoes: [{ texto: 'Gravar o comercial', dica: 'cachê na conta, corpo cansado' }, { texto: 'Recusar e descansar' }],
      dados: { cache: roundSalario(valorPatrocinio(at.fama ?? 0, false) * 1.5) },
    }),
    escolher: ({ w, at, p }, o, ev) => {
      if (o === 0) {
        const cache = Number(ev.dados?.cache ?? 0);
        ajustar(w, at, p, { saldo: cache, fama: 2, cond: -6 });
        return `Cachê de ${fmtDinheiro(cache)} na conta. O comercial foi ao ar na semana seguinte.`;
      }
      ajustar(w, at, p, { cond: 4 });
      return 'Você recuperou as energias.';
    },
  },
  {
    id: 'penalti_decisivo',
    peso: ({ at }) => (at.jogos.length >= 5 ? 0.7 : 0),
    montar: () => ({
      titulo: 'Quem bate o próximo pênalti?',
      texto: 'O capitão pergunta quem quer ser o cobrador oficial do time daqui para a frente.',
      opcoes: [{ texto: 'Assumir a responsabilidade', dica: 'arriscado: pode render gols ou críticas' }, { texto: 'Deixar para outro' }],
    }),
    escolher: ({ w, at, p, rng }, o) => {
      if (o === 0) {
        if (rng.chance(0.6)) {
          ajustar(w, at, p, { conf: 3, moral: 4, fama: 1 });
          return 'O grupo confiou em você e o técnico gostou da personalidade.';
        }
        ajustar(w, at, p, { moral: -3, conf: -1 });
        return 'Na primeira cobrança no treino você errou três seguidas. Ficou a piada no vestiário.';
      }
      return 'Outro companheiro assumiu a cobrança.';
    },
  },
];

/** Sorteia uma escolha nova (cerca de uma a cada 10 dias). */
export function talvezEvento(w: WorldState, h: Human, at: CarreiraAtleta, p: Player): void {
  garantirVida(at);
  if (at.evento) {
    if (w.dia > at.evento.prazo) {
      // sem resposta: vale a última opção (a mais "neutra")
      resolver(w, h, at, p, at.evento.opcoes.length - 1);
    }
    return;
  }
  if (at.ultimoEvento !== undefined && w.dia - at.ultimoEvento < 6) return;
  const rng = rngFor(w.seed, 'atleta-evento', h.id, w.dia);
  if (!rng.chance(0.09)) return;
  const ctx: Ctx = { w, h, at, p, rng };
  const pesos = EVENTOS.map((e) => e.peso(ctx));
  if (!pesos.some((x) => x > 0)) return;
  const def = EVENTOS[rng.weightedIndex(pesos)];
  at.evento = { id: def.id, prazo: w.dia + 5, ...def.montar(ctx) };
  at.ultimoEvento = w.dia;
  noticia(w, 'carreira', at.evento.titulo, `${at.evento.texto} Decida no painel.`, { humanos: [h.id] });
}

function resolver(w: WorldState, h: Human, at: CarreiraAtleta, p: Player, opcao: number): string {
  const ev = at.evento!;
  const def = EVENTOS.find((e) => e.id === ev.id);
  delete at.evento;
  if (!def) return 'Escolha registrada.';
  const rng = rngFor(w.seed, 'atleta-escolha', h.id, ev.id, w.dia);
  const msg = def.escolher({ w, h, at, p, rng }, opcao, ev);
  noticia(w, 'carreira', ev.titulo, msg, { humanos: [h.id] });
  return msg;
}

export function escolher(w: WorldState, h: Human, p: Player, opcao: number): Res {
  const at = h.atleta!;
  if (!at.evento) return ERRO('Nenhuma decisão pendente.');
  if (opcao < 0 || opcao >= at.evento.opcoes.length) return ERRO('Opção inválida.');
  return OK(resolver(w, h, at, p, opcao));
}

/** Efeitos diários da equipe pessoal. */
export function diarioVida(at: CarreiraAtleta, p: Player, rng: Rng): void {
  if (temStaff(at, 'nutricionista') && !p.lesao) p.cond = Math.min(100, p.cond + 2);
  if (temStaff(at, 'fisioterapeuta') && p.lesao && p.lesao.dias > 1 && rng.chance(0.3)) p.lesao.dias -= 1;
  if (temStaff(at, 'psicologo') && p.moral < 45) p.moral = 45;
}

/** Multiplicador de evolução das compras e da equipe. */
export function fatorVida(at: CarreiraAtleta): number {
  return (temStaff(at, 'personal') ? 1.08 : 1) * (temBem(at, 'academia_casa') ? 1.04 : 1);
}

