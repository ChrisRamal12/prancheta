import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Pe, Pos, TreinoIndividual } from '@prancheta/engine';
import { motor } from '../engine/client';
import type { ViewData } from '../engine/views';
import { useJogo } from '../store';
import { salvarJogo } from '../persist';
import { Carregando, Seletor } from '../ui/comp';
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

/** Criação do atleta (carreira de jogador, beta): dados, posição, ponto forte e clube onde começa. */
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
    if (!clube) return setInfo(null);
    void motor.view('novoAtletaInfo', { clube, pos, idade }).then(setInfo);
  }, [clube, pos, idade]);

  async function comecar() {
    if (!clube) return;
    setCriando(true);
    useJogo.getState().setOcupado('Assinando seu primeiro contrato…');
    try {
      const r = await motor.aplicarNaBase([{ seq: 1, humano: 'solo', cmd: { tipo: 'criar_atleta', atleta: { nome: nome.trim() || 'Craque da Base', apelido: apelido.trim() || undefined, pos, pe, nac, clube, idade, alt, pontoForte: forte } } }]);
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
        Você é um jogador de 16 a 19 anos começando no profissional. O técnico do clube é da IA: ele escala quem está melhor. Treine, jogue bem para ganhar a confiança dele, decida as propostas e as renovações e
        construa sua história até a seleção.
      </p>
      {erro && <p className="mb-3 rounded-lg bg-tijolo/20 p-3 text-tijolo">{erro}</p>}
      {!clubes ? (
        <Carregando texto="Montando o mundo de 2026 (clubes, elencos, calendário)…" />
      ) : (
        <div className="space-y-4">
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
                <span className="etiqueta mb-1 block">Altura: {alt} cm</span>
                <input type="range" min={160} max={200} value={alt} onChange={(e) => setAlt(Number(e.target.value))} className="w-full accent-canario" aria-label="Altura" />
              </label>
            </div>
          </section>
          <section className="cartao space-y-4 p-4">
            <div>
              <span className="etiqueta mb-1 block">Posição</span>
              <div className="flex flex-wrap gap-1.5">
                {POSICOES.map((p) => (
                  <button key={p.v} onClick={() => setPos(p.v)} className={`rounded-lg px-3 py-2 text-sm font-semibold ${p.v === pos ? 'bg-canario text-black' : 'bg-lousa-3 text-giz-2 hover:bg-lousa-4'}`} aria-pressed={p.v === pos}>
                    <span className="num mr-1">{p.v}</span>
                    <span className="hidden font-normal sm:inline">{p.nome}</span>
                  </button>
                ))}
              </div>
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
          <section className="cartao p-4">
            <h2 className="titulo-placar mb-1 text-xl">Onde você começa</h2>
            <p className="mb-2 text-sm text-giz-3">Clube grande: mais exposição, menos minutos. Clube pequeno: mais chances de jogar logo e chamar a atenção.</p>
            <EscolhaClube clubes={clubes} valor={clube} onChange={setClube} />
            {info && clubeNome && (
              <div className="mt-3 rounded-xl border border-borda bg-lousa-3 p-3 text-sm">
                No <b>{clubeNome}</b> você começa com overall <b className="num text-canario">{info.inicial}</b> (o nível do elenco é {info.nivel}).{' '}
                {info.aFrente === 0 ? 'Ninguém à sua frente na posição: chance de jogar desde cedo.' : `${info.aFrente} jogador${info.aFrente > 1 ? 'es' : ''} à sua frente na posição: vai ter que brigar por espaço.`}
              </div>
            )}
          </section>
          <div className="flex justify-end">
            <button className="btn btn-primario px-6 py-3 text-base" disabled={criando || !clube} onClick={comecar}>
              {criando ? 'Preparando…' : 'Assinar o primeiro contrato'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
