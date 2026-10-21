import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apagarSave, baixarSave, carregarSave, importarSaveArquivo, listarSaves, type SlotInfo } from '../persist';
import { motor } from '../engine/client';
import { useJogo } from '../store';
import { Confirmar } from '../ui/comp';

export function Inicio() {
  const nav = useNavigate();
  const [saves, setSaves] = useState<SlotInfo[]>([]);
  const [apagar, setApagar] = useState<string | null>(null);
  const [carregando, setCarregando] = useState<string | null>(null);
  const arquivo = useRef<HTMLInputElement>(null);
  const atualizar = () => void listarSaves().then(setSaves);
  useEffect(atualizar, []);

  async function continuar(slot: string) {
    setCarregando(slot);
    try {
      const dados = await carregarSave(slot);
      if (!dados) throw new Error('Save não encontrado.');
      await motor.carregar(dados.estado, 'solo', dados.log);
      await useJogo.getState().setCarregado('solo', slot);
      nav('/jogo');
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    } finally {
      setCarregando(null);
    }
  }

  return (
    <div className="mx-auto flex min-h-full max-w-3xl flex-col justify-center gap-6 px-4 py-10">
      <div className="text-center">
        <img src="/favicon.svg" alt="" className="mx-auto mb-3 h-20 w-20 drop-shadow-xl" />
        <h1 className="titulo-placar text-6xl text-canario sm:text-7xl">Prancheta</h1>
        <p className="mx-auto mt-2 max-w-md text-giz-2">Carreira de treinador no futebol brasileiro. Temporada 2026 completa, elencos reais, partidas em 2D e liga entre amigos.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <button className="cartao group p-5 text-left transition hover:border-canario/40" onClick={() => nav('/novo')}>
          <div className="titulo-placar text-2xl text-giz group-hover:text-canario">Novo jogo solo</div>
          <p className="mt-1 text-sm text-giz-3">Escolha um clube (e uma seleção, se quiser) e comece em janeiro de 2026.</p>
        </button>
        <button className="cartao group p-5 text-left transition hover:border-canario/40" onClick={() => nav('/ligas')}>
          <div className="titulo-placar text-2xl text-giz group-hover:text-canario">Jogar com amigos</div>
          <p className="mt-1 text-sm text-giz-3">Crie ou entre numa liga por link. Rodadas avançam pela maioria ou pelo admin.</p>
        </button>
      </div>
      {saves.length > 0 && (
        <section className="cartao p-4">
          <h2 className="titulo-placar mb-2 text-xl">Continuar</h2>
          <ul className="divide-y divide-white/5">
            {saves.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-2 py-2">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">
                    {s.nome} — {s.clube ?? s.selecao ?? 'sem time'}
                  </div>
                  <div className="text-xs text-giz-3">
                    {s.data} · salvo em {new Date(s.atualizado).toLocaleString('pt-BR')}
                  </div>
                </div>
                <button className="btn btn-primario" disabled={!!carregando} onClick={() => continuar(s.id)}>
                  {carregando === s.id ? 'Abrindo…' : 'Jogar'}
                </button>
                <button className="btn btn-sec" onClick={() => baixarSave(s.id)} title="Baixar backup">
                  ⤓
                </button>
                <button className="btn btn-fantasma" onClick={() => setApagar(s.id)} aria-label="Apagar save">
                  🗑
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="text-center">
        <button className="btn btn-fantasma text-sm" onClick={() => arquivo.current?.click()}>
          Importar save (.json.gz)
        </button>
        <input
          ref={arquivo}
          type="file"
          accept=".gz,application/gzip"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              await importarSaveArquivo(f);
              atualizar();
            } catch (err) {
              alert(err instanceof Error ? err.message : String(err));
            }
          }}
        />
      </div>
      <p className="text-center text-xs text-giz-3">Dados de elencos: Wikipedia (CC BY-SA) e Wikidata (CC0). Contratos e valores são estimados. Uso privado, sem fins comerciais.</p>
      <Confirmar
        aberto={!!apagar}
        perigo
        texto="Apagar este jogo salvo? Esta ação não pode ser desfeita."
        onNao={() => setApagar(null)}
        onSim={async () => {
          if (apagar) await apagarSave(apagar);
          setApagar(null);
          atualizar();
        }}
      />
    </div>
  );
}
