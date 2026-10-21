import { useState } from 'react';
import { ATTR_NOMES, type Pos } from '@prancheta/engine';
import { useView } from '../ui/hooks';
import { useJogo } from '../store';
import { Abas, Cartao, Carregando, Modal, PosBadge, useDebounce, Vazio } from '../ui/comp';
import { carregarOverridesLocais, salvarOverrideLocal, baixarOverrides } from '../editor/overrides';

type Jog = { id: string; nome: string; apelido: string; pos: Pos; nac: string; clube: string | null; clubeNome: string; a: number[]; pot: number; ovr: number; gerado: boolean; idade: number; salario: number };

function EditarJogador({ j, onFechar }: { j: Jog; onFechar: () => void }) {
  const comando = useJogo((s) => s.comando);
  const [nome, setNome] = useState(j.nome);
  const [apelido, setApelido] = useState(j.apelido);
  const [pos, setPos] = useState<Pos>(j.pos);
  const [nac, setNac] = useState(j.nac);
  const [a, setA] = useState<number[]>(j.a);
  const [pot, setPot] = useState(j.pot);
  const [clube, setClube] = useState(j.clube ?? '');
  const [salario, setSalario] = useState(j.salario);
  async function salvar() {
    const campos = { nome, apelido, pos, nac, a, pot, clube: clube || null, salario };
    const r = await comando({ tipo: 'admin_jogador', jogador: j.id, campos }, { admin: true });
    if (r.ok) {
      await salvarOverrideLocal('jogadores', j.id, { nome, apelido, pos, nac, a, pot, clube: clube || null });
      onFechar();
    }
  }
  return (
    <Modal aberto onFechar={onFechar} titulo={`Editar ${j.apelido}`} largo>
      <div className="grid gap-2 sm:grid-cols-3">
        <label>
          <span className="etiqueta">Nome completo</span>
          <input className="campo-input" value={nome} onChange={(e) => setNome(e.target.value)} />
        </label>
        <label>
          <span className="etiqueta">Apelido</span>
          <input className="campo-input" value={apelido} onChange={(e) => setApelido(e.target.value)} />
        </label>
        <label>
          <span className="etiqueta">Posição</span>
          <select className="campo-input" value={pos} onChange={(e) => setPos(e.target.value as Pos)}>
            {['GOL', 'ZAG', 'LD', 'LE', 'VOL', 'MC', 'MEI', 'PD', 'PE', 'ATA'].map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="etiqueta">Nacionalidade (código FIFA)</span>
          <input className="campo-input" value={nac} maxLength={3} onChange={(e) => setNac(e.target.value.toUpperCase())} />
        </label>
        <label>
          <span className="etiqueta">Clube (id)</span>
          <input className="campo-input" value={clube} onChange={(e) => setClube(e.target.value)} placeholder="vazio = livre" />
        </label>
        <label>
          <span className="etiqueta">Salário</span>
          <input type="number" className="campo-input" value={salario} onChange={(e) => setSalario(Number(e.target.value))} />
        </label>
        <label>
          <span className="etiqueta">Potencial (oculto)</span>
          <input type="number" className="campo-input" value={pot} min={1} max={99} onChange={(e) => setPot(Number(e.target.value))} />
        </label>
      </div>
      <div className="etiqueta mb-1 mt-3">Atributos</div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
        {ATTR_NOMES.map((n, i) => (
          <label key={n} className="flex items-center justify-between gap-2 text-sm">
            <span className="text-giz-2">{n}</span>
            <input
              type="number"
              className="campo-input w-16 py-1 text-center"
              min={1}
              max={99}
              value={a[i]}
              onChange={(e) => {
                const c = [...a];
                c[i] = Number(e.target.value);
                setA(c);
              }}
            />
          </label>
        ))}
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button className="btn btn-sec" onClick={onFechar}>
          Cancelar
        </button>
        <button className="btn btn-primario" onClick={salvar}>
          Salvar alterações
        </button>
      </div>
    </Modal>
  );
}

function EditarClubes() {
  const { dados } = useView('clubes', {});
  const comando = useJogo((s) => s.comando);
  const [busca, setBusca] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const [campos, setCampos] = useState<{ nome?: string; curto?: string; sigla?: string; rep?: number; caixa?: number; cor1?: string; cor2?: string; estadio?: string; capacidade?: number }>({});
  if (!dados) return <Carregando />;
  const t = busca.toLowerCase();
  const c = dados.find((x) => x.id === sel);
  return (
    <Cartao titulo="Clubes">
      <input className="campo-input mb-2" placeholder="Buscar clube…" value={busca} onChange={(e) => setBusca(e.target.value)} />
      <ul className="max-h-72 overflow-y-auto text-sm">
        {dados
          .filter((x) => !t || x.nome.toLowerCase().includes(t) || x.curto.toLowerCase().includes(t))
          .slice(0, 60)
          .map((x) => (
            <li key={x.id}>
              <button
                className={`w-full rounded px-2 py-1 text-left ${sel === x.id ? 'bg-canario/15 text-canario' : 'hover:bg-white/5'}`}
                onClick={() => {
                  setSel(x.id);
                  setCampos({ nome: x.nome, curto: x.curto, sigla: x.sigla, rep: x.rep, caixa: x.caixa, cor1: x.cores[0], cor2: x.cores[1], estadio: x.estadio });
                }}
              >
                {x.curto} <span className="text-xs text-giz-3">({x.id})</span>
              </button>
            </li>
          ))}
      </ul>
      {c && (
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {(['nome', 'curto', 'sigla', 'estadio'] as const).map((k) => (
            <label key={k}>
              <span className="etiqueta">{k}</span>
              <input className="campo-input" value={campos[k] ?? ''} onChange={(e) => setCampos({ ...campos, [k]: e.target.value })} />
            </label>
          ))}
          <label>
            <span className="etiqueta">Reputação</span>
            <input type="number" className="campo-input" value={campos.rep ?? 0} onChange={(e) => setCampos({ ...campos, rep: Number(e.target.value) })} />
          </label>
          <label>
            <span className="etiqueta">Caixa (R$)</span>
            <input type="number" className="campo-input" value={campos.caixa ?? 0} onChange={(e) => setCampos({ ...campos, caixa: Number(e.target.value) })} />
          </label>
          <label>
            <span className="etiqueta">Capacidade</span>
            <input type="number" className="campo-input" value={campos.capacidade ?? ''} onChange={(e) => setCampos({ ...campos, capacidade: Number(e.target.value) })} />
          </label>
          <label className="flex items-end gap-2">
            <input type="color" value={campos.cor1} onChange={(e) => setCampos({ ...campos, cor1: e.target.value })} />
            <input type="color" value={campos.cor2} onChange={(e) => setCampos({ ...campos, cor2: e.target.value })} />
            <span className="etiqueta">Cores</span>
          </label>
          <div className="flex items-end">
            <button
              className="btn btn-primario"
              onClick={async () => {
                const f = { nome: campos.nome, curto: campos.curto, sigla: campos.sigla, rep: campos.rep, caixa: campos.caixa, cores: [campos.cor1 ?? '#fff', campos.cor2 ?? '#000'] as [string, string], estadio: campos.estadio, capacidade: campos.capacidade };
                const r = await comando({ tipo: 'admin_clube', clube: c.id, campos: f }, { admin: true });
                if (r.ok) await salvarOverrideLocal('clubes', c.id, { nome: f.nome, curto: f.curto, sigla: f.sigla, rep: f.rep, cores: f.cores });
              }}
            >
              Salvar clube
            </button>
          </div>
        </div>
      )}
    </Cartao>
  );
}

export default function Editor() {
  const modo = useJogo((s) => s.modo);
  const [aba, setAba] = useState<'jogadores' | 'clubes' | 'exportar'>('jogadores');
  const [texto, setTexto] = useState('');
  const t = useDebounce(texto, 300);
  const { dados } = useView('editorBusca', { texto: t });
  const [edit, setEdit] = useState<Jog | null>(null);
  if (modo === 'liga')
    return (
      <Cartao titulo="Editor de elencos">
        <Vazio>🔒 O editor fica travado nas ligas entre amigos: o mundo é o mesmo para todos e ninguém pode mexer nos elencos no meio da disputa. Use o editor no modo solo — correções exportadas para o overrides.json passam a valer nas ligas novas.</Vazio>
      </Cartao>
    );
  return (
    <div>
      <h1 className="titulo-placar mb-1 text-2xl">Editor de elencos</h1>
      <p className="mb-3 text-sm text-giz-3">Corrija nomes, posições, atributos e clubes. As mudanças valem neste mundo e também ficam salvas como correções locais, que você pode exportar para o arquivo <code>packages/data/seeds/overrides.json</code>.</p>
      <Abas abas={[{ id: 'jogadores', nome: 'Jogadores' }, { id: 'clubes', nome: 'Clubes' }, { id: 'exportar', nome: 'Exportar correções' }]} atual={aba} onChange={setAba} />
      {aba === 'jogadores' && (
        <Cartao>
          <input className="campo-input mb-2" placeholder="Buscar jogador…" value={texto} onChange={(e) => setTexto(e.target.value)} />
          {!dados ? (
            <Carregando />
          ) : (
            <ul className="divide-y divide-white/5 text-sm">
              {dados.map((j) => (
                <li key={j.id} className="flex items-center gap-2 py-1.5">
                  <PosBadge pos={j.pos} />
                  <span className="min-w-0 flex-1 truncate">
                    <b>{j.apelido}</b> <span className="text-xs text-giz-3">{j.clubeNome} · {j.nac} · {j.idade}a · ovr {j.ovr}{j.gerado ? ' · gerado' : ''}</span>
                  </span>
                  <button className="btn btn-sec px-2 py-1 text-xs" onClick={() => setEdit(j as Jog)}>
                    Editar
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Cartao>
      )}
      {aba === 'clubes' && <EditarClubes />}
      {aba === 'exportar' && (
        <Cartao titulo="Correções salvas">
          <p className="mb-3 text-sm text-giz-2">Baixe o arquivo e coloque em <code>packages/data/seeds/overrides.json</code>. Novos mundos já nascem com as correções.</p>
          <button className="btn btn-primario" onClick={async () => baixarOverrides(await carregarOverridesLocais())}>
            Baixar overrides.json
          </button>
        </Cartao>
      )}
      {edit && <EditarJogador j={edit} onFechar={() => setEdit(null)} />}
    </div>
  );
}
