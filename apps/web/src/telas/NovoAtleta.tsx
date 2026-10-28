import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Pe, Pos, TreinoIndividual } from '@prancheta/engine';
import { CABELOS, NOMES_BARBA, NOMES_BOCA, NOMES_ESTILO_CABELO, OPCOES_FACE, PELES, faceId, type Face } from '@prancheta/data/assets';
import { motor } from '../engine/client';
import type { ViewData } from '../engine/views';
import { useJogo } from '../store';
import { listarSaves, salvarJogo } from '../persist';
import { cabeNovaCarreira, pedirApoio } from '../liga/apoio';
import { Carregando, Seletor } from '../ui/comp';
import { Rosto } from '../ui/assets';
import { EscolhaClube, type ListaClubes, type ListaSelecoes } from './NovoJogo';

const POSICOES: { v: Pos; nome: string }[] = [
  { v: 'GOL', nome: 'Goleiro' },
  { v: 'ZAG', nome: 'Zagueiro' },
  { v: 'LD', nome: 'Lateral-direito' },
  { v: 'LE', nome: 'Lateral-esquerdo' },
  { v: 'VOL', nome: 'Volante' },
  { v: 'MC', nome: 'Meio-campo' },
  { v: 'MEI', nome: 'Meia' },
  { v: 'PD', nome: 'Ponta-direita' },
  { v: 'PE', nome: 'Ponta-esquerda' },
  { v: 'ATA', nome: 'Centroavante' },
];

const FORTES: { v: TreinoIndividual; nome: string; linha: boolean; gol: boolean }[] = [
  { v: 'finalizacao', nome: 'Finalização', linha: true, gol: false },
  { v: 'tecnica', nome: 'Drible e técnica', linha: true, gol: false },
  { v: 'passe', nome: 'Passe e visão', linha: true, gol: false },
  { v: 'defesa', nome: 'Marcação', linha: true, gol: false },
  { v: 'fisico', nome: 'Físico', linha: true, gol: true },
  { v: 'mental', nome: 'Cabeça fria', linha: true, gol: true },
  { v: 'goleiro', nome: 'Reflexos', linha: false, gol: true },
];

function Amostra({ cor, ativo, onClick, rotulo }: { cor: string; ativo: boolean; onClick: () => void; rotulo: string }) {
  return <button onClick={onClick} aria-label={rotulo} aria-pressed={ativo} title={rotulo} className={`h-8 w-8 rounded-full border-2 ${ativo ? 'border-canario ring-2 ring-canario/40' : 'border-white/10'}`} style={{ background: cor }} />;
}

/** Editor de rosto: pele, cor e estilo do cabelo, barba e boca (sem foto, o jogo desenha o rosto). */
function EditorRosto({ face, onChange, cores }: { face: Face; onChange: (f: Face) => void; cores: string[] }) {
  const set = (k: keyof Face, v: number) => onChange({ ...face, [k]: v });
  const sortear = () => onChange({ p: Math.floor(Math.random() * OPCOES_FACE.p), c: Math.floor(Math.random() * OPCOES_FACE.c), e: Math.floor(Math.random() * OPCOES_FACE.e), b: Math.floor(Math.random() * OPCOES_FACE.b), m: Math.floor(Math.random() * OPCOES_FACE.m) });
  return (
    <div className="flex flex-wrap items-start gap-4">
      <div className="flex flex-col items-center gap-2">
        <Rosto id={faceId(face)} cores={cores} tamanho={112} />
        <button className="btn btn-sec text-sm" onClick={sortear}>
          🎲 Sortear
        </button>
      </div>
      <div className="min-w-0 flex-1 space-y-3">
        <div>
          <span className="etiqueta mb-1 block">Pele</span>
          <div className="flex flex-wrap gap-1.5">
            {PELES.map((c, i) => (
              <Amostra key={c} cor={c} ativo={face.p === i} onClick={() => set('p', i)} rotulo={`Tom de pele ${i + 1}`} />
            ))}
          </div>
        </div>
        <div>
          <span className="etiqueta mb-1 block">Cor do cabelo</span>
          <div className="flex flex-wrap gap-1.5">
            {CABELOS.map((c, i) => (
              <Amostra key={c} cor={c} ativo={face.c === i} onClick={() => set('c', i)} rotulo={`Cor de cabelo ${i + 1}`} />
            ))}
          </div>
        </div>
        <Seletor rotulo="Cabelo" valor={face.e} onChange={(v) => set('e', v)} opcoes={NOMES_ESTILO_CABELO.map((n, i) => ({ v: i, nome: n }))} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Seletor rotulo="Barba" valor={face.b} onChange={(v) => set('b', v)} opcoes={NOMES_BARBA.slice(0, 3).map((n, i) => ({ v: i, nome: n }))} />
          <Seletor rotulo="Expressão" valor={face.m} onChange={(v) => set('m', v)} opcoes={NOMES_BOCA.map((n, i) => ({ v: i, nome: n }))} />
        </div>
      </div>
    </div>
  );
}

/** Criação do atleta (carreira de jogador, beta): rosto, dados, posição, ponto forte e onde começa (ou o modo raiz). */
export function NovoAtleta() {
  const nav = useNavigate();
  const [clubes, setClubes] = useState<ListaClubes | null>(null);
  const [selecoes, setSelecoes] = useState<ListaSelecoes | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [apelido, setApelido] = useState('');
  const [pos, setPos] = useState<Pos>('ATA');
  const [pe, setPe] = useState<Pe>('D');
  const [idade, setIdade] = useState(17);
  const [alt, setAlt] = useState(180);
  const [nac, setNac] = useState('BRA');
  const [forte, setForte] = useState<TreinoIndividual>('finalizacao');
  const [raiz, setRaiz] = useState(false);
  const [face, setFace] = useState<Face>({ p: 3, c: 0, e: 0, b: 0, m: 0 });
  const [clube, setClube] = useState<string | null>(null);
  const [info, setInfo] = useState<ViewData<'novoAtletaInfo'>>(null);
  const [criando, setCriando] = useState(false);

  useEffect(() => {
    motor
      .criarBase({})
      .then(async () => {
        setClubes(await motor.view('clubes', { jogaveis: true }));
        setSelecoes(await motor.view('selecoesLista'));
      })
      .catch((e) => setErro(String(e?.message ?? e)));
  }, []);

  // ponto forte coerente com a posição (goleiro não tem "finalização")
  const fortes = useMemo(() => FORTES.filter((f) => (pos === 'GOL' ? f.gol : f.linha)), [pos]);
  useEffect(() => {
    if (!fortes.some((f) => f.v === forte)) setForte(fortes[0].v);
  }, [fortes, forte]);

  useEffect(() => {
    if (!clubes || (!clube && !raiz)) return setInfo(null);
    void motor.view('novoAtletaInfo', { clube: clube ?? undefined, pos, idade, alt, pontoForte: forte, raiz, nac, pe }).then(setInfo);
  }, [clubes, clube, pos, idade, alt, forte, raiz, nac, pe]);

  async function comecar() {
    if (!clube && !raiz) return;
    // modo grátis: uma carreira por aparelho
    if (!cabeNovaCarreira((await listarSaves()).length)) return pedirApoio('saves');
    setCriando(true);
    useJogo.getState().setOcupado(raiz ? 'Sorteando um clube da Série D…' : 'Assinando seu primeiro contrato…');
    try {
      const r = await motor.aplicarNaBase([
        { seq: 1, humano: 'solo', cmd: { tipo: 'criar_atleta', atleta: { nome: nome.trim() || 'Craque da Base', apelido: apelido.trim() || undefined, pos, pe, nac, clube: clube ?? '', idade, alt, pontoForte: forte, raiz, face: faceId(face) } } },
      ]);
      if (!r[0].ok) throw new Error(r[0].msg);
      await motor.definirHumano('solo');
      const slot = 's' + Date.now().toString(36);
      await useJogo.getState().setCarregado('solo', slot);
      await salvarJogo(slot);
      nav('/jogo');
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
      setCriando(false);
    } finally {
      useJogo.getState().setOcupado(null);
    }
  }

  const clubeNome = clubes?.find((c) => c.id === clube)?.curto;
  const coresCamisa = clubes?.find((c) => c.id === clube)?.cores ?? ['#1d6b3a', '#ffffff'];
  const altTexto = alt >= 188 ? 'alto: ganha no cabeceio e na força' : alt <= 172 ? 'baixo: ganha em agilidade, velocidade e drible' : 'altura média: equilibrado';
  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      <button className="btn btn-fantasma mb-2" onClick={() => nav('/')}>
        ← Voltar
      </button>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="titulo-placar text-4xl text-canario">Carreira de jogador</h1>
        <span className="rounded-md bg-grama px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-black">Beta</span>
      </div>
      <p className="mb-4 max-w-2xl text-sm text-giz-2">
        Você é um jogador de 16 a 19 anos começando no profissional. O técnico do clube é da IA: ele escala quem está melhor. Treine, jogue bem para ganhar a confiança dele, decida os lances, as propostas e o que fazer
        com o dinheiro.
      </p>
      {erro && <p className="mb-3 rounded-lg bg-tijolo/20 p-3 text-tijolo">{erro}</p>}
      {!clubes ? (
        <Carregando texto="Montando o mundo de 2026 (clubes, elencos, calendário)…" />
      ) : (
        <div className="space-y-4">
          <section className="grid gap-3 sm:grid-cols-2">
            <button onClick={() => setRaiz(false)} aria-pressed={!raiz} className={`cartao p-4 text-left transition ${!raiz ? 'border-canario bg-canario-suave ring-2 ring-canario' : 'opacity-70 hover:opacity-100'}`}>
              <span className="titulo-placar block text-2xl">Escolher o clube</span>
              <span className="text-sm text-giz-2">Você decide onde começa. Todo mundo começa com overall 58: em clube grande é mais difícil ganhar espaço.</span>
            </button>
            <button onClick={() => setRaiz(true)} aria-pressed={raiz} className={`cartao p-4 text-left transition ${raiz ? 'border-canario bg-canario-suave ring-2 ring-canario' : 'opacity-70 hover:opacity-100'}`}>
              <span className="titulo-placar block text-2xl">🌱 Modo raiz</span>
              <span className="text-sm text-giz-2">Um clube aleatório da Série D, overall 49. Do campinho até a seleção, do jeito mais difícil.</span>
            </button>
          </section>
          <section className="cartao p-4">
            <h2 className="titulo-placar mb-3 text-xl">Seu rosto</h2>
            <EditorRosto face={face} onChange={setFace} cores={coresCamisa} />
          </section>
          <section className="cartao grid gap-4 p-4 sm:grid-cols-2">
            <label className="block">
              <span className="etiqueta mb-1 block">Nome completo</span>
              <input className="campo-input" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Ronaldo Nazário" maxLength={40} />
            </label>
            <label className="block">
              <span className="etiqueta mb-1 block">Nome na camisa</span>
              <input className="campo-input" value={apelido} onChange={(e) => setApelido(e.target.value)} placeholder="Ex.: Ronaldinho" maxLength={24} />
            </label>
            <label className="block">
              <span className="etiqueta mb-1 block">Nacionalidade</span>
              <select className="campo-input" value={nac} onChange={(e) => setNac(e.target.value)}>
                {(selecoes ?? []).map((s) => (
                  <option key={s.id} value={s.id} className="bg-lousa-2">
                    {s.nome}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="etiqueta mb-1 block">Idade: {idade} anos</span>
                <input type="range" min={16} max={19} value={idade} onChange={(e) => setIdade(Number(e.target.value))} className="w-full accent-canario" aria-label="Idade" />
              </label>
              <label className="block">
                <span className="etiqueta mb-1 block">Altura: {(alt / 100).toFixed(2).replace('.', ',')} m</span>
                <input type="range" min={160} max={200} value={alt} onChange={(e) => setAlt(Number(e.target.value))} className="w-full accent-canario" aria-label="Altura" />
              </label>
            </div>
            <p className="text-xs text-giz-3 sm:col-span-2">Altura {altTexto}.</p>
          </section>
          <section className="cartao space-y-4 p-4">
            <div>
              <span className="etiqueta mb-1 block">Posição</span>
              <div className="flex flex-wrap gap-1.5">
                {POSICOES.map((p) => (
                  <button key={p.v} onClick={() => setPos(p.v)} className={`rounded-lg px-3 py-2 text-sm font-semibold ${p.v === pos ? 'bg-canario text-black' : 'bg-lousa-3 text-giz-2 hover:bg-lousa-4'}`} aria-pressed={p.v === pos} aria-label={`${p.v}: ${p.nome}`}>
                    <span className="num mr-1">{p.v}</span>
                    <span className="hidden font-normal sm:inline">{p.nome}</span>
                  </button>
                ))}
              </div>
              {info && info.melhores.length > 0 && (
                <p className="mt-2 text-sm text-giz-2">
                  Para o seu biotipo, as melhores posições são:{' '}
                  {info.melhores.map((m, i) => (
                    <button key={m.pos} className={`mr-1 underline-offset-2 hover:underline ${m.pos === pos ? 'font-bold text-canario' : ''}`} onClick={() => setPos(m.pos)} aria-label={`Jogar de ${m.pos} (overall ${m.ovr})`}>
                      {m.pos} {m.ovr}
                      {i < info.melhores.length - 1 ? ',' : ''}
                    </button>
                  ))}
                </p>
              )}
            </div>
            <Seletor
              rotulo="Pé bom"
              valor={pe}
              onChange={setPe}
              opcoes={[
                { v: 'D', nome: 'Direito' },
                { v: 'E', nome: 'Esquerdo' },
                { v: 'A', nome: 'Os dois' },
              ]}
            />
            <Seletor rotulo="Ponto forte" valor={forte} onChange={setForte} opcoes={fortes.map((f) => ({ v: f.v, nome: f.nome }))} />
          </section>
          {raiz ? (
            <section className="cartao p-4 text-sm">
              <h2 className="titulo-placar mb-1 text-xl">Onde você começa</h2>
              <p className="text-giz-2">
                O clube é sorteado entre os da Série D quando você assinar. Overall de partida: <b className="num text-canario">{info?.inicial ?? 49}</b> (49 + o efeito da altura na posição).
              </p>
            </section>
          ) : (
            <section className="cartao p-4">
              <h2 className="titulo-placar mb-1 text-xl">Onde você começa</h2>
              <p className="mb-2 text-sm text-giz-3">Clube grande: mais exposição, menos minutos. Clube pequeno: mais chances de jogar logo e chamar a atenção.</p>
              <EscolhaClube clubes={clubes} valor={clube} onChange={setClube} />
              {info && clubeNome && (
                <div className="mt-3 rounded-xl border border-borda bg-lousa-3 p-3 text-sm">
                  No <b>{clubeNome}</b> você começa com overall <b className="num text-canario">{info.inicial}</b> (o nível do elenco é {info.nivel}).{' '}
                  {!info.aFrente ? 'Ninguém à sua frente na posição: chance de jogar desde cedo.' : `${info.aFrente} jogador${info.aFrente > 1 ? 'es' : ''} à sua frente na posição: vai ter que brigar por espaço.`}
                </div>
              )}
            </section>
          )}
          <div className="flex justify-end">
            <button className="btn btn-primario px-6 py-3 text-base" disabled={criando || (!clube && !raiz)} onClick={comecar}>
              {criando ? 'Preparando…' : raiz ? 'Sortear meu clube e assinar' : 'Assinar o primeiro contrato'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
