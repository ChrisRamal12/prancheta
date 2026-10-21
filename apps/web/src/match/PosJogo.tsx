import { useMemo, useState } from 'react';
import type { MatchEvent, MatchInput } from '@prancheta/engine';
import { Abas } from '../ui/comp';
import { corOvr } from '../ui/format';

const W = 105;
const H = 68;

function Gramado({ children }: { children: React.ReactNode }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-xl" style={{ background: '#1d6a3d' }}>
      <g fill="none" stroke="rgba(255,255,255,.5)" strokeWidth=".35">
        <rect x=".5" y=".5" width={W - 1} height={H - 1} />
        <line x1={W / 2} y1=".5" x2={W / 2} y2={H - 0.5} />
        <circle cx={W / 2} cy={H / 2} r="9.15" />
        <rect x=".5" y={34 - 20.15} width="16.5" height="40.3" />
        <rect x={W - 17} y={34 - 20.15} width="16.5" height="40.3" />
      </g>
      {children}
    </svg>
  );
}

export function MapaCalor({ eventos, tm, jogador }: { eventos: MatchEvent[]; tm: 0 | 1; jogador?: string }) {
  const grade = useMemo(() => {
    const cols = 21;
    const rows = 14;
    const g = new Array(cols * rows).fill(0);
    for (const e of eventos) {
      if (e.tm !== tm) continue;
      if (jogador && e.p !== jogador && e.r !== jogador) continue;
      const pts: [number, number][] = [];
      if (!jogador || e.p === jogador) pts.push([e.x, e.y]);
      if (e.x2 !== undefined && e.y2 !== undefined && (!jogador || e.r === jogador)) pts.push([e.x2, e.y2]);
      for (const [x, y] of pts) {
        const c = Math.min(cols - 1, Math.max(0, Math.floor((x / W) * cols)));
        const r = Math.min(rows - 1, Math.max(0, Math.floor((y / H) * rows)));
        g[r * cols + c]++;
      }
    }
    const max = Math.max(1, ...g);
    return { g, cols, rows, max };
  }, [eventos, tm, jogador]);
  return (
    <Gramado>
      {grade.g.map((v, i) => {
        if (!v) return null;
        const c = i % grade.cols;
        const r = Math.floor(i / grade.cols);
        const a = v / grade.max;
        return <rect key={i} x={(c * W) / grade.cols} y={(r * H) / grade.rows} width={W / grade.cols} height={H / grade.rows} fill={a > 0.66 ? '#ff4d2e' : a > 0.33 ? '#ffb000' : '#ffe96b'} opacity={0.18 + a * 0.62} />;
      })}
    </Gramado>
  );
}

export function MapaPasses({ eventos, input, tm }: { eventos: MatchEvent[]; input: MatchInput; tm: 0 | 1 }) {
  const { nos, arestas } = useMemo(() => {
    const pos: Record<string, { x: number; y: number; n: number }> = {};
    const ar: Record<string, number> = {};
    for (const e of eventos) {
      if (e.tm !== tm || !e.p) continue;
      const p = (pos[e.p] ??= { x: 0, y: 0, n: 0 });
      p.x += e.x;
      p.y += e.y;
      p.n++;
      if ((e.k === 'passe' || e.k === 'passe_longo') && e.r) {
        const k = e.p < e.r ? `${e.p}|${e.r}` : `${e.r}|${e.p}`;
        ar[k] = (ar[k] ?? 0) + 1;
      }
    }
    const nos = Object.entries(pos)
      .filter(([, v]) => v.n >= 4)
      .map(([id, v]) => ({ id, x: v.x / v.n, y: v.y / v.n, n: v.n }));
    const arestas = Object.entries(ar)
      .filter(([, n]) => n >= 2)
      .map(([k, n]) => ({ a: k.split('|')[0], b: k.split('|')[1], n }));
    return { nos, arestas };
  }, [eventos, tm]);
  const sheet = tm === 0 ? input.casa : input.fora;
  const porId = Object.fromEntries(nos.map((n) => [n.id, n]));
  const maxA = Math.max(1, ...arestas.map((a) => a.n));
  return (
    <Gramado>
      {arestas.map((a, i) => {
        const p = porId[a.a];
        const q = porId[a.b];
        if (!p || !q) return null;
        return <line key={i} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="#ffd400" strokeOpacity={0.25 + (a.n / maxA) * 0.6} strokeWidth={0.3 + (a.n / maxA) * 1.6} />;
      })}
      {nos.map((n) => (
        <g key={n.id}>
          <circle cx={n.x} cy={n.y} r={1.4 + Math.min(2.2, n.n / 25)} fill={sheet.cores[0]} stroke={sheet.cores[1]} strokeWidth=".4" />
          <text x={n.x} y={n.y - 3} fontSize="2.6" textAnchor="middle" fill="#fff" fontFamily="Inter, sans-serif" fontWeight={600}>
            {sheet.jogadores[n.id]?.nome?.split(' ').slice(-1)[0] ?? ''}
          </text>
        </g>
      ))}
    </Gramado>
  );
}

export function Notas({ input, notas, minutos }: { input: MatchInput; notas: Record<string, number>; minutos?: Record<string, number> }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {[input.casa, input.fora].map((s) => (
        <div key={s.id}>
          <div className="etiqueta mb-1">{s.nome}</div>
          <ul className="space-y-0.5 text-sm">
            {Object.values(s.jogadores)
              .filter((j) => notas[j.id] !== undefined)
              .sort((a, b) => (notas[b.id] ?? 0) - (notas[a.id] ?? 0))
              .map((j) => (
                <li key={j.id} className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    <span className="mr-1 text-xs text-giz-3">{j.pos}</span>
                    {j.nome}
                    {minutos?.[j.id] !== undefined && <span className="ml-1 text-[10px] text-giz-3">{minutos[j.id]}'</span>}
                  </span>
                  <span className="num font-bold" style={{ color: corOvr((notas[j.id] ?? 6) * 10) }}>
                    {(notas[j.id] ?? 0).toFixed(1)}
                  </span>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function PosJogo({ input, eventos, notas, minutos }: { input: MatchInput; eventos: MatchEvent[]; notas: Record<string, number>; minutos?: Record<string, number> }) {
  const [aba, setAba] = useState<'notas' | 'calor' | 'passes'>('notas');
  const [tm, setTm] = useState<0 | 1>(0);
  const [jog, setJog] = useState<string>('');
  const sheet = tm === 0 ? input.casa : input.fora;
  return (
    <div className="cartao p-3">
      <h3 className="titulo-placar mb-2 text-lg">Pós-jogo</h3>
      <Abas abas={[{ id: 'notas', nome: 'Notas' }, { id: 'calor', nome: 'Mapa de calor' }, { id: 'passes', nome: 'Mapa de passes' }]} atual={aba} onChange={setAba} />
      {aba !== 'notas' && (
        <div className="mb-2 flex flex-wrap gap-2">
          {[input.casa, input.fora].map((s, i) => (
            <button key={s.id} className={`btn px-3 py-1 ${tm === i ? 'btn-primario' : 'btn-sec'}`} onClick={() => { setTm(i as 0 | 1); setJog(''); }}>
              {s.nome}
            </button>
          ))}
          {aba === 'calor' && (
            <select className="campo-input max-w-48 py-1" value={jog} onChange={(e) => setJog(e.target.value)}>
              <option value="">Time inteiro</option>
              {Object.values(sheet.jogadores).map((j) => (
                <option key={j.id} value={j.id}>
                  {j.nome}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
      {aba === 'notas' && <Notas input={input} notas={notas} minutos={minutos} />}
      {aba === 'calor' && <MapaCalor eventos={eventos} tm={tm} jogador={jog || undefined} />}
      {aba === 'passes' && <MapaPasses eventos={eventos} input={input} tm={tm} />}
      {aba !== 'notas' && <p className="mt-1 text-xs text-giz-3">{input.casa.nome} ataca da esquerda para a direita.</p>}
    </div>
  );
}
