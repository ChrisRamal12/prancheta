import { useEffect, useRef, useState } from 'react';
import { FORMACOES, NOMES_FORMACAO, DraftX1, MatchSim, aplicarAjuste, escolhaIA, fichaDraft, inputX1, rngFor, type EstadoDraft, type Formacao, type MatchInput, type MatchOutput, type ModoDraft, type NivelIA, type Tatica } from '@prancheta/engine';
import { motor } from '../engine/client';
import { PlayerPartida } from '../match/PlayerPartida';
import { Carregando, Seletor } from '../ui/comp';
import { AjusteFinal, ResultadoX1, TelaDraft, aberturaMs, ordemInicial } from './X1Draft';

const NIVEIS: { v: NivelIA; nome: string }[] = [
  { v: 'facil', nome: 'Fácil' },
  { v: 'normal', nome: 'Normal' },
  { v: 'dificil', nome: 'Difícil' },
];
const MENTALIDADES: { v: Tatica['mentalidade']; nome: string }[] = [
  { v: 1, nome: 'Retranca' },
  { v: 2, nome: 'Defensiva' },
  { v: 3, nome: 'Equilibrada' },
  { v: 4, nome: 'Ofensiva' },
  { v: 5, nome: 'Tudo ao ataque' },
];
/** formações que a IA usa (sorteada a cada draft) */
const FORMACOES_IA: Formacao[] = ['4-3-3', '4-4-2', '4-2-3-1', '3-5-2'];
const PRAZO_ESCOLHA_MS = 15_000;
/** a IA "pensa" um pouco depois que o pacote abre */
const PENSA_MS = 900;

type Fase = 'config' | 'carregando' | 'draft' | 'ajuste' | 'jogo' | 'fim';

/**
 * X1 contra o computador: o mesmo draft (pacotes, ordem serpente, 15 s por escolha), mas a IA escolhe as
 * cartas dela e comanda o time na partida. Tudo roda no aparelho, sem internet.
 */
export function X1Solo({ nome, onSair }: { nome: string; onSair: () => void }) {
  const [modo, setModo] = useState<ModoDraft>('mundial');
  const [nivel, setNivel] = useState<NivelIA>('normal');
  const [formacao, setFormacao] = useState<Formacao>('4-3-3');
  const [mentalidade, setMentalidade] = useState<Tatica['mentalidade']>(3);
  const [fase, setFase] = useState<Fase>('config');
  const [erro, setErro] = useState<string | null>(null);
  const [estado, setEstado] = useState<EstadoDraft | null>(null);
  const [prazoAte, setPrazoAte] = useState(0);
  const [ajuste, setAjuste] = useState<{ titulares: string[]; reservas: string[] } | null>(null);
  const [jogo, setJogo] = useState<{ input: MatchInput; sim: MatchSim } | null>(null);
  const [resultado, setResultado] = useState<MatchOutput | null>(null);
  const draft = useRef<{ d: DraftX1; formIA: Formacao; seed: string } | null>(null);
  const eu = nome.trim() || 'Técnico';
  const nomeIA = `Computador (${NIVEIS.find((n) => n.v === nivel)?.nome})`;

  const publicar = () => {
    const d = draft.current!.d;
    const e = JSON.parse(JSON.stringify(d.estado)) as EstadoDraft;
    setEstado(e);
    setPrazoAte(Date.now() + aberturaMs(e) + PRAZO_ESCOLHA_MS);
    if (e.fim) {
      setAjuste(ordemInicial(e.escolhas[0]));
      setFase('ajuste');
    }
  };

  async function comecar() {
    setErro(null);
    setFase('carregando');
    try {
      await motor.prepararX1();
      const pool = await motor.poolDraft(modo);
      const seed = `solo:${Date.now()}`;
      const r = rngFor(seed, 'formacao');
      const formIA = FORMACOES_IA[Math.floor(r.next() * FORMACOES_IA.length)];
      draft.current = { d: new DraftX1(pool, modo, [formacao, formIA], seed), formIA, seed };
      setFase('draft');
      publicar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
      setFase('config');
    }
  }

  // vez da IA: espera o pacote abrir, "pensa" e escolhe; na minha vez, tempo esgotado = melhor carta
  useEffect(() => {
    if (fase !== 'draft' || !estado || estado.fim) return;
    const c = draft.current!;
    if (estado.vez === 1) {
      const t = setTimeout(() => {
        const id = escolhaIA(c.d.estado.pacote, nivel, rngFor(c.seed, 'ia', c.d.estado.rodada));
        if (id && c.d.escolher(1, id)) publicar();
      }, aberturaMs(estado) + PENSA_MS);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => {
      c.d.automatico();
      publicar();
    }, Math.max(0, prazoAte - Date.now()));
    return () => clearTimeout(t);
    // publicar só lê refs e setters
  }, [fase, estado, prazoAte, nivel]);

  function escolher(id: string) {
    const c = draft.current;
    if (c && c.d.escolher(0, id)) publicar();
  }

  function apito() {
    const c = draft.current!;
    const e = c.d.estado;
    const meus = (ajuste && aplicarAjuste(e.escolhas[0], ajuste.titulares, ajuste.reservas)) || e.escolhas[0];
    const casa = fichaDraft(0, eu, formacao, mentalidade, meus);
    const fora = fichaDraft(1, 'Computador', c.formIA, nivel === 'dificil' ? 4 : 3, e.escolhas[1]);
    // o time do computador faz as próprias substituições
    fora.ia = true;
    fora.nome = 'Computador';
    fora.sigla = 'CPU';
    const input = inputX1(casa, fora, c.seed);
    setResultado(null);
    setJogo({ input, sim: new MatchSim(input) });
    setFase('jogo');
  }

  function deNovo() {
    draft.current = null;
    setEstado(null);
    setAjuste(null);
    setJogo(null);
    setResultado(null);
    setFase('config');
  }

  if (fase === 'carregando') return <Carregando texto="Separando as figurinhas…" />;

  if (fase === 'fim' && jogo && resultado)
    return (
      <ResultadoX1
        input={jogo.input}
        out={resultado}
        meuLado={0}
        tecnicos={[eu, nomeIA]}
        rotulo="X1 contra o computador"
        acoes={
          <>
            <button className="btn btn-primario btn-grande" onClick={deNovo}>
              Jogar de novo
            </button>
            <button className="btn btn-sec btn-grande" onClick={onSair}>
              Sair
            </button>
          </>
        }
      />
    );

  if (fase === 'jogo' && jogo)
    return (
      <PlayerPartida
        input={jogo.input}
        modo="aovivo"
        sim={jogo.sim}
        meuTime={0}
        onFim={(_c, out) => {
          setResultado(out ?? jogo.sim.output());
          setFase('fim');
        }}
      />
    );

  if (fase === 'ajuste' && estado && ajuste)
    return (
      <AjusteFinal
        escolhas={estado.escolhas[0]}
        formacao={formacao}
        titulares={ajuste.titulares}
        reservas={ajuste.reservas}
        onMudar={(titulares, reservas) => setAjuste({ titulares, reservas })}
        pronto={false}
        onPronto={apito}
        rodape={<p className="text-center text-xs text-giz-3">O computador vai de {NOMES_FORMACAO[draft.current!.formIA]}.</p>}
      />
    );

  if (fase === 'draft' && estado) return <TelaDraft estado={estado} meuLado={0} nomes={[eu, nomeIA]} prazoAte={estado.vez === 0 ? prazoAte : Date.now() + PRAZO_ESCOLHA_MS} onEscolher={escolher} />;

  return (
    <section className="cartao space-y-3 p-5" aria-label="Contra o computador">
      <h2 className="titulo-placar text-2xl">Draft contra o computador</h2>
      <p className="text-sm text-giz-2">Vocês abrem pacotes e escolhem um jogador de cada vez (11 titulares e 2 reservas), depois jogam a partida. Funciona sem internet.</p>
      {erro && <p className="rounded-lg bg-tijolo/20 p-3 text-sm text-tijolo">{erro}</p>}
      <Seletor
        rotulo="Banco de jogadores"
        valor={modo}
        onChange={setModo}
        opcoes={[
          { v: 'mundial', nome: 'Mundial' },
          { v: 'brasileirao', nome: 'Brasileirão' },
        ]}
      />
      <Seletor rotulo="Nível do computador" valor={nivel} onChange={setNivel} opcoes={NIVEIS} />
      <Seletor rotulo="Sua formação" valor={formacao} onChange={setFormacao} opcoes={(Object.keys(FORMACOES) as Formacao[]).map((f) => ({ v: f, nome: NOMES_FORMACAO[f] }))} />
      <Seletor rotulo="Sua postura" valor={mentalidade} onChange={setMentalidade} opcoes={MENTALIDADES} />
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-primario btn-grande flex-1" onClick={() => void comecar()}>
          Abrir o primeiro pacote
        </button>
        <button className="btn btn-fantasma" onClick={onSair}>
          Voltar
        </button>
      </div>
    </section>
  );
}
