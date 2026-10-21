import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { MatchSim, type MatchEvent, type MatchInput, type MatchOutput, type TimedCommand } from '@prancheta/engine';
import { useView } from '../ui/hooks';
import { useJogo } from '../store';
import { motor } from '../engine/client';
import { salvarJogo } from '../persist';
import { Cartao, Carregando, Confirmar, Modal } from '../ui/comp';
import { PlayerPartida, PainelStats } from '../match/PlayerPartida';
import { PosJogo, Notas } from '../match/PosJogo';
import { TimeMini } from './Painel';
import { DiaDeJogo } from './DiaDeJogo';

type Estado = { modo: 'pre' } | { modo: 'aovivo'; sim: MatchSim; input: MatchInput; meuTime: 0 | 1 } | { modo: 'fimAoVivo'; input: MatchInput; eventos: MatchEvent[]; out: MatchOutput | null } | { modo: 'replay'; input: MatchInput; eventos: MatchEvent[]; notas: Record<string, number>; minutos: Record<string, number> };

export default function PartidaTela() {
  const { id } = useParams();
  const { dados, recarregar } = useView('partida', { id });
  const r = useJogo((s) => s.resumo);
  const modoJogo = useJogo((s) => s.modo);
  const nav = useNavigate();
  const [estado, setEstado] = useState<Estado>({ modo: 'pre' });
  const [ocupado, setOcupado] = useState(false);
  const [confirmarSaida, setConfirmarSaida] = useState(false);
  // popup de resultado depois do "simular rápido"
  const [resultadoRapido, setResultadoRapido] = useState(false);
  const aoVivo = estado.modo === 'aovivo';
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
      setEstado({ modo: 'aovivo', sim, input, meuTime: meuLado ?? 0 });
    } finally {
      setOcupado(false);
      useJogo.getState().setOcupado(null);
    }
  }

  async function concluirDia(cmds: TimedCommand[]) {
    const st = useJogo.getState();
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
    st.setOcupado('Fechando a rodada…');
    try {
      await motor.avancar();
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
      nav('/jogo');
      return;
    }
    const st = useJogo.getState();
    st.setOcupado('Simulando a partida…');
    try {
      await motor.avancar();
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
      if (rp) setEstado({ modo: 'replay', input: rp.input, eventos: rp.eventos, notas: rp.res.notas, minutos: rp.minutos });
    } finally {
      setOcupado(false);
    }
  }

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
          onFim={(cmds, out) => {
            setEstado({ modo: 'fimAoVivo', input: estado.input, eventos: estado.sim.eventos, out });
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
            <button className="btn btn-primario" onClick={() => nav('/jogo')}>
              Voltar ao painel
            </button>
            {modoJogo !== 'liga' && (
              <button className="btn btn-sec" onClick={() => setEstado({ modo: 'pre' })}>
                Ver relatório
              </button>
            )}
          </div>
        </Cartao>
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
        <PlayerPartida input={estado.input} modo="replay" eventos={estado.eventos} statsFinais={dados.res?.stats} />
        <PosJogo input={estado.input} eventos={estado.eventos} notas={estado.notas} minutos={estado.minutos} />
      </div>
    );
  }

  const res = dados.res;
  const alvoTatica = r?.selecao && (f.casa.id === r.selecao.id || f.fora.id === r.selecao.id) ? 'selecao' : 'clube';
  if (!res && hoje && meuLado !== null)
    return (
      <DiaDeJogo
        f={f}
        meuLado={meuLado}
        alvo={alvoTatica}
        ocupado={ocupado}
        onAoVivo={jogarAoVivo}
        onSimular={simular}
        onTatica={() => nav(alvoTatica === 'selecao' ? '/tatica-selecao' : '/tatica')}
      />
    );
  const mvp = res?.mvp;
  return (
    <div className="space-y-3">
      <Modal aberto={resultadoRapido && !!res} onFechar={() => setResultadoRapido(false)} titulo="Fim de jogo">
        {res && (
          <div className="text-center">
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-1 flex-col items-center gap-1">
                <TimeMini t={f.casa} tamanho={56} nome={false} />
                <span className="text-sm font-semibold">{f.casa.nome}</span>
              </div>
              <div className="num rounded-xl border border-canario/60 bg-black/40 px-4 py-2 text-5xl font-extrabold text-canario">
                {res.gc} × {res.gf}
              </div>
              <div className="flex flex-1 flex-col items-center gap-1">
                <TimeMini t={f.fora} tamanho={56} nome={false} />
                <span className="text-sm font-semibold">{f.fora.nome}</span>
              </div>
            </div>
            {res.pc !== undefined && <div className="mt-1 text-sm text-giz-2">pênaltis {res.pc} × {res.pf}</div>}
            <ul className="mt-3 grid grid-cols-2 gap-x-4 text-sm">
              <li className="space-y-0.5 text-right">
                {res.gols.filter((g) => g.time === 0).map((g, i) => (
                  <div key={i}>
                    {res.nomes[g.jogador]} {g.min}'
                  </div>
                ))}
              </li>
              <li className="space-y-0.5 text-left">
                {res.gols.filter((g) => g.time === 1).map((g, i) => (
                  <div key={i}>
                    {g.min}' {res.nomes[g.jogador]}
                  </div>
                ))}
              </li>
            </ul>
            {mvp && (
              <div className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-lousa-3 px-3 py-2 text-sm">
                <span className="etiqueta">Craque do jogo</span>
                <b>{res.nomes[mvp]}</b>
                {res.notas[mvp] !== undefined && <span className="num rounded bg-grama px-1.5 font-bold text-black">{res.notas[mvp].toFixed(1)}</span>}
              </div>
            )}
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button className="btn btn-sec" onClick={() => setResultadoRapido(false)}>
                Ver detalhes
              </button>
              <button className="btn btn-primario" onClick={() => nav('/jogo')}>
                Continuar
              </button>
            </div>
          </div>
        )}
      </Modal>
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
        {res && (
          <div className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
            <ul className="space-y-0.5">
              {res.gols.map((g, i) => (
                <li key={i} className={g.time === 0 ? '' : 'sm:text-right'}>
                  ⚽ {g.min}' {res.nomes[g.jogador]} {g.penalti ? '(pên.)' : ''} <span className="text-xs text-giz-3">{g.time === 0 ? f.casa.sigla : f.fora.sigla}</span>
                </li>
              ))}
            </ul>
            <ul className="space-y-0.5 text-giz-2">
              {res.cartoes.map((c, i) => (
                <li key={i}>
                  {c.vermelho ? '🟥' : '🟨'} {c.min}' {res.nomes[c.jogador]}
                </li>
              ))}
              {res.lesoes.map((l, i) => (
                <li key={'l' + i}>✚ {l.min}' {res.nomes[l.jogador]}</li>
              ))}
            </ul>
          </div>
        )}
        {res && dados.temReplay && (
          <div className="mt-3 flex justify-center">
            <button className="btn btn-primario" onClick={verReplay} disabled={ocupado}>
              ▶ Assistir replay em 2D
            </button>
          </div>
        )}
      </Cartao>
      {res && res.stats && <PainelStats stats={res.stats} input={{ casa: { nome: f.casa.nome, sigla: f.casa.sigla, cores: f.casa.cores }, fora: { nome: f.fora.nome, sigla: f.fora.sigla, cores: f.fora.cores } } as unknown as MatchInput} />}
      {res && Object.keys(res.notas).length > 0 && dados.temReplay && <Cartao titulo="Notas">{<NotasSimples notas={res.notas} nomes={res.nomes} mvp={res.mvp} />}</Cartao>}
    </div>
  );
}

function NotasSimples({ notas, nomes, mvp }: { notas: Record<string, number>; nomes: Record<string, string>; mvp?: string }) {
  const lista = Object.entries(notas).sort((a, b) => b[1] - a[1]);
  void Notas;
  return (
    <ul className="grid gap-x-4 gap-y-0.5 text-sm sm:grid-cols-2">
      {lista.map(([id, n]) => (
        <li key={id} className="flex justify-between">
          <span>
            {nomes[id]} {id === mvp ? '⭐' : ''}
          </span>
          <b className="num">{n.toFixed(1)}</b>
        </li>
      ))}
    </ul>
  );
}
