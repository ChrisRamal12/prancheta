import { useEffect, useState } from 'react';
import type { Pos } from '@prancheta/engine';
import { useView } from '../ui/hooks';
import { Modal, Ovr, PosBadge } from '../ui/comp';
import { Rosto } from '../ui/assets';
import { dinheiro, NOME_POS } from '../ui/format';

const POSICOES: Pos[] = ['GOL', 'ZAG', 'LD', 'LE', 'VOL', 'MC', 'MEI', 'PD', 'PE', 'ATA'];

/** Valor usado para destacar o melhor de cada linha (faixa dos olheiros = meio da faixa). */
const centro = (a: { v: number | null; faixa: [number, number] | null }) => a.v ?? (a.faixa ? (a.faixa[0] + a.faixa[1]) / 2 : 0);
const texto = (a: { v: number | null; faixa: [number, number] | null }) => (a.v !== null ? String(a.v) : a.faixa ? `${a.faixa[0]}–${a.faixa[1]}` : '?');

/**
 * Comparar jogadores lado a lado (até 4): o da ficha entra com os melhores do meu elenco na mesma posição;
 * dá para trocar a posição de referência e tirar/pôr jogadores.
 */
export function Comparar({ inicial, aberto, onFechar }: { inicial: string; aberto: boolean; onFechar: () => void }) {
  const [ids, setIds] = useState<string[]>([inicial]);
  const [pos, setPos] = useState<Pos | undefined>(undefined);
  const { dados } = useView('comparar', { ids, pos }, aberto);
  // na primeira abertura, completa com os dois melhores do meu elenco para a posição
  const [completou, setCompletou] = useState(false);
  useEffect(() => {
    if (!aberto || !dados || completou) return;
    setCompletou(true);
    const extra = dados.sugestoes.slice(0, ids.length === 1 ? 2 : 0).map((s) => s.id);
    if (extra.length) setIds((x) => [...x, ...extra].slice(0, 4));
  }, [aberto, dados, completou, ids.length]);
  const js = dados?.jogadores ?? [];
  const melhorPos = Math.max(...js.map((j) => j.naPos));
  return (
    <Modal aberto={aberto} onFechar={onFechar} titulo="Comparar jogadores" largo>
      {!dados ? (
        <p className="text-sm text-giz-3">Carregando…</p>
      ) : (
        <div className="space-y-3 text-sm">
          <label className="flex items-center gap-2">
            <span className="etiqueta">Comparar na posição</span>
            <select className="campo-input w-auto py-1" value={dados.pos} onChange={(e) => setPos(e.target.value as Pos)} aria-label="Posição de referência">
              {POSICOES.map((p) => (
                <option key={p} value={p} className="bg-lousa-2">
                  {p} · {NOME_POS[p] ?? p}
                </option>
              ))}
            </select>
          </label>
          <div className="rolagem-fina overflow-x-auto">
            <table className="w-full min-w-[420px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th className="w-28" />
                  {js.map((j) => (
                    <th key={j.linha.id} className="px-1.5 pb-2 align-top font-normal">
                      <div className="flex flex-col items-center gap-1 text-center">
                        <Rosto id={j.linha.asset ?? j.linha.id} nac={j.linha.nac} tamanho={44} />
                        <b className="max-w-[9rem] truncate">{j.linha.apelido}</b>
                        <span className="flex items-center gap-1 text-[11px] text-giz-3">
                          <PosBadge pos={j.linha.pos} /> {j.linha.idade} anos
                        </span>
                        <span className="max-w-[9rem] truncate text-[11px] text-giz-3">{j.proprio ? 'meu elenco' : j.linha.clubeNome}</span>
                        {ids.length > 1 && (
                          <button className="text-[11px] text-giz-3 underline hover:text-tijolo" onClick={() => setIds((x) => x.filter((y) => y !== j.linha.id))} aria-label={`Tirar ${j.linha.apelido} da comparação`}>
                            tirar
                          </button>
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="bg-canario-suave">
                  <td className="rounded-l-lg px-2 py-1.5 font-semibold">Na posição ({dados.pos})</td>
                  {js.map((j, i) => (
                    <td key={j.linha.id} className={`px-1.5 py-1.5 text-center ${i === js.length - 1 ? 'rounded-r-lg' : ''}`}>
                      <span className={`inline-flex items-center gap-1 ${j.naPos === melhorPos && js.length > 1 ? 'ring-2 ring-canario rounded-lg' : ''}`}>
                        <Ovr v={j.naPos} />
                      </span>
                      {j.naPosFaixa && <div className="text-[10px] text-giz-3">olheiros: {j.naPosFaixa[0]}–{j.naPosFaixa[1]}</div>}
                    </td>
                  ))}
                </tr>
                {(
                  [
                    ['Valor', (j: (typeof js)[number]) => dinheiro(j.linha.valor)],
                    ['Salário', (j: (typeof js)[number]) => (j.linha.clube ? `${dinheiro(j.linha.salario)}/mês` : '—')],
                    ['Contrato até', (j: (typeof js)[number]) => j.linha.contratoFim],
                    ['Potencial', (j: (typeof js)[number]) => (j.linha.pot ? `${j.linha.pot[0]}–${j.linha.pot[1]}` : '—')],
                    ['Temporada', (j: (typeof js)[number]) => `${j.linha.jogos} j · ${j.linha.gols} g · ${j.linha.notaMedia ? j.linha.notaMedia.toFixed(1) : '—'}`],
                  ] as const
                ).map(([rot, f]) => (
                  <tr key={rot}>
                    <td className="px-2 py-1 text-giz-3">{rot}</td>
                    {js.map((j) => (
                      <td key={j.linha.id} className="px-1.5 py-1 text-center text-xs">
                        {f(j)}
                      </td>
                    ))}
                  </tr>
                ))}
                {js[0]?.attrs.map((a, k) => {
                  const vals = js.map((j) => centro(j.attrs[k]));
                  const max = Math.max(...vals);
                  return (
                    <tr key={a.nome} className="border-t border-borda">
                      <td className="px-2 py-1 text-giz-2">{a.nome}</td>
                      {js.map((j, i) => (
                        <td key={j.linha.id} className={`num px-1.5 py-1 text-center ${vals[i] === max && js.length > 1 ? 'font-bold text-grama' : ''}`}>
                          {texto(j.attrs[k])}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {js.some((j) => !j.proprio) && <p className="text-xs text-giz-3">Jogadores de outros clubes aparecem como seus olheiros os enxergam (faixas); quanto mais você observa, mais precisa fica a faixa.</p>}
          {ids.length < 4 && dados.sugestoes.length > 0 && (
            <div>
              <h3 className="etiqueta mb-1">Adicionar do meu elenco (melhores para {dados.pos})</h3>
              <div className="flex flex-wrap gap-1.5">
                {dados.sugestoes.slice(0, 8).map((s) => (
                  <button key={s.id} className="chip gap-1.5" onClick={() => setIds((x) => [...x, s.id].slice(0, 4))}>
                    <Rosto id={s.asset ?? s.id} nac={s.nac} tamanho={20} />
                    {s.apelido} <span className="num text-giz-3">{s.ovrPos}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
