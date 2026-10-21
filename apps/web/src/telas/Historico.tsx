import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useView } from '../ui/hooks';
import { Abas, Cartao, Carregando, Vazio } from '../ui/comp';
import { dinheiro } from '../ui/format';

const NOMES: Record<string, string> = {
  BRA_A: 'Série A', BRA_B: 'Série B', BRA_C: 'Série C', BRA_D: 'Série D', CDB: 'Copa do Brasil', LIB: 'Libertadores', SUL: 'Sul-Americana', WC: 'Copa do Mundo',
  SUPER: 'Supercopa', RECOPA: 'Recopa', NE: 'Copa do Nordeste', SULSE: 'Copa Sul-Sudeste', VERDE: 'Copa Verde', NORTE: 'Copa Norte', CO: 'Copa Centro-Oeste', COPINHA: 'Copinha', SUB20: 'Brasileiro Sub-20',
  COPA_AMERICA: 'Copa América', EURO: 'Eurocopa', CAN: 'Copa Africana', COPA_ASIA: 'Copa da Ásia', GOLD_CUP: 'Copa Ouro',
};

export default function Historico() {
  const { dados } = useView('historico');
  const [aba, setAba] = useState<'campeoes' | 'artilheiros' | 'hall' | 'recordes'>('campeoes');
  if (!dados) return <Carregando />;
  return (
    <div>
      <h1 className="titulo-placar mb-2 text-2xl">História do mundo</h1>
      <Abas
        abas={[
          { id: 'campeoes', nome: 'Campeões' },
          { id: 'artilheiros', nome: 'Artilheiros de todos os tempos' },
          { id: 'hall', nome: 'Hall da fama' },
          { id: 'recordes', nome: 'Transferências recorde' },
        ]}
        atual={aba}
        onChange={setAba}
      />
      {aba === 'campeoes' && (
        <div className="grid gap-3 md:grid-cols-2">
          {!dados.temporadas.length && <Cartao><Vazio>A primeira temporada ainda está em andamento.</Vazio></Cartao>}
          {dados.temporadas.map((t) => (
            <Cartao key={t.ano} titulo={`Temporada ${t.ano}`}>
              {(t.premios ?? []).filter((p) => !p.id.startsWith('selecao_') && (p.id === 'bola_de_ouro' || p.id.endsWith('_BRA_A') || p.id.endsWith('_WC') || p.id.endsWith('_LIB'))).length > 0 ? (
                <ul className="mb-3 grid gap-1.5 text-sm sm:grid-cols-2">
                  {(t.premios ?? [])
                    .filter((p) => !p.id.startsWith('selecao_') && (p.id === 'bola_de_ouro' || p.id.endsWith('_BRA_A') || p.id.endsWith('_WC') || p.id.endsWith('_LIB')))
                    .map((p) => (
                      <li key={p.id} className={`rounded-lg px-2.5 py-1.5 ${p.id === 'bola_de_ouro' ? 'col-span-full border border-canario/40 bg-canario-suave' : 'bg-lousa-3'}`}>
                        <span className={`block text-[11px] font-semibold uppercase tracking-wide ${p.id === 'bola_de_ouro' ? 'text-canario' : 'text-giz-3'}`}>{p.nome}</span>
                        <Link to={p.jogador ? `/jogador/${p.jogador}` : '#'} className="font-semibold hover:underline">
                          {p.nomeJogador}
                        </Link>{' '}
                        <span className="text-xs text-giz-3">{p.valor}</span>
                      </li>
                    ))}
                </ul>
              ) : (
                t.bolaDeOuro && <p className="mb-2 text-sm">⭐ Craque do Brasileirão: <b>{t.bolaDeOuro.nome}</b></p>
              )}
              <ul className="space-y-0.5 text-sm">
                {t.campeoes
                  .filter((c) => !c.comp.startsWith('EST_') && c.comp !== 'AMI')
                  .map((c) => (
                    <li key={c.comp} className="flex justify-between gap-2">
                      <span className="text-giz-2">{NOMES[c.comp] ?? c.nome}</span>
                      <b>{c.campeaoNome}</b>
                    </li>
                  ))}
              </ul>
              <details className="mt-2 text-sm">
                <summary className="cursor-pointer text-giz-3">Estaduais e artilheiros</summary>
                <ul className="mt-1 space-y-0.5">
                  {t.campeoes
                    .filter((c) => c.comp.startsWith('EST_'))
                    .map((c) => (
                      <li key={c.comp} className="flex justify-between gap-2">
                        <span className="text-giz-3">{c.nome}</span>
                        <span>{c.campeaoNome}</span>
                      </li>
                    ))}
                  {t.artilheiros
                    .filter((a) => ['BRA_A', 'LIB', 'CDB', 'WC'].includes(a.comp))
                    .map((a) => (
                      <li key={a.comp} className="flex justify-between gap-2">
                        <span className="text-giz-3">Artilheiro {NOMES[a.comp]}</span>
                        <span>
                          {a.nome} ({a.gols})
                        </span>
                      </li>
                    ))}
                </ul>
              </details>
            </Cartao>
          ))}
        </div>
      )}
      {aba === 'artilheiros' && (
        <Cartao titulo="Artilheiros (desde 2026)">
          {!dados.artilheiros.length && <Vazio>Nenhum gol registrado.</Vazio>}
          <ol className="space-y-1 text-sm">
            {dados.artilheiros.map((a, i) => (
              <li key={a.id} className="flex justify-between">
                <span>
                  <span className="num mr-2 text-giz-3">{i + 1}.</span>
                  {a.nome} <span className="text-xs text-giz-3">{a.time}</span>
                </span>
                <b className="num">{a.gols}</b>
              </li>
            ))}
          </ol>
        </Cartao>
      )}
      {aba === 'hall' && (
        <Cartao titulo="Hall da fama">
          {!dados.hallDaFama.length && <Vazio>Ainda sem lendas. Ao fim de cada temporada, os craques entram aqui.</Vazio>}
          <ul className="space-y-1.5 text-sm">
            {dados.hallDaFama.map((h, i) => (
              <li key={i}>
                <b>{h.nome}</b> <span className="text-giz-3">({h.ano})</span> — {h.motivo}
              </li>
            ))}
          </ul>
        </Cartao>
      )}
      {aba === 'recordes' && (
        <Cartao titulo="Maiores transferências">
          <ol className="space-y-1 text-sm">
            {dados.recordes.map((t, i) => (
              <li key={i} className="flex justify-between gap-2">
                <span>
                  <span className="num mr-2 text-giz-3">{i + 1}.</span>
                  <b>{t.nome}</b> {t.deNome} → {t.paraNome} <span className="text-xs text-giz-3">{t.data}</span>
                </span>
                <b className="num">{dinheiro(t.valor)}</b>
              </li>
            ))}
          </ol>
        </Cartao>
      )}
    </div>
  );
}
