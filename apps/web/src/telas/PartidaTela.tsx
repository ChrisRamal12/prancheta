import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { MatchSim, type LanceAtleta, type MatchEvent, type MatchInput, type MatchOutput, type TimedCommand } from '@prancheta/engine';
import { useView } from '../ui/hooks';
import { useJogo } from '../store';
import { motor } from '../engine/client';
import { salvarJogo } from '../persist';
import { Cartao, Carregando, Confirmar } from '../ui/comp';
import { PlayerPartida, PainelStats } from '../match/PlayerPartida';
import { PosJogo } from '../match/PosJogo';
import { ListaLances } from '../match/feedback';
import type { FixtureView, ViewData } from '../engine/views';
import { TimeMini } from './Painel';
import { DiaDeJogo } from './DiaDeJogo';
import { useLiga } from '../liga/ligaStore';
import { ResultadoJogo, Sumula } from './ResultadoJogo';
import { LigaAoVivo } from './LigaAoVivo';

type Estado = { modo: 'pre' } | { modo: 'amigo' } | { modo: 'aovivo'; sim: MatchSim; input: MatchInput; meuTime: 0 | 1 | null } | { modo: 'fimAoVivo'; input: MatchInput; eventos: MatchEvent[]; out: MatchOutput | null; lances: LanceAtleta[] } | { modo: 'replay'; input: MatchInput; eventos: MatchEvent[]; notas: Record<string, number>; minutos: Record<string, number>; lances: LanceAtleta[] };

export default function PartidaTela() {
  const { id } = useParams();
  const { dados, recarregar } = useView('partida', { id });
  const r = useJogo((s) => s.resumo);
  // carreira de jogador: assiste sem controles de técnico, com o atleta em destaque
  const atletaId = r?.atleta?.id;
  const modoJogo = useJogo((s) => s.modo);
  const nav = useNavigate();
  const [estado, setEstado] = useState<Estado>({ modo: 'pre' });
  const [ocupado, setOcupado] = useState(false);
  const ocupadoGlobal = useJogo((s) => s.ocupado);
  const [confirmarSaida, setConfirmarSaida] = useState(false);
  // popup de resultado depois do "simular rápido"
  const [resultadoRapido, setResultadoRapido] = useState(false);
  // vindo do card "Hoje tem jogo" do painel: ?iniciar=aovivo|simular já dispara a ação escolhida
  const [params, setParams] = useSearchParams();
  const iniciar = params.get('iniciar');
  const pedirAmigo = iniciar === 'amigo';
  const aoVivo = estado.modo === 'aovivo' || estado.modo === 'amigo';
  // jogo ao vivo: esconde a navegação (um toque errado descartaria a partida) e avisa antes de fechar a aba
  useEffect(() => {
    if (!aoVivo) return;
    const st = useJogo.getState();
    st.setFoco(true);
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', avisar);
    return () => {
      st.setFoco(false);
      window.removeEventListener('beforeunload', avisar);
    };
  }, [aoVivo]);

  // vindo do painel pelo botão "Jogar ao vivo com o amigo"
  useEffect(() => {
    if (!pedirAmigo || modoJogo !== 'liga') return;
    setEstado({ modo: 'amigo' });
    setParams({}, { replace: true });
  }, [pedirAmigo, modoJogo, setParams]);

  const meuLado = useMemo<0 | 1 | null>(() => {
    if (!dados || !r) return null;
    const meus = [r.clube?.id, r.selecao?.id];
    if (meus.includes(dados.fixture.casa.id)) return 0;
    if (meus.includes(dados.fixture.fora.id)) return 1;
    return null;
  }, [dados, r]);

  if (!dados) return <Carregando />;
  const f = dados.fixture;
  const hoje = r?.jogoHoje === f.id;

  async function jogarAoVivo() {
    setOcupado(true);
    useJogo.getState().setOcupado('Preparando a partida…');
    try {
      const input = await motor.partidaInput(f.id);
      input.ctx.eventos = true;
      const sim = new MatchSim(input);
      setEstado({ modo: 'aovivo', sim, input, meuTime: atletaId ? null : (meuLado ?? 0) });
    } finally {
      setOcupado(false);
      useJogo.getState().setOcupado(null);
    }
  }

  async function concluirDia(cmds: TimedCommand[]) {
    const st = useJogo.getState();
    // ocupado desde já: até o dia fechar, voltar ao painel mostraria o mesmo jogo como "hoje" (e daria para simulá-lo de novo)
    if (modoJogo !== 'liga') st.setOcupado('Encerrando o dia de jogo…');
    await motor.comandosPartida(f.id, cmds);
    if (modoJogo === 'liga') {
      const enviar = st.enviarServidor;
      if (enviar) {
        await enviar({ tipo: 'iniciar_partida', fixture: f.id });
        for (const c of cmds) await enviar({ tipo: 'partida', fixture: f.id, passo: c.passo, cmd: c.cmd as never });
      }
      st.avisar('Partida registrada. O resultado oficial sai quando a rodada avançar.', 'ok');
      return;
    }
    try {
      await motor.avancar(1); // para no dia seguinte (dá para negociar com calma)
      await st.atualizar();
      if (st.slot) void salvarJogo(st.slot);
      recarregar();
      setEstado({ modo: 'pre' });
    } finally {
      st.setOcupado(null);
    }
  }

  async function simular() {
    if (modoJogo === 'liga') {
      // na liga a partida é simulada quando a rodada avança (todos prontos ou o admin força)
      const liga = useLiga.getState();
      if (!liga.euPronto) await liga.marcarPronto(true);
      useJogo.getState().setResultadoAguardado(f.id);
      useJogo.getState().avisar('Pronto! Sua partida será simulada quando a rodada avançar — o resultado aparece aqui.', 'ok');
      nav('/jogo');
      return;
    }
    const st = useJogo.getState();
    // um toque só: um segundo pedido com o motor ocupado simularia também o jogo seguinte
    if (st.ocupado) return;
    st.setOcupado('Simulando a partida…');
    try {
      await motor.avancar(1); // para no dia seguinte (dá para negociar com calma)
      await st.atualizar();
      if (st.slot) void salvarJogo(st.slot);
      recarregar();
      setResultadoRapido(true);
    } finally {
      st.setOcupado(null);
    }
  }

  async function verReplay() {
    setOcupado(true);
    try {
      const rp = await motor.view('replay', { id: f.id });
      if (rp) setEstado({ modo: 'replay', input: rp.input, eventos: rp.eventos, notas: rp.res.notas, minutos: rp.minutos, lances: rp.lances ?? [] });
    } finally {
      setOcupado(false);
    }
  }

  if (estado.modo === 'amigo' && meuLado !== null)
    return (
      <LigaAoVivo
        f={f}
        meuLado={meuLado}
        onSair={() => setEstado({ modo: 'pre' })}
        onConcluida={() => {
          setEstado({ modo: 'pre' });
          nav('/jogo');
        }}
      />
    );
  if (estado.modo === 'aovivo') {
    return (
      <div className="space-y-3">
        <button className="btn btn-fantasma -ml-2" onClick={() => setConfirmarSaida(true)}>
          ← Sair da partida
        </button>
        <Confirmar
          aberto={confirmarSaida}
          perigo
          texto="Sair agora descarta o que aconteceu nesta partida ao vivo (ela volta para antes do apito inicial)."
          onNao={() => setConfirmarSaida(false)}
          onSim={() => {
            setConfirmarSaida(false);
            setEstado({ modo: 'pre' });
          }}
        />
        <PlayerPartida
          input={estado.input}
          modo="aovivo"
          sim={estado.sim}
          meuTime={estado.meuTime}
          foco={atletaId}
          onFim={(cmds, out) => {
            setEstado({ modo: 'fimAoVivo', input: estado.input, eventos: estado.sim.eventos, out, lances: estado.sim.lances.map((l) => ({ ...l })) });
            void concluirDia(cmds);
          }}
        />
      </div>
    );
  }
  if (estado.modo === 'fimAoVivo') {
    return (
      <div className="space-y-3">
        <Cartao titulo="Fim de jogo">
          <p className="text-sm text-giz-2">{modoJogo === 'liga' ? 'Sua partida foi registrada. O resultado vale quando a rodada avançar.' : 'Resultado processado. Os demais jogos do dia também foram simulados.'}</p>
          <div className="mt-2 flex gap-2">
            <button className="btn btn-primario" onClick={() => nav('/jogo')} disabled={!!ocupadoGlobal}>
              Voltar ao painel
            </button>
            {modoJogo !== 'liga' && (
              <button className="btn btn-sec" onClick={() => setEstado({ modo: 'pre' })} disabled={!!ocupadoGlobal}>
                Ver relatório
              </button>
            )}
          </div>
        </Cartao>
        {estado.lances.length > 0 && <ListaLances lances={estado.lances} />}
        {estado.out && <PosJogo input={estado.input} eventos={estado.eventos} notas={estado.out.res.notas} minutos={estado.out.minutos} />}
      </div>
    );
  }
  if (estado.modo === 'replay') {
    return (
      <div className="space-y-3">
        <button className="btn btn-fantasma" onClick={() => setEstado({ modo: 'pre' })}>
          ← Relatório
        </button>
        <PlayerPartida input={estado.input} modo="replay" eventos={estado.eventos} statsFinais={dados.res?.stats} foco={atletaId} />
        {estado.lances.length > 0 && <ListaLances lances={estado.lances} />}
        <PosJogo input={estado.input} eventos={estado.eventos} notas={estado.notas} minutos={estado.minutos} />
      </div>
    );
  }

  const res = dados.res;
  const alvoTatica = r?.selecao && (f.casa.id === r.selecao.id || f.fora.id === r.selecao.id) ? 'selecao' : 'clube';
  if (!res && hoje && meuLado !== null && atletaId)
    return <JogoDoAtleta f={f} ocupado={ocupado || !!ocupadoGlobal} onAoVivo={jogarAoVivo} onSimular={simular} iniciar={iniciar === 'aovivo' || iniciar === 'simular' ? iniciar : undefined} onIniciado={() => setParams({}, { replace: true })} />;
  if (!res && hoje && meuLado !== null)
    return (
      <DiaDeJogo
        f={f}
        meuLado={meuLado}
        alvo={alvoTatica}
        ocupado={ocupado}
        onAoVivo={jogarAoVivo}
        onAmigo={modoJogo === 'liga' ? () => setEstado({ modo: 'amigo' }) : undefined}
        onSimular={simular}
        onTatica={() => nav(alvoTatica === 'selecao' ? '/tatica-selecao' : '/tatica')}
        iniciar={iniciar === 'aovivo' || iniciar === 'simular' ? iniciar : undefined}
        onIniciado={() => setParams({}, { replace: true })}
      />
    );
  return (
    <div className="space-y-3">
      <ResultadoJogo id={f.id} aberto={resultadoRapido} onFechar={() => setResultadoRapido(false)} onDetalhes={() => {}} />
      <Cartao titulo={`${f.compNome} · ${f.fase}${f.grupo ? ` · ${f.grupo}` : ''}`} acao={<span className="text-xs text-giz-3">{f.data}</span>}>
        <div className="flex items-center justify-between gap-2 py-3">
          <div className="flex flex-1 flex-col items-center gap-1 text-center">
            <TimeMini t={f.casa} tamanho={64} nome={false} />
            <span className="font-semibold">{f.casa.nome}</span>
          </div>
          <div className="text-center">
            {res ? (
              <>
                <div className="num text-5xl font-extrabold text-canario">
                  {res.gc} – {res.gf}
                </div>
                {res.pc !== undefined && <div className="text-sm text-giz-2">pênaltis {res.pc} – {res.pf}</div>}
                {res.prorrogacao && res.pc === undefined && <div className="text-xs text-giz-3">após prorrogação</div>}
                <div className="text-xs text-giz-3">Público {res.publico.toLocaleString('pt-BR')}</div>
              </>
            ) : (
              <div className="titulo-placar text-4xl text-giz-3">×</div>
            )}
          </div>
          <div className="flex flex-1 flex-col items-center gap-1 text-center">
            <TimeMini t={f.fora} tamanho={64} nome={false} />
            <span className="font-semibold">{f.fora.nome}</span>
          </div>
        </div>
        {!res && (
          <div className="flex flex-wrap justify-center gap-2">
            <p className="text-sm text-giz-3">Partida marcada para {f.data}.</p>
          </div>
        )}
        {res && <Sumula res={res} className="mt-1 border-t border-borda pt-3" />}
        {res && dados.temReplay && (
          <div className="mt-3 flex justify-center">
            <button className="btn btn-primario" onClick={verReplay} disabled={ocupado}>
              ▶ Assistir replay em 2D
            </button>
          </div>
        )}
      </Cartao>
      {res && res.stats && <PainelStats stats={res.stats} input={{ casa: { nome: f.casa.nome, sigla: f.casa.sigla, cores: f.casa.cores }, fora: { nome: f.fora.nome, sigla: f.fora.sigla, cores: f.fora.cores } } as unknown as MatchInput} />}
      {res && Object.keys(res.notas).length > 0 && dados.temReplay && <Cartao titulo="Notas">{<NotasPorTime res={res} f={f} />}</Cartao>}
    </div>
  );
}

type ResPartida = NonNullable<NonNullable<ViewData<'partida'>>['res']>;

/** Linha curta com os números do jogador (os que pesam na nota). */
function numeros(e: NonNullable<ResPartida['estat']>[string]): string {
  const partes: string[] = [];
  if (e.g) partes.push(`⚽ ${e.g}`);
  if (e.a) partes.push(`🅰️ ${e.a}`);
  if (e.pos === 'GOL') {
    partes.push(`${e.dfs} defesa${e.dfs === 1 ? '' : 's'}`);
    if (e.dpen) partes.push(`${e.dpen} pênalti defendido`);
    partes.push(`${e.gs} sofrido${e.gs === 1 ? '' : 's'}`);
  } else if (e.ch) partes.push(`${e.ca}/${e.ch} chutes no alvo`);
  if (e.pc + e.pe) partes.push(`${e.pc}/${e.pc + e.pe} passes`);
  if (e.dg + e.dp) partes.push(`${e.dg}/${e.dg + e.dp} divididas`);
  if (e.bl) partes.push(`${e.bl} bloqueio${e.bl === 1 ? '' : 's'}`);
  if (e.int >= 3) partes.push(`${e.int} bolas recuperadas`);
  if (e.pp) partes.push('pênalti perdido');
  return partes.join(' · ');
}

/** Notas separadas por time (mandante | visitante), com os números de cada um. */
function NotasPorTime({ res, f }: { res: ResPartida; f: { casa: { nome: string }; fora: { nome: string } } }) {
  const estat = res.estat ?? {};
  const lado = (id: string): 0 | 1 | null => estat[id]?.t ?? res.gols.find((g) => g.jogador === id)?.time ?? res.cartoes.find((c) => c.jogador === id)?.time ?? null;
  const ids = Object.keys(res.notas);
  const coluna = (tm: 0 | 1, nome: string) => {
    const meus = ids.filter((id) => lado(id) === tm).sort((a, b) => res.notas[b] - res.notas[a]);
    return (
      <div className="min-w-0">
        <div className="etiqueta mb-1.5">{nome}</div>
        <ul className="space-y-1.5">
          {meus.map((id) => {
            const e = estat[id];
            const n = res.notas[id];
            return (
              <li key={id} className="flex items-start gap-2 text-sm">
                {e && <span className="num mt-0.5 w-8 shrink-0 text-[11px] font-semibold text-giz-3">{e.pos}</span>}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">
                    {res.nomes[id]} {id === res.mvp && <span title="Craque do jogo">⭐</span>}
                  </span>
                  {e && <span className="block text-[11px] leading-snug text-giz-3">{numeros(e)}</span>}
                </span>
                <b className={`num shrink-0 rounded px-1.5 py-0.5 text-sm ${n >= 8 ? 'bg-grama text-black' : n >= 7 ? 'bg-grama-suave text-grama' : n >= 6 ? 'bg-lousa-4 text-giz' : 'bg-tijolo-suave text-tijolo'}`}>{n.toFixed(1)}</b>
              </li>
            );
          })}
        </ul>
      </div>
    );
  };
  // sem o lado de cada jogador (partidas antigas), mostra a lista única
  if (!ids.some((id) => lado(id) !== null))
    return (
      <ul className="grid gap-x-4 gap-y-0.5 text-sm sm:grid-cols-2">
        {ids
          .sort((a, b) => res.notas[b] - res.notas[a])
          .map((id) => (
            <li key={id} className="flex justify-between">
              <span>
                {res.nomes[id]} {id === res.mvp ? '⭐' : ''}
              </span>
              <b className="num">{res.notas[id].toFixed(1)}</b>
            </li>
          ))}
      </ul>
    );
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {coluna(0, f.casa.nome)}
      {coluna(1, f.fora.nome)}
    </div>
  );
}

/** Dia de jogo na carreira de jogador: a escalação é do técnico (IA); o atleta assiste ou simula. */
function JogoDoAtleta({ f, ocupado, onAoVivo, onSimular, iniciar, onIniciado }: { f: FixtureView; ocupado: boolean; onAoVivo: () => void; onSimular: () => void; iniciar?: 'aovivo' | 'simular'; onIniciado: () => void }) {
  const { dados: a } = useView('atleta');
  const iniciado = useRef<string | null>(null);
  useEffect(() => {
    if (!iniciar || iniciado.current === iniciar) return;
    iniciado.current = iniciar;
    onIniciado();
    if (iniciar === 'aovivo') onAoVivo();
    else onSimular();
  }, [iniciar]);
  const s = a?.proximo?.jogo.id === f.id ? a.proximo.situacao : null;
  return (
    <Cartao titulo={`${f.compNome} · ${f.fase}`} acao={<span className="text-xs text-giz-3">{f.data}</span>}>
      <div className="flex items-center justify-center gap-4 py-3">
        <TimeMini t={f.casa} tamanho={56} />
        <span className="titulo-placar text-3xl text-giz-3">×</span>
        <TimeMini t={f.fora} tamanho={56} />
      </div>
      {s && (
        <p className="mb-3 text-center text-sm text-giz-2">
          {s.tipo === 'titular' ? 'Você é titular.' : s.tipo === 'reserva' ? 'Você começa no banco.' : `Você está fora (${s.motivo}).`} A escalação e as trocas são do técnico.
        </p>
      )}
      {a && (
        <div className="mb-3" role="radiogroup" aria-label="Decisões em campo">
          <span className="etiqueta block text-center">Decisões em campo</span>
          <div className="mt-1 grid grid-cols-3 gap-1.5">
            {a.niveisAtividade.map((n) => (
              <button key={n.nivel} role="radio" aria-checked={a.atividade === n.nivel} className={`btn px-2 py-2 text-sm ${a.atividade === n.nivel ? 'btn-primario' : 'btn-sec'}`} onClick={() => void useJogo.getState().comando({ tipo: 'atleta_atividade', nivel: n.nivel })} disabled={ocupado}>
                {n.nome}
              </button>
            ))}
          </div>
          <p className="mt-1 text-center text-xs text-giz-3">{a.niveisAtividade.find((n) => n.nivel === a.atividade)?.desc}</p>
        </div>
      )}
      <button className="btn btn-primario w-full py-4 text-lg" onClick={onAoVivo} disabled={ocupado}>
        ▶ Assistir ao jogo
      </button>
      <button className="btn btn-sec mt-2 w-full py-3" onClick={onSimular} disabled={ocupado}>
        Simular rápido
      </button>
    </Cartao>
  );
}
