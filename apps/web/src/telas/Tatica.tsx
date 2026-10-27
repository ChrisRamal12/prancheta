import { useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import { FORMACOES, NOMES_FORMACAO, NOMES_PAPEL, PAPEIS_POR_POS, normalizarPosicoes, posDaZona, slotsDe, type Escalacao, type Formacao, type Papel, type Slot, type Tatica as TaticaT } from '@prancheta/engine';
import { useView } from '../ui/hooks';
import { useJogo } from '../store';
import { Abas, Cartao, Carregando, Ovr, PosBadge, Seletor, Vazio } from '../ui/comp';
import { corOvr } from '../ui/format';
import { Rosto } from '../ui/assets';
import type { LinhaJogador } from '../engine/views';
import { rendimento } from './Elenco';

type JogTat = LinhaJogador & { porPos: Record<string, number> };

function corCond(c: number): string {
  return c >= 85 ? '#4fd18b' : c >= 70 ? '#ffd400' : '#ff6b4a';
}

/**
 * Onde o jogador fica no campinho conforme o papel e as instruções do time (x: 0 = gol, 105 = ataque; y: 0–68).
 * É uma prévia do desenho tático — com a bola o time se espalha e os papéis ofensivos sobem; sem a bola recua e fecha.
 */
function posicaoNoQuadro(s: { pos: string; x: number; y: number }, papel: Papel | undefined, t: Pick<TaticaT, 'mentalidade' | 'linha' | 'largura'>, comBola: boolean): { x: number; y: number } {
  if (s.pos === 'GOL') return { x: s.x + (papel === 'goleiro_libero' ? 5 : 0), y: s.y };
  let x = s.x;
  let y = s.y;
  const lado = Math.sign(y - 34);
  const defensor = s.pos === 'ZAG' || s.pos === 'LD' || s.pos === 'LE';
  if (comBola) {
    switch (papel) {
      case 'lateral_apoio':
        x += 22;
        y += lado * 2;
        break;
      case 'lateral_defensivo':
        x -= 2;
        y -= lado * 3;
        break;
      case 'zagueiro_saida':
        x += 4;
        break;
      case 'volante_destruidor':
        x -= 4;
        break;
      case 'volante_armador':
        x -= 1;
        break;
      case 'box_to_box':
        x += 10;
        break;
      case 'meia_armador':
        x -= 3;
        break;
      case 'meia_atacante':
        x += 9;
        break;
      case 'ponta_aberto':
        x += 3;
        y += lado * 5;
        break;
      case 'ponta_invertido':
        x += 5;
        y -= lado * 10;
        break;
      case 'centroavante_area':
        x += 5;
        break;
      case 'falso_9':
        x -= s.pos === 'ATA' ? 12 : -4;
        break;
      case 'pivo':
        x += 1;
        break;
    }
    // laterais padrão também apoiam um pouco; mentalidade empurra o time; linha alta sobe a defesa
    if ((s.pos === 'LD' || s.pos === 'LE') && (!papel || papel === 'padrao')) x += 9;
    x += (t.mentalidade - 3) * 4 + (defensor ? (t.linha - 2) * 5 : 0);
    y = 34 + (y - 34) * (0.82 + t.largura * 0.1);
  } else {
    // sem a bola: bloco compacto; laterais de apoio voltam, mas ficam um pouco mais altos
    if (papel === 'lateral_apoio') x += 4;
    if (papel === 'box_to_box' || papel === 'meia_atacante') x += 3;
    if (papel === 'volante_destruidor') x -= 3;
    if (papel === 'ponta_invertido') y -= lado * 4;
    x = 4 + (x - 4) * 0.82 + (t.mentalidade - 3) * 3 + (t.linha - 2) * 6;
    y = 34 + (y - 34) * 0.8;
  }
  return { x: Math.max(4, Math.min(101, x)), y: Math.max(7, Math.min(61, y)) };
}

/** Campinho (vertical, atacando para cima) → referencial do time: x 0 = própria meta → 105; y 0 = esquerda → 68. */
function paraCampo(el: HTMLElement, clientX: number, clientY: number, xMin = 14): { x: number; y: number } {
  const r = el.getBoundingClientRect();
  const left = ((clientX - r.left) / r.width) * 100;
  const top = ((clientY - r.top) / r.height) * 100;
  return { x: Math.max(xMin, Math.min(98, ((100 - 4 - top) * 105) / 92)), y: Math.max(3, Math.min(65, (left / 100) * 68)) };
}

/** Fora de posição: a função da vaga não é a dele (nem secundária) e o overall cai 3 ou mais. */
function foraDePosicao(j: JogTat | undefined, pos: string): boolean {
  if (!j || pos === j.pos || j.posSec.includes(pos as JogTat['pos'])) return false;
  return (j.porPos[j.pos] ?? j.ovr) - (j.porPos[pos] ?? j.ovr) >= 3;
}

export function Campo({
  formacao,
  slots: slotsProp,
  titulares,
  jogadores,
  selecionado,
  onSlot,
  onMover,
  onMoverSem,
  cores,
  tatica,
}: {
  formacao: Formacao;
  /** âncoras atuais (posições livres); sem elas, as da formação */
  slots?: Slot[];
  titulares: string[];
  jogadores: Record<string, JogTat>;
  selecionado: number | null;
  onSlot: (i: number) => void;
  /** arrastar jogadores (como no Football Manager): só na vista "posições" */
  onMover?: (i: number, x: number, y: number) => void;
  /** arrastar o desenho sem a bola (recebe as 11 posições já com a mudança) */
  onMoverSem?: (lista: { x: number; y: number }[]) => void;
  cores: [string, string];
  tatica?: Pick<TaticaT, 'mentalidade' | 'linha' | 'largura' | 'papeis' | 'posicoesSem'>;
}) {
  const slots = slotsProp ?? FORMACOES[formacao];
  const [vista, setVista] = useState<'com' | 'sem'>('com');
  const comBola = vista === 'com';
  const editavel = comBola ? !!onMover : !!onMoverSem;
  // sem a bola: o desenho salvo ou, sem ele, a prévia pelos papéis e instruções (ponto de partida para arrastar)
  const semBola = slots.map((s, i) => tatica?.posicoesSem?.[i] ?? (tatica ? posicaoNoQuadro(s, tatica.papeis[i], tatica, false) : s));
  const caixa = useRef<HTMLDivElement>(null);
  const [arrasto, setArrasto] = useState<{ i: number; x: number; y: number; sx: number; sy: number; moveu: boolean } | null>(null);
  const ignorarClique = useRef(false);
  const podeArrastar = editavel;
  // durante o arrasto, ouve o ponteiro na janela inteira (o dedo pode sair de cima do botão)
  const arrastoRef = useRef(arrasto);
  arrastoRef.current = arrasto;
  const ativo = arrasto?.i ?? null;
  useEffect(() => {
    if (ativo === null) return;
    const mover = (e: PointerEvent) => {
      const a = arrastoRef.current;
      if (!a || !caixa.current) return;
      const moveu = a.moveu || Math.hypot(e.clientX - a.sx, e.clientY - a.sy) > 6;
      if (moveu) setArrasto({ ...a, ...paraCampo(caixa.current, e.clientX, e.clientY, comBola ? 14 : 8), moveu });
    };
    const soltar = () => {
      const a = arrastoRef.current;
      if (a?.moveu) {
        ignorarClique.current = true;
        if (comBola) onMover?.(a.i, a.x, a.y);
        else onMoverSem?.(semBola.map((q, k) => (k === a.i ? { x: a.x, y: a.y } : { x: q.x, y: q.y })));
      }
      setArrasto(null);
    };
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
    window.addEventListener('pointercancel', soltar);
    return () => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      window.removeEventListener('pointercancel', soltar);
    };
    // semBola é recalculado a cada render; o efeito só precisa existir enquanto o arrasto dura
  }, [ativo, onMover, onMoverSem, comBola]);
  return (
    <div ref={caixa} className="relative mx-auto aspect-[68/100] w-full max-w-md touch-pan-y select-none overflow-hidden rounded-2xl border border-white/10" style={{ background: 'repeating-linear-gradient(0deg, #1f6b3f 0 8%, #1b623a 8% 16%)' }}>
      <svg viewBox="0 0 68 100" className="absolute inset-0 h-full w-full" aria-hidden>
        <g fill="none" stroke="rgba(255,255,255,.55)" strokeWidth=".4">
          <rect x="2" y="2" width="64" height="96" />
          <line x1="2" y1="50" x2="66" y2="50" />
          <circle cx="34" cy="50" r="8" />
          <rect x="14" y="2" width="40" height="15" />
          <rect x="24" y="2" width="20" height="5.5" />
          <rect x="14" y="83" width="40" height="15" />
          <rect x="24" y="92.5" width="20" height="5.5" />
        </g>
        {arrasto?.moveu && comBola && (
          // zonas de função enquanto arrasta: defesa, volância, meio, meia e ataque; laterais e pontas pelos lados
          <g stroke="rgba(255,212,0,.45)" strokeWidth=".3" strokeDasharray="1 1">
            {[33, 46, 62, 77].map((x) => (
              <line key={x} x1="2" x2="66" y1={100 - (x / 105) * 92 - 4} y2={100 - (x / 105) * 92 - 4} />
            ))}
            <line x1={(15 / 68) * 64 + 2} x2={(15 / 68) * 64 + 2} y1="2" y2="98" />
            <line x1={(53 / 68) * 64 + 2} x2={(53 / 68) * 64 + 2} y1="2" y2="98" />
          </g>
        )}
      </svg>
      {tatica && (
        <div className="absolute left-2 top-2 z-10 flex overflow-hidden rounded-lg border border-white/15 bg-black/45 text-[11px] font-semibold" role="group" aria-label="Vista do campinho">
          {(
            [
              ['com', `${onMover ? '✥ ' : ''}com a bola`],
              ['sem', `${onMoverSem ? '✥ ' : ''}sem a bola`],
            ] as const
          ).map(([v, t]) => (
            <button key={v} className={`px-2 py-1 ${vista === v ? 'bg-canario text-black' : 'text-white/80'}`} onClick={() => setVista(v)} aria-pressed={vista === v}>
              {t}
            </button>
          ))}
        </div>
      )}
      {slots.map((s, i) => {
        const id = titulares[i];
        const j = id ? jogadores[id] : undefined;
        const arrastando = arrasto?.i === i && arrasto.moveu;
        // com a bola: editável mostra a âncora (onde arrasta); só leitura mostra a prévia pelos papéis
        const q = arrastando ? arrasto : comBola ? (onMover || !tatica ? s : posicaoNoQuadro(s, tatica.papeis[i], tatica, true)) : semBola[i];
        // a função vem da posição com a bola; sem a bola ela não muda
        const pos = arrastando && comBola ? posDaZona(arrasto.x, arrasto.y) : s.pos;
        const fora = foraDePosicao(j, pos);
        const left = (q.y / 68) * 100;
        const top = 100 - (q.x / 105) * 92 - 4;
        // rendimento de hoje na posição: cansado, sem moral ou fora de posição rende menos
        const v = j ? rendimento(j, j.porPos[pos] ?? j.ovr) : 0;
        const arrastavel = podeArrastar && i > 0;
        return (
          <button
            key={i}
            onClick={() => {
              if (ignorarClique.current) {
                ignorarClique.current = false;
                return;
              }
              onSlot(i);
            }}
            onPointerDown={(e) => {
              if (!arrastavel) return;
              e.preventDefault();
              setArrasto({ i, x: q.x, y: q.y, sx: e.clientX, sy: e.clientY, moveu: false });
            }}
            className={`absolute flex w-[22%] -translate-x-1/2 -translate-y-1/2 flex-col items-center transition ${selecionado === i ? 'scale-110' : ''} ${arrastavel ? 'cursor-grab touch-none active:cursor-grabbing' : ''} ${arrastando ? 'z-20 scale-110' : ''}`}
            style={{ left: `${left}%`, top: `${top}%`, transition: arrastando ? 'none' : 'left .45s ease, top .45s ease, transform .15s' }}
            aria-label={`${pos}: ${j?.apelido ?? 'vazio'}${fora ? ' (fora de posição)' : ''}${arrastavel ? ' (arraste para mudar a posição)' : ''}`}
            title={j ? (fora ? `${j.apelido} é ${j.pos} e está jogando de ${pos}: rende ${v} em vez de ${rendimento(j, j.porPos[j.pos] ?? j.ovr)}` : `${j.apelido}: rende ${v} hoje (overall ${j.porPos[pos] ?? j.ovr}, condição ${j.cond}%)`) : undefined}
          >
            <span className="relative flex h-11 w-11 items-center justify-center rounded-full border-2 shadow-lg" style={{ background: cores[0], borderColor: selecionado === i ? '#a3e635' : fora ? '#ff8a3d' : cores[1], boxShadow: fora ? '0 0 0 2px rgba(255,138,61,.55)' : undefined }}>
              {j ? <Rosto id={j.asset ?? j.id} nac={j.nac} cores={cores} tamanho={38} /> : <span className="num text-sm font-bold" style={{ color: cores[1] }}>?</span>}
              {j && (
                <span className="num absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded bg-black/80 px-1 text-[11px] font-bold leading-tight" style={{ color: corOvr(v) }}>
                  {v}
                </span>
              )}
              {j && <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border border-black/40" style={{ background: corCond(j.cond) }} />}
              {fora && <span className="absolute -left-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#ff8a3d] text-[10px] font-black text-black">!</span>}
            </span>
            <span className={`mt-1.5 max-w-full truncate rounded px-1 text-[10px] font-semibold leading-tight ${arrastando ? 'bg-canario text-black' : fora ? 'bg-[#ff8a3d] text-black' : 'bg-black/55 text-white'}`}>{`${pos} · ${j?.apelido ?? ''}`}</span>
            {j && (
              // energia: cansado rende menos e se machuca mais
              <span className="mt-0.5 flex items-center gap-1" title={`Condição física ${j.cond}%`}>
                <span className="h-1 w-9 overflow-hidden rounded-full bg-black/55">
                  <span className="block h-full rounded-full" style={{ width: `${j.cond}%`, background: corCond(j.cond) }} />
                </span>
                {j.cond < 90 && (
                  <span className="num text-[9px] font-bold leading-none" style={{ color: corCond(j.cond) }}>
                    {j.cond}%
                  </span>
                )}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Formações salvas pelo jogador (conveniência local deste navegador). */
interface Predefinicao {
  nome: string;
  tatica: TaticaT;
  escalacao: Escalacao;
  salvoEm: number;
}
const chavePred = (alvo: string, time: string) => `prancheta:formacoes:${alvo}:${time}`;
function lerPred(chave: string): Predefinicao[] {
  try {
    return JSON.parse(localStorage.getItem(chave) ?? '[]') as Predefinicao[];
  } catch {
    return [];
  }
}
function gravarPred(chave: string, lista: Predefinicao[]): void {
  try {
    localStorage.setItem(chave, JSON.stringify(lista));
  } catch {
    /* armazenamento indisponível */
  }
}

const indisponivel = (j: JogTat, alvo: 'clube' | 'selecao') => !!(j.lesao || j.suspenso || (alvo === 'clube' && j.convocado));

export default function Tatica({ alvo }: { alvo: 'clube' | 'selecao' }) {
  const { dados } = useView('tatica', { alvo });
  const comando = useJogo((s) => s.comando);
  const [t, setT] = useState<TaticaT | null>(null);
  const [esc, setEsc] = useState<Escalacao | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [selBanco, setSelBanco] = useState<string | null>(null);
  const [verTodas, setVerTodas] = useState(false);
  const [mudou, setMudou] = useState(false);
  const [predefs, setPredefs] = useState<Predefinicao[]>([]);
  const [nomePred, setNomePred] = useState('');
  // no celular a tela é dividida em abas (no desktop tudo aparece lado a lado)
  const [abaM, setAbaM] = useState<'escalacao' | 'estilo' | 'papeis'>('escalacao');
  const chave = dados ? chavePred(alvo, dados.time.id) : '';
  useEffect(() => {
    if (chave) setPredefs(lerPred(chave));
  }, [chave]);
  useEffect(() => {
    if (dados && !mudou) {
      setT(dados.tatica);
      setEsc(dados.escalacao);
    }
  }, [dados, mudou]);
  const porId = useMemo(() => Object.fromEntries((dados?.jogadores ?? []).map((j) => [j.id, j as JogTat])), [dados]);
  if (!dados) return alvo === 'selecao' ? <Cartao titulo="Tática da seleção"><Vazio>Você não comanda uma seleção.</Vazio></Cartao> : <Carregando />;
  if (!t || !esc) return <Carregando />;
  const slots = slotsDe(t);
  const naPos = (j: JogTat, i: number) => rendimento(j, j.porPos[slots[i].pos] ?? j.ovr);
  const bancoBase = dados.jogadores.filter((j) => !esc.titulares.includes(j.id)) as JogTat[];
  const reservasLista = esc.reservas.map((id) => porId[id]).filter(Boolean) as JogTat[];
  const ordenarParaSel = (xs: JogTat[]) => (sel !== null ? [...xs].sort((a, b) => Number(indisponivel(a, alvo)) - Number(indisponivel(b, alvo)) || naPos(b, sel) - naPos(a, sel)) : xs);
  const foraDaLista = ordenarParaSel(bancoBase.filter((j) => !esc.reservas.includes(j.id)));
  const reservasOrdenadas = ordenarParaSel(reservasLista);
  // fora da partida as opções vêm do elenco inteiro (os outros titulares inclusive: tocar troca os dois de lugar)
  const sugestoes =
    sel !== null
      ? (dados.jogadores as JogTat[])
          .filter((j) => j.id !== esc.titulares[sel] && !indisponivel(j, alvo))
          .sort((a, b) => naPos(b, sel) - naPos(a, sel) || Number(b.pos === slots[sel].pos) - Number(a.pos === slots[sel].pos))
      : [];
  const sugestoesVisiveis = verTodas ? sugestoes : sugestoes.slice(0, 8);
  const atualSel = sel !== null ? porId[esc.titulares[sel]] : undefined;

  const upd = (p: Partial<TaticaT>) => {
    setT({ ...t, ...p });
    setMudou(true);
  };
  const clicarSlot = (i: number) => {
    setVerTodas(false);
    if (sel === null) return setSel(i);
    if (sel === i) return setSel(null);
    const tit = [...esc.titulares];
    [tit[sel], tit[i]] = [tit[i], tit[sel]];
    setEsc({ ...esc, titulares: tit });
    setSel(null);
    setMudou(true);
  };
  const colocar = (id: string) => {
    if (sel === null) return;
    // outro titular: troca os dois de posição
    const emCampo = esc.titulares.indexOf(id);
    if (emCampo >= 0) return clicarSlot(emCampo);
    const tit = [...esc.titulares];
    const saiu = tit[sel];
    tit[sel] = id;
    const reservas = esc.reservas.filter((r) => r !== id);
    if (saiu && !reservas.includes(saiu)) reservas.unshift(saiu);
    setEsc({ ...esc, titulares: tit, reservas: reservas.slice(0, 12) });
    setSel(null);
    setMudou(true);
  };
  /** Clique num reserva: entra em campo (se há posição escolhida) ou fica marcado para trocar com alguém do elenco. */
  const clicarReserva = (id: string) => {
    if (sel !== null) return colocar(id);
    setSelBanco(selBanco === id ? null : id);
  };
  /** Clique em alguém do elenco: entra em campo, troca com o reserva marcado ou vai para o banco se houver vaga. */
  const clicarElenco = (id: string) => {
    if (sel !== null) return colocar(id);
    if (selBanco) {
      setEsc({ ...esc, reservas: esc.reservas.map((r) => (r === selBanco ? id : r)) });
      setSelBanco(null);
      setMudou(true);
      return;
    }
    if (esc.reservas.length < 12) {
      setEsc({ ...esc, reservas: [...esc.reservas, id] });
      setMudou(true);
    }
  };
  const tirarDoBanco = (id: string) => {
    setEsc({ ...esc, reservas: esc.reservas.filter((x) => x !== id) });
    if (selBanco === id) setSelBanco(null);
    setMudou(true);
  };
  const linhaJog = (j: JogTat, ativo: boolean, onClick: () => void, extra?: React.ReactNode) => {
    const v = sel !== null ? naPos(j, sel) : rendimento(j);
    return (
      <li key={j.id}>
        <div className={`linha-lista flex items-center gap-2 px-2 py-2 text-sm transition sm:py-1.5 ${ativo ? 'ring-1 ring-canario' : ''} ${indisponivel(j, alvo) ? 'opacity-50' : ''}`}>
          <button className="-my-2 flex min-w-0 flex-1 items-center gap-2 self-stretch py-2 text-left sm:-my-1.5 sm:py-1.5" onClick={onClick}>
            <Rosto id={j.asset ?? j.id} nac={j.nac} tamanho={30} />
            <PosBadge pos={j.pos} />
            <span className="min-w-0 flex-1 truncate font-medium">
              {j.apelido} {j.lesao ? '✚' : ''} {j.suspenso ? '(susp.)' : ''}
            </span>
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: corCond(j.cond) }} title={`Condição ${j.cond}%`} />
            <Ovr v={v} />
          </button>
          {extra}
        </div>
      </li>
    );
  };
  async function salvar() {
    if (!t || !esc) return;
    await comando({ tipo: 'tatica', alvo, tatica: t }, { silencioso: true });
    await comando({ tipo: 'escalacao', alvo, escalacao: esc }, { silencioso: true });
    useJogo.getState().avisar('Tática e escalação salvas.', 'ok');
    setMudou(false);
  }
  function descartar() {
    setSel(null);
    setSelBanco(null);
    setMudou(false);
  }
  function salvarPredefinicao() {
    if (!t || !esc || !nomePred.trim()) return;
    const lista = [{ nome: nomePred.trim().slice(0, 30), tatica: t, escalacao: esc, salvoEm: Date.now() }, ...predefs.filter((p) => p.nome !== nomePred.trim())].slice(0, 8);
    setPredefs(lista);
    gravarPred(chave, lista);
    setNomePred('');
    useJogo.getState().avisar(`Formação "${lista[0].nome}" salva.`, 'ok');
  }
  function aplicarPredefinicao(p: Predefinicao) {
    const disponiveis = new Set(dados!.jogadores.map((j) => j.id));
    // jogadores que saíram do elenco desde que a formação foi salva ficam vagos (completar à mão ou no Auto)
    setT(p.tatica);
    setEsc({ ...p.escalacao, titulares: p.escalacao.titulares.map((id) => (disponiveis.has(id) ? id : '')), reservas: p.escalacao.reservas.filter((id) => disponiveis.has(id)) });
    setMudou(true);
    useJogo.getState().avisar(`Formação "${p.nome}" carregada. Clique em Salvar para usar no próximo jogo.`, 'info');
  }
  function apagarPredefinicao(nome: string) {
    const lista = predefs.filter((p) => p.nome !== nome);
    setPredefs(lista);
    gravarPred(chave, lista);
  }
  // aplica a formação já com escalação automática (o motor escolhe os melhores para cada vaga)
  async function usarFormacao(formacao: Formacao) {
    if (!t) return;
    await comando({ tipo: 'tatica', alvo, tatica: { ...t, formacao, papeis: FORMACOES[formacao].map(() => 'padrao' as Papel), posicoes: undefined, posicoesSem: undefined } }, { silencioso: true });
    await comando({ tipo: 'escalacao', alvo, escalacao: { titulares: [], reservas: [] } }, { silencioso: true });
    setMudou(false);
    useJogo.getState().avisar(`Formação ${NOMES_FORMACAO[formacao]} aplicada com escalação automática.`, 'ok');
  }
  async function automatica() {
    await comando({ tipo: 'escalacao', alvo, escalacao: { titulares: [], reservas: [] } }, { silencioso: true });
    setMudou(false);
  }
  const titNomes = esc.titulares.map((id) => porId[id]).filter(Boolean);
  const cobrador = (campo: 'capitao' | 'penalti' | 'falta' | 'escanteio', rotulo: string) => (
    <label className="block">
      <span className="etiqueta">{rotulo}</span>
      <select
        className="campo-input"
        value={esc[campo] ?? ''}
        onChange={(e) => {
          setEsc({ ...esc, [campo]: e.target.value || undefined });
          setMudou(true);
        }}
      >
        <option value="">Automático</option>
        {titNomes.map((j) => (
          <option key={j.id} value={j.id}>
            {j.apelido}
          </option>
        ))}
      </select>
    </label>
  );

  const so = (aba: typeof abaM) => (abaM === aba ? '' : 'hidden lg:block');
  return (
    <div className={`grid gap-3 lg:grid-cols-[minmax(0,420px)_1fr] ${mudou || sel !== null ? 'pb-20 lg:pb-0' : ''}`}>
      <div className="lg:hidden">
        <Abas
          abas={[
            { id: 'escalacao', nome: 'Escalação' },
            { id: 'estilo', nome: 'Estilo de jogo' },
            { id: 'papeis', nome: 'Papéis e cobradores' },
          ]}
          atual={abaM}
          onChange={setAbaM}
        />
      </div>
      <div className={`space-y-3 ${so('escalacao')}`}>
        <Cartao
          titulo={alvo === 'selecao' ? `Seleção — ${dados.time.nome}` : 'Escalação'}
          acao={
            <div className="flex gap-1.5">
              <button className="btn btn-sec px-2.5 py-1.5 text-xs" onClick={automatica}>
                Auto
              </button>
              <button className="btn btn-primario px-3 py-1.5 text-xs" onClick={salvar} disabled={!mudou}>
                Salvar
              </button>
            </div>
          }
        >
          {(() => {
            const melhor = dados.formacoes[0];
            const atual = dados.formacoes.find((x) => x.formacao === t.formacao);
            if (!melhor || !atual || melhor.formacao === t.formacao || melhor.media - atual.media < 0.5) return null;
            return (
              <div className="mb-2 flex items-center gap-2 rounded-xl border border-ceu/30 bg-ceu-suave px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 text-giz-2">
                  Seu elenco rende mais no <b className="text-ceu">{NOMES_FORMACAO[melhor.formacao]}</b> (média {melhor.media} × {atual.media} no atual).
                </span>
                <button className="btn btn-sec shrink-0 px-3 py-1 text-xs" onClick={() => usarFormacao(melhor.formacao)}>
                  Usar
                </button>
              </div>
            );
          })()}
          <select className="campo-input mb-2" value={t.formacao} onChange={(e) => upd({ formacao: e.target.value as Formacao, papeis: FORMACOES[e.target.value as Formacao].map(() => 'padrao'), posicoes: undefined, posicoesSem: undefined })}>
            {(Object.keys(FORMACOES) as Formacao[]).map((f) => (
              <option key={f} value={f}>
                {NOMES_FORMACAO[f]}
              </option>
            ))}
          </select>
          <Campo
            formacao={t.formacao}
            slots={slots}
            titulares={esc.titulares}
            jogadores={porId}
            selecionado={sel}
            onSlot={clicarSlot}
            onMover={(i, x, y) => upd({ posicoes: normalizarPosicoes(slots.map((s, k) => (k === i ? { pos: s.pos, x, y } : s))) })}
            onMoverSem={(lista) => upd({ posicoesSem: lista })}
            cores={dados.time.cores}
            tatica={t}
          />
          {(t.posicoes || t.posicoesSem) && (
            <div className="mt-1 flex flex-wrap justify-center gap-1">
              {t.posicoes && (
                <button className="btn btn-fantasma text-xs" onClick={() => upd({ posicoes: undefined })}>
                  ↺ Com a bola: posições do {NOMES_FORMACAO[t.formacao]}
                </button>
              )}
              {t.posicoesSem && (
                <button className="btn btn-fantasma text-xs" onClick={() => upd({ posicoesSem: undefined })}>
                  ↺ Sem a bola: desenho automático
                </button>
              )}
            </div>
          )}
          {(() => {
            const cansados = esc.titulares.map((id) => porId[id]).filter((j) => j && j.cond < 80);
            return cansados.length ? (
              <p className="mt-1 rounded-lg bg-tijolo/15 px-3 py-1.5 text-center text-xs text-[#ffb37a]">
                🔋 Cansados: {cansados.map((j) => `${j!.apelido} (${j!.cond}%${j!.idade >= 31 ? `, ${j!.idade} anos` : ''})`).join(', ')}. Cansado rende menos e se machuca mais: pense em poupar. Veteranos cansam mais rápido e demoram mais para recuperar.
              </p>
            ) : null;
          })()}
          {(() => {
            const fora = slots.map((s, i) => ({ j: porId[esc.titulares[i]], pos: s.pos })).filter((x) => foraDePosicao(x.j, x.pos));
            return fora.length ? (
              <p className="mt-1 rounded-lg bg-[#ff8a3d]/15 px-3 py-1.5 text-center text-xs text-[#ffb37a]">
                ⚠ Fora de posição: {fora.map((x) => `${x.j!.apelido} (${x.j!.pos} jogando de ${x.pos})`).join(', ')}
              </p>
            ) : null;
          })()}
          <p className="mt-2 text-center text-xs text-giz-3">{sel !== null ? `Escolha quem joga de ${slots[sel].pos}: toque numa sugestão, em outra posição para trocar ou no elenco abaixo.` : 'O número é o rendimento de hoje (cansaço, moral, forma e posição). Toque num jogador para ver substitutos.'}</p>
          {sel !== null && (
            <div className="surgir rolagem-fina fixed inset-x-2 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 max-h-[40dvh] overflow-y-auto rounded-xl border border-canario/40 bg-[#1f1d0a] p-3 shadow-2xl lg:static lg:z-auto lg:mt-3 lg:max-h-none lg:bg-canario-suave lg:shadow-none">
              <div className="mb-2 flex items-center justify-between gap-2 text-sm">
                <span>
                  <b className="text-canario">Opções para {slots[sel].pos}</b>
                  {atualSel && <span className="text-giz-2"> · hoje: {atualSel.apelido} ({naPos(atualSel, sel)})</span>}
                </span>
                <button className="btn btn-fantasma px-2 py-1 text-xs" onClick={() => setSel(null)}>
                  fechar
                </button>
              </div>
              {!sugestoes.length && <p className="text-xs text-giz-3">Ninguém disponível no elenco.</p>}
              <div className="space-y-1.5">
                {sugestoesVisiveis.map((j) => {
                  const v = naPos(j, sel);
                  const dif = atualSel ? v - naPos(atualSel, sel) : 0;
                  const emCampo = esc.titulares.indexOf(j.id);
                  const origem = emCampo >= 0 ? `em campo · ${slots[emCampo].pos}` : esc.reservas.includes(j.id) ? 'banco' : 'elenco';
                  return (
                    <button key={j.id} onClick={() => colocar(j.id)} className={`flex w-full items-center gap-2 rounded-lg bg-lousa-2 px-2.5 py-2 text-left text-sm transition hover:bg-lousa-3 ${j.pos === slots[sel].pos ? 'ring-1 ring-canario/40' : ''}`}>
                      <Rosto id={j.asset ?? j.id} nac={j.nac} tamanho={28} />
                      <PosBadge pos={j.pos} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{j.apelido}</span>
                        <span className={`block text-[11px] ${emCampo >= 0 ? 'text-ceu' : 'text-giz-3'}`}>{origem}</span>
                      </span>
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: corCond(j.cond) }} title={`Condição ${j.cond}%`} />
                      <span className="num w-9 text-right text-xs text-giz-3">{j.cond}%</span>
                      <Ovr v={v} />
                      {atualSel && <span className={`num w-8 text-right text-xs font-bold ${dif > 0 ? 'text-grama' : dif < 0 ? 'text-tijolo' : 'text-giz-3'}`}>{dif > 0 ? '+' : ''}{dif}</span>}
                    </button>
                  );
                })}
              </div>
              {sugestoes.length > 8 && (
                <button className="btn btn-fantasma mt-2 w-full text-xs" onClick={() => setVerTodas(!verTodas)}>
                  {verTodas ? 'Mostrar menos' : `Ver o elenco todo (${sugestoes.length})`}
                </button>
              )}
            </div>
          )}
        </Cartao>
        <Cartao titulo="Formações salvas" recolhivel="tatica-formacoes">
          <div className="flex gap-2">
            <input className="campo-input" placeholder="Nome (ex.: Titular, Clássico, Copa)" value={nomePred} maxLength={30} onChange={(e) => setNomePred(e.target.value)} aria-label="Nome da formação" />
            <button className="btn btn-sec shrink-0" onClick={salvarPredefinicao} disabled={!nomePred.trim()}>
              Gravar
            </button>
          </div>
          {!predefs.length && <p className="mt-2 text-xs text-giz-3">Grave a tática e a escalação atuais para reaplicar depois com um toque.</p>}
          <ul className="mt-2 space-y-1.5">
            {predefs.map((p) => (
              <li key={p.nome} className="linha-lista flex items-center gap-2 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{p.nome}</span>
                  <span className="text-xs text-giz-3">{NOMES_FORMACAO[p.tatica.formacao]}</span>
                </span>
                <button className="btn btn-primario px-3 py-1 text-xs" onClick={() => aplicarPredefinicao(p)}>
                  Usar
                </button>
                <button className="btn btn-fantasma px-2 py-1 text-xs" onClick={() => apagarPredefinicao(p.nome)} aria-label={`Apagar formação ${p.nome}`} title="Apagar">
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </Cartao>
        <Cartao
          titulo={`Banco (${esc.reservas.length}/12)`}
          acao={<span className="text-xs text-giz-3">{selBanco ? 'toque em alguém do elenco para trocar' : 'montado pela IA · toque para trocar'}</span>}
        >
          <ul className="space-y-1.5">
            {reservasOrdenadas.map((j) =>
              linhaJog(j, selBanco === j.id, () => clicarReserva(j.id),
                <button className="btn btn-fantasma px-2 py-1 text-xs" onClick={() => tirarDoBanco(j.id)} aria-label={`Tirar ${j.apelido} do banco`} title="Tirar do banco">
                  ✕
                </button>,
              ),
            )}
            {!reservasOrdenadas.length && <li className="text-xs text-giz-3">Banco vazio: toque em jogadores do elenco para relacioná-los.</li>}
          </ul>
        </Cartao>
        <Cartao titulo={`Elenco (${foraDaLista.length} fora da lista)`}>
          <ul className="max-h-96 space-y-1.5 overflow-y-auto pr-1">
            {foraDaLista.map((j) => linhaJog(j, false, () => clicarElenco(j.id)))}
            {!foraDaLista.length && <li className="text-xs text-giz-3">Todos os jogadores estão relacionados.</li>}
          </ul>
        </Cartao>
      </div>
      <div className="space-y-3">
        <Cartao titulo="Estilo de jogo" className={so('estilo')} recolhivel="tatica-estilo">
          <div className="grid gap-3 sm:grid-cols-2">
            <Seletor rotulo="Mentalidade" valor={t.mentalidade} onChange={(v) => upd({ mentalidade: v })} opcoes={[{ v: 1, nome: 'Retranca' }, { v: 2, nome: 'Defensiva' }, { v: 3, nome: 'Equilibrada' }, { v: 4, nome: 'Ofensiva' }, { v: 5, nome: 'Tudo ao ataque' }]} />
            <Seletor rotulo="Linha defensiva" valor={t.linha} onChange={(v) => upd({ linha: v })} opcoes={[{ v: 1, nome: 'Baixa' }, { v: 2, nome: 'Média' }, { v: 3, nome: 'Alta' }]} />
            <Seletor rotulo="Pressão" valor={t.pressao} onChange={(v) => upd({ pressao: v })} opcoes={[{ v: 1, nome: 'Baixa' }, { v: 2, nome: 'Média' }, { v: 3, nome: 'Alta' }]} />
            <Seletor rotulo="Ritmo" valor={t.ritmo} onChange={(v) => upd({ ritmo: v })} opcoes={[{ v: 1, nome: 'Cadenciado' }, { v: 2, nome: 'Normal' }, { v: 3, nome: 'Acelerado' }]} />
            <Seletor rotulo="Largura" valor={t.largura} onChange={(v) => upd({ largura: v })} opcoes={[{ v: 1, nome: 'Fechado' }, { v: 2, nome: 'Normal' }, { v: 3, nome: 'Aberto' }]} />
            <Seletor rotulo="Passe" valor={t.passe} onChange={(v) => upd({ passe: v })} opcoes={[{ v: 1, nome: 'Curto' }, { v: 2, nome: 'Misto' }, { v: 3, nome: 'Direto' }]} />
            <Seletor rotulo="Marcação" valor={t.marcacao} onChange={(v) => upd({ marcacao: v })} opcoes={[{ v: 'zona', nome: 'Por zona' }, { v: 'individual', nome: 'Individual' }]} />
            <Seletor rotulo="Bola parada ofensiva" valor={t.bolaParada} onChange={(v) => upd({ bolaParada: v })} opcoes={[{ v: 'area', nome: 'Na área' }, { v: 'curta', nome: 'Curta' }, { v: 'segundo_pau', nome: '2º pau' }]} />
          </div>
          <div className="mt-3 flex flex-wrap gap-4 text-sm">
            <label className="flex min-h-10 items-center gap-2">
              <input type="checkbox" checked={t.contraAtaque} onChange={(e) => upd({ contraAtaque: e.target.checked })} /> Contra-ataque
            </label>
            <label className="flex min-h-10 items-center gap-2">
              <input type="checkbox" checked={t.subsAuto} onChange={(e) => upd({ subsAuto: e.target.checked })} /> Substituições automáticas (assistente)
            </label>
          </div>
        </Cartao>
        <Cartao titulo="Papéis" className={so('papeis')} recolhivel="tatica-papeis" fechado>
          <div className="grid gap-2 sm:grid-cols-2">
            {slots.map((s, i) => (
              <label key={i} className="flex items-center gap-2 text-sm">
                <PosBadge pos={s.pos} />
                <span className="w-24 shrink-0 truncate text-giz-2">{porId[esc.titulares[i]]?.apelido ?? '—'}</span>
                <select
                  className="campo-input py-1 text-sm"
                  value={t.papeis[i] ?? 'padrao'}
                  onChange={(e) => {
                    const p = [...t.papeis];
                    p[i] = e.target.value as Papel;
                    upd({ papeis: p });
                  }}
                >
                  {PAPEIS_POR_POS[s.pos].map((p) => (
                    <option key={p} value={p}>
                      {NOMES_PAPEL[p]}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </Cartao>
        <Cartao titulo="Capitão e cobradores" className={so('papeis')} recolhivel="tatica-cobradores" fechado>
          <div className="grid gap-2 sm:grid-cols-2">
            {cobrador('capitao', 'Capitão')}
            {cobrador('penalti', 'Pênaltis')}
            {cobrador('falta', 'Faltas')}
            {cobrador('escanteio', 'Escanteios')}
          </div>
        </Cartao>
        {/* no celular o campo já mostra os titulares */}
        <Cartao titulo="Titulares" className="hidden lg:block" recolhivel="tatica-titulares" fechado>
          <ul className="grid gap-1 text-sm sm:grid-cols-2">
            {esc.titulares.map((id, i) => {
              const j = porId[id];
              return (
                <li key={i} className="flex items-center gap-2">
                  {j && <Rosto id={j.asset ?? j.id} nac={j.nac} tamanho={26} />}
                  <PosBadge pos={slots[i]?.pos ?? '?'} />
                  <span className="flex-1 truncate">{j?.apelido ?? '—'}</span>
                  {j && <Ovr v={naPos(j, i)} />}
                </li>
              );
            })}
          </ul>
        </Cartao>
      </div>
      {mudou && sel === null && (
        <div className="surgir fixed inset-x-2 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 flex items-center gap-2 rounded-xl border border-canario/40 bg-lousa-3 p-2 pl-3 shadow-2xl lg:inset-x-auto lg:bottom-5 lg:right-6 lg:w-[26rem]" role="status">
          <span className="min-w-0 flex-1 text-sm text-giz-2">Alterações não salvas</span>
          <button className="btn btn-fantasma px-3" onClick={descartar}>
            Descartar
          </button>
          <button className="btn btn-primario px-4" onClick={salvar}>
            Salvar
          </button>
        </div>
      )}
    </div>
  );
}
