import { useCallback, useEffect, useRef, useState } from 'react';
import { LockstepX1, MatchSim, type MatchInput, type MatchOutput, type MsgTrecho, type TeamSheet } from '@prancheta/engine';
import { motor } from '../engine/client';
import { useJogo } from '../store';
import { useLiga } from '../liga/ligaStore';
import { enviarMensagem } from '../liga/sync';
import { entrarSala, type MsgX1, type Papel, type SalaX1 } from '../liga/x1';
import { PlayerPartida } from '../match/PlayerPartida';
import { PosJogo } from '../match/PosJogo';
import { Cartao } from '../ui/comp';
import type { FixtureView } from '../engine/views';
import { TimeMini } from './Painel';

interface Props {
  f: FixtureView;
  meuLado: 0 | 1;
  /** sai da partida (sem registrar nada) */
  onSair: () => void;
  /** a partida acabou nos dois aparelhos e os comandos foram enviados à liga */
  onConcluida: () => void;
}

interface Andamento {
  id: string;
  input: MatchInput;
  sim: MatchSim;
  ls: LockstepX1;
}

/**
 * Partida ao vivo entre dois técnicos da mesma liga, cada um no seu aparelho. É o mesmo lockstep do X1
 * (os dois rodam o mesmo simulador e trocam os comandos a cada trecho), mas valendo para a rodada: no fim
 * cada técnico manda à liga os comandos do seu lado e o turno repete o jogo, com o mesmo resultado.
 * O mandante é o anfitrião da sala e monta a entrada com a escalação que o visitante mandou.
 */
export function LigaAoVivo({ f, meuLado, onSair, onConcluida }: Props) {
  const liga = useLiga((s) => s.liga);
  const papel: Papel = meuLado === 0 ? 'anfitriao' : 'convidado';
  const codigo = `liga-${(liga?.id ?? 'x').slice(0, 8)}-${f.id}`;
  const [status, setStatus] = useState<'conectando' | 'esperando' | 'jogando' | 'fim'>('conectando');
  const [erro, setErro] = useState<string | null>(null);
  const [andamento, setAndamento] = useState<Andamento | null>(null);
  const [out, setOut] = useState<MatchOutput | null>(null);
  const [outroTerminou, setOutroTerminou] = useState(false);
  const [presentes, setPresentes] = useState<Papel[]>([]);
  const [caiuHa, setCaiuHa] = useState<number | null>(null);
  const [, tique] = useState(0);
  const sala = useRef<SalaX1 | null>(null);
  const meuInput = useRef<MatchInput | null>(null);
  const fichaDoVisitante = useRef<TeamSheet | null>(null);
  const trechosAntes = useRef<MsgTrecho[]>([]);
  const comecou = useRef(false);
  const enviado = useRef(false);
  const atual = useRef<Andamento | null>(null);
  atual.current = andamento;

  // jogo ao vivo: esconde a navegação (um toque errado descartaria a partida)
  useEffect(() => {
    const st = useJogo.getState();
    st.setFoco(true);
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', avisar);
    return () => {
      st.setFoco(false);
      window.removeEventListener('beforeunload', avisar);
    };
  }, []);

  const iniciar = useCallback(
    (input: MatchInput) => {
      if (comecou.current) return;
      comecou.current = true;
      const sim = new MatchSim(input);
      const ls = new LockstepX1(sim, meuLado, (m) => sala.current?.enviar({ t: 'trecho', m }));
      for (const m of trechosAntes.current) ls.receber(m);
      trechosAntes.current = [];
      setAndamento({ id: f.id, input, sim, ls });
      setStatus('jogando');
    },
    [f.id, meuLado],
  );

  /** O anfitrião monta a entrada (a sua escalação + a do visitante) assim que o visitante manda a ficha. */
  const tentarComecar = useCallback(() => {
    if (papel !== 'anfitriao' || comecou.current) return;
    const base = meuInput.current;
    const visitante = fichaDoVisitante.current;
    if (!base || !visitante) return;
    const input: MatchInput = JSON.parse(JSON.stringify({ ...base, fora: visitante }));
    input.ctx.eventos = true;
    sala.current?.enviar({ t: 'inicio', id: f.id, input });
    iniciar(input);
  }, [papel, f.id, iniciar]);

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const input = await motor.partidaInput(f.id);
        input.ctx.eventos = true;
        meuInput.current = input;
        const s = await entrarSala(
          codigo,
          papel,
          (m: MsgX1) => {
            if (m.t === 'estado' && m.e.papel === 'convidado' && m.e.ficha) {
              fichaDoVisitante.current = m.e.ficha;
              tentarComecar();
            } else if (m.t === 'inicio' && papel === 'convidado') iniciar(m.input);
            else if (m.t === 'trecho') {
              if (atual.current) atual.current.ls.receber(m.m);
              else trechosAntes.current.push(m.m);
            } else if (m.t === 'fim') setOutroTerminou(true);
          },
          setPresentes,
        );
        if (!vivo) return void s.sair();
        sala.current = s;
        setStatus('esperando');
      } catch (e) {
        if (vivo) setErro(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      vivo = false;
      void sala.current?.sair();
      sala.current = null;
    };
  }, [codigo, papel, f.id, iniciar, tentarComecar]);

  // esperando o amigo: o visitante repete a sua ficha de tempos em tempos (o anfitrião pode chegar depois)
  useEffect(() => {
    if (status !== 'esperando' || papel !== 'convidado') return;
    const mandar = () => {
      const base = meuInput.current;
      if (!base) return;
      sala.current?.enviar({ t: 'estado', e: { papel: 'convidado', nome: '', clube: null, clubeNome: null, pronto: true, ficha: base.fora } });
    };
    mandar();
    const t = setInterval(mandar, 2000);
    return () => clearInterval(t);
  }, [status, papel]);

  // durante e depois do jogo: reenvia o que o adversário pode ter perdido até ele terminar também
  useEffect(() => {
    if (!andamento) return;
    const t = setInterval(() => {
      const { sim, ls } = andamento;
      if (outroTerminou) return;
      if (ls.esperando || sim.terminado) for (const m of ls.reenvio()) sala.current?.enviar({ t: 'trecho', m });
      if (sim.terminado) sala.current?.enviar({ t: 'fim', id: andamento.id });
    }, 1500);
    return () => clearInterval(t);
  }, [andamento, outroTerminou]);

  // adversário fora da sala durante o jogo
  const outroPapel: Papel = papel === 'anfitriao' ? 'convidado' : 'anfitriao';
  const outroPresente = presentes.includes(outroPapel);
  useEffect(() => {
    if (!andamento || outroPresente || outroTerminou) return setCaiuHa(null);
    setCaiuHa(Date.now());
  }, [andamento, outroPresente, outroTerminou]);
  useEffect(() => {
    if (caiuHa === null) return;
    const t = setInterval(() => tique((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [caiuHa]);

  /** Fim do jogo: manda à liga os comandos do meu lado para o turno repetir exatamente esta partida. */
  async function registrar(a: Andamento) {
    if (enviado.current) return;
    enviado.current = true;
    const enviar = useJogo.getState().enviarServidor;
    if (enviar) {
      await enviar({ tipo: 'iniciar_partida', fixture: a.id });
      for (const c of a.ls.meusComandos()) await enviar({ tipo: 'partida', fixture: a.id, passo: c.passo, cmd: c.cmd as never });
    }
    useJogo.getState().avisar('Partida registrada. O resultado oficial sai quando a rodada avançar.', 'ok');
  }

  const cabeca = (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <p className="pilula">⚔ Ao vivo na liga</p>
      <span className="text-sm text-giz-2">
        {f.casa.nome} × {f.fora.nome}
      </span>
    </div>
  );

  if (erro)
    return (
      <div className="mx-auto max-w-xl space-y-3 py-6">
        <Cartao titulo="Não foi possível conectar">
          <p className="text-sm text-giz-2">{erro}</p>
          <button className="btn btn-sec mt-3" onClick={onSair}>
            Voltar
          </button>
        </Cartao>
      </div>
    );

  if (andamento && status === 'fim' && out)
    return (
      <div className="space-y-3">
        <Cartao titulo="Fim de jogo">
          <p className="text-sm text-giz-2">Sua partida foi registrada na liga. O resultado vale quando a rodada avançar.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn btn-primario" onClick={onConcluida}>
              Voltar ao painel
            </button>
          </div>
          {!outroTerminou && <p className="mt-3 text-xs text-giz-3">O seu amigo ainda está vendo o fim do jogo.</p>}
        </Cartao>
        <PosJogo input={andamento.input} eventos={andamento.sim.eventos} notas={out.res.notas} minutos={out.minutos} />
      </div>
    );

  if (andamento) {
    const segundos = caiuHa ? Math.round((Date.now() - caiuHa) / 1000) : 0;
    return (
      <div className="mx-auto max-w-5xl px-1 py-2 sm:px-2">
        {cabeca}
        {caiuHa !== null && !andamento.sim.terminado && (
          <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-ouro/50 bg-black/40 p-3 text-sm" role="status">
            <span className="min-w-0 flex-1">O seu amigo saiu da partida {segundos > 3 ? `há ${segundos}s` : ''}. Se ele voltar, o jogo continua de onde parou.</span>
            {segundos >= 15 && (
              <button className="btn btn-sec" onClick={onSair}>
                Sair da partida
              </button>
            )}
          </div>
        )}
        <PlayerPartida
          key={andamento.id}
          input={andamento.input}
          modo="aovivo"
          sim={andamento.sim}
          meuTime={meuLado}
          lockstep={andamento.ls}
          onFim={(_c, o) => {
            setOut(o ?? andamento.sim.output());
            setStatus('fim');
            void registrar(andamento);
          }}
        />
      </div>
    );
  }

  const outro = meuLado === 0 ? f.fora : f.casa;
  return (
    <div className="mx-auto max-w-xl space-y-3 py-6">
      {cabeca}
      <Cartao titulo="Jogar ao vivo com o amigo">
        <div className="flex items-center justify-center gap-4 py-3">
          <TimeMini t={f.casa} tamanho={56} nome={false} />
          <span className="titulo-placar text-3xl text-giz-3">×</span>
          <TimeMini t={f.fora} tamanho={56} nome={false} />
        </div>
        {status === 'conectando' ? (
          <p className="flex items-center justify-center gap-2 text-sm text-giz-2">
            <span className="h-3 w-3 animate-spin rounded-full border-2 border-canario border-t-transparent" /> Conectando…
          </p>
        ) : (
          <>
            <p className="flex items-center justify-center gap-2 text-sm text-giz-2" role="status">
              <span className="h-3 w-3 animate-spin rounded-full border-2 border-canario border-t-transparent" />
              {presentes.includes(outroPapel) ? `${outro.nome} entrou. Começando…` : `Esperando o técnico do ${outro.nome} entrar…`}
            </p>
            <p className="mt-2 text-center text-xs text-giz-3">Vocês dois precisam abrir esta partida ao mesmo tempo. Mande um aviso no chat para ele entrar.</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <button
                className="btn btn-primario"
                onClick={async () => {
                  try {
                    await enviarMensagem(`⚔ Estou esperando você na partida ${f.casa.nome} × ${f.fora.nome}. Abra o jogo e toque em "Jogar ao vivo com o amigo"!`);
                    useJogo.getState().avisar('Aviso enviado no chat da liga.', 'ok');
                  } catch (e) {
                    useJogo.getState().avisar(e instanceof Error ? e.message : String(e), 'erro');
                  }
                }}
              >
                💬 Chamar no chat
              </button>
              <button className="btn btn-sec" onClick={onSair}>
                Cancelar
              </button>
            </div>
          </>
        )}
      </Cartao>
    </div>
  );
}
