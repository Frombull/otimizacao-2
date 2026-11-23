import { Fragment, useState } from 'react'
import logo from './assets/logo-inatel.png'
import {
  calcModel,
  calcTool,
  clsCount,
  clsValue,
  fmt,
  safely,
} from './queueMath.js'

/* campos visíveis por modelo */
const NEED = {
  mms: ['lam', 'mu', 's', 'q', 'c'],
  mmsk: ['lam', 'mu', 's', 'K', 'q', 'c'],
  mmsn: ['lam', 'mu', 's', 'N', 'q', 'c'],
  mg1: ['lam', 'mu', 'G'],
  prio: ['P'],
}

const INITIAL = {
  model: 'mms',
  lam: '4',
  lamMode: 'r',
  mu: '6',
  muMode: 'r',
  s: '1',
  K: '10',
  N: '10',
  dist: 'e',
  ek: '2',
  sg: '0.05',
  pk: 'pre',
  nc: '3',
  cls: {},
  nn: '3',
  tt: '0.2',
  cw: '',
  cs: '',
  ch: '',
  /* ferramentas */
  tool: 'inv',
  iM: 'mms',
  iS: '1',
  iR: '3',
  iK: '2',
  iD: 'none',
  iDv: '0.8',
  iT: 'lam',
  iTv: '0.25',
  iT2: 'none',
  iTv2: '1',
  lLam: '0.6667',
  lMu: '0.5',
  lK: 'Wq',
  lV: '1',
  mLam: '5',
  mMu: '7',
  gLq: '',
  gL: '',
  gWq: '0.0333',
  gW: '',
  mT: '0.0833',
  gPt: '',
  mM: '5',
  gPf: '',
  fTxt: '9 0,067\n10 0,100\n11 0,200\n12 0,267\n13 0,200\n14 0,100\n15 0,067',
  fRho: '',
  fS: '1',
  pM: '12.8',
  pX: '10',
}

/* renderiza a lista de blocos produzida por queueMath.js */
function Blocks({ blocks }) {
  return blocks.map((b, i) => {
    switch (b.t) {
      case 'h2':
        return <h2 key={i}>{b.text}</h2>
      case 'dl':
        return (
          <dl key={i}>
            {b.rows.map((r, j) => (
              <Fragment key={j}>
                <dt>{r[0]}</dt>
                <dd>{r[1]}</dd>
                <dd className="v">{r[2]}</dd>
              </Fragment>
            ))}
          </dl>
        )
      case 'table':
        return (
          <div className="sc" key={i}>
            <table>
              <tbody>
                <tr>
                  {b.head.map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
                {b.rows.map((r, j) => (
                  <tr key={j}>
                    {r.map((c, k) => (
                      <td key={k}>{typeof c === 'number' ? fmt(c) : c}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      case 'badge':
        return (
          <p key={i}>
            <span className="badge">{b.text}</span>
          </p>
        )
      case 'err':
        return (
          <p key={i} className="err">
            {b.text}
          </p>
        )
      case 'hint':
        return (
          <div key={i} className="hint">
            {b.text}
          </div>
        )
      default:
        return null
    }
  })
}

export default function App() {
  const [f, setF] = useState(INITIAL)
  const [out, setOut] = useState(() => safely(() => calcModel(INITIAL)))
  const [toolOut, setToolOut] = useState([])

  const bind = (k) => ({
    id: k,
    value: f[k],
    onChange: (e) => {
      const value = e.target.value
      setF((p) => ({ ...p, [k]: value }))
    },
  })
  const setCls = (key, value) => setF((p) => ({ ...p, cls: { ...p.cls, [key]: value } }))

  const has = (k) =>
    NEED[f.model].includes(k) ||
    (f.model === 'prio' && f.pk !== 'spt' && (k === 'mu' || k === 's'))

  const spt = f.pk === 'spt'
  const nCls = clsCount(f)

  return (
    <>
      <div className="top">
        <div>
          <img src={logo} alt="Inatel" />
          <span>P108 – Otimização II</span>
        </div>
      </div>
      <header>
        <h1>Calculadora de Teoria das Filas</h1>
        <p>
          Escolha o modelo, informe os dados e veja L, Lq, W, Wq, probabilidades e a tabela de
          estados. Use a mesma unidade de tempo em todos os campos.
        </p>
      </header>
      <main>
        <section aria-label="Entrada de dados">
          <label htmlFor="model">Modelo</label>
          <select {...bind('model')}>
            <option value="mms">M/M/s (s = 1 é o M/M/1)</option>
            <option value="mmsk">M/M/s/K (capacidade finita)</option>
            <option value="mmsn">M/M/s/N (população finita)</option>
            <option value="mg1">M/G/1 (Pollaczek-Khintchine)</option>
            <option value="prio">Filas com prioridades</option>
          </select>

          {has('lam') && (
            <div>
              <label htmlFor="lam">Chegadas</label>
              <div className="row">
                <input {...bind('lam')} inputMode="decimal" />
                <select {...bind('lamMode')}>
                  <option value="r">taxa λ (por tempo)</option>
                  <option value="t">tempo médio entre chegadas</option>
                </select>
              </div>
            </div>
          )}
          {has('mu') && (
            <div>
              <label htmlFor="mu">Atendimento</label>
              <div className="row">
                <input {...bind('mu')} inputMode="decimal" />
                <select {...bind('muMode')}>
                  <option value="r">taxa μ (por servidor)</option>
                  <option value="t">tempo médio de atendimento</option>
                </select>
              </div>
            </div>
          )}
          {has('s') && (
            <div>
              <label htmlFor="s">Número de servidores (s)</label>
              <input {...bind('s')} inputMode="numeric" />
            </div>
          )}
          {has('K') && (
            <div>
              <label htmlFor="K">Capacidade máxima do sistema (K)</label>
              <input {...bind('K')} inputMode="numeric" />
            </div>
          )}
          {has('N') && (
            <div>
              <label htmlFor="N">Tamanho da população (N)</label>
              <input {...bind('N')} inputMode="numeric" />
              <div className="hint">Em M/M/s/N, λ é a taxa de cada cliente fora do sistema.</div>
            </div>
          )}
          {has('G') && (
            <div>
              <label htmlFor="dist">Distribuição do tempo de atendimento</label>
              <select {...bind('dist')}>
                <option value="e">Exponencial (σ² = 1/μ²)</option>
                <option value="d">Constante (σ² = 0)</option>
                <option value="k">Erlang-k (σ² = 1/(kμ²))</option>
                <option value="g">Geral (informar σ)</option>
              </select>
              {f.dist === 'k' && (
                <div>
                  <label htmlFor="ek">k (forma de Erlang)</label>
                  <input {...bind('ek')} />
                </div>
              )}
              {f.dist === 'g' && (
                <div>
                  <label htmlFor="sg">Desvio padrão σ do atendimento</label>
                  <input {...bind('sg')} />
                </div>
              )}
            </div>
          )}
          {has('P') && (
            <div>
              <label htmlFor="pk">Disciplina</label>
              <select {...bind('pk')}>
                <option value="pre">Com interrupção (preemptiva), μ igual</option>
                <option value="non">Sem interrupção, μ igual</option>
                <option value="spt">Sem interrupção, serviço geral por classe (1 servidor)</option>
              </select>
              <label htmlFor="nc">Número de classes (1 = maior prioridade)</label>
              <input {...bind('nc')} inputMode="numeric" />
              <div id="cls">
                <div className="hint">
                  {spt
                    ? 'Por classe: λ, tempo médio E[S] e variância Var[S].'
                    : 'Informe o λ de cada classe.'}
                </div>
                {Array.from({ length: nCls }, (_, i) => (
                  <div
                    className="cl"
                    key={i}
                    style={{ gridTemplateColumns: spt ? 'auto 1fr 1fr 1fr' : 'auto 1fr' }}
                  >
                    <span>{i + 1}</span>
                    <input
                      aria-label={`λ da classe ${i + 1}`}
                      placeholder="λ"
                      value={clsValue(f, 'l', i)}
                      onChange={(e) => setCls('l' + i, e.target.value)}
                      inputMode="decimal"
                    />
                    {spt && (
                      <>
                        <input
                          aria-label={`Média do serviço da classe ${i + 1}`}
                          placeholder="E[S]"
                          value={clsValue(f, 'e', i)}
                          onChange={(e) => setCls('e' + i, e.target.value)}
                          inputMode="decimal"
                        />
                        <input
                          aria-label={`Variância da classe ${i + 1}`}
                          placeholder="Var[S]"
                          value={clsValue(f, 'v', i)}
                          onChange={(e) => setCls('v' + i, e.target.value)}
                          inputMode="decimal"
                        />
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
          {has('q') && (
            <div>
              <div className="row">
                <div>
                  <label htmlFor="nn">Valor de n</label>
                  <input {...bind('nn')} />
                </div>
                <div>
                  <label htmlFor="tt">Valor de t</label>
                  <input {...bind('tt')} />
                </div>
              </div>
              <div className="hint">
                Calcula P(n clientes), P(mais de n) e, quando existir fórmula, P(W &gt; t) e P(Wq
                &gt; t).
              </div>
            </div>
          )}
          {has('c') && (
            <div>
              <label>Custos (opcional)</label>
              <div className="row">
                <input
                  {...bind('cw')}
                  placeholder="custo/tempo por cliente no sistema"
                  inputMode="decimal"
                />
                <input
                  {...bind('cs')}
                  placeholder="custo/tempo por servidor ocupado"
                  inputMode="decimal"
                />
              </div>
              <input
                {...bind('ch')}
                placeholder="duração do período (ex.: 8 h por dia)"
                style={{ marginTop: 8 }}
                inputMode="decimal"
              />
              <div className="hint">
                Custo do período = (custo·L + custo do servidor·servidores ocupados) × duração.
              </div>
            </div>
          )}
          <button id="go" onClick={() => setOut(safely(() => calcModel(f)))}>
            Calcular
          </button>
        </section>

        <section id="out" aria-live="polite">
          {out.length ? <Blocks blocks={out} /> : <p className="hint">Os resultados aparecem aqui.</p>}
        </section>

        <section id="tools" style={{ gridColumn: '1/-1' }}>
          <h2>Ferramentas extras</h2>
          <label htmlFor="tool">Ferramenta</label>
          <select {...bind('tool')}>
            <option value="inv">Achar λ e μ a partir de medidas (problema inverso)</option>
            <option value="lit">Lei de Little (converter L, Lq, W, Wq)</option>
            <option value="smin">Quantos servidores são necessários (M/M/s)</option>
            <option value="freq">λ a partir de tabela de frequências</option>
            <option value="poi">Probabilidade de Poisson (chegadas ou atendimentos)</option>
          </select>

          {f.tool === 'inv' && (
            <div>
              <div className="hint">
                Informe uma grandeza adimensional (ρ, Lq, L, P₀ ou P(n&gt;r)) e uma de tempo (λ, μ,
                Wq ou W), ou duas de tempo. Todas na mesma unidade de tempo.
              </div>
              <label htmlFor="iM">Modelo</label>
              <select {...bind('iM')}>
                <option value="mms">M/M/s</option>
                <option value="md1">M/D/1 (atendimento constante)</option>
                <option value="mek">M/Ek/1 (Erlang-k)</option>
              </select>
              <div className="hint">
                Em M/D/1 e M/E<sub>k</sub>/1, s = 1. Para k de Erlang use o campo abaixo.
              </div>
              <div className="row">
                <div>
                  <label htmlFor="iS">Servidores (s)</label>
                  <input {...bind('iS')} />
                </div>
                <div>
                  <label htmlFor="iR">r (só para P(n&gt;r))</label>
                  <input {...bind('iR')} />
                </div>
              </div>
              <label htmlFor="iK">
                k de Erlang (só para M/E<sub>k</sub>/1)
              </label>
              <input {...bind('iK')} />
              <div className="row">
                <div>
                  <label htmlFor="iD">Grandeza adimensional</label>
                  <select {...bind('iD')}>
                    <option value="none">nenhuma</option>
                    <option value="rho">ρ</option>
                    <option value="Lq">Lq</option>
                    <option value="L">L</option>
                    <option value="P0">P₀</option>
                    <option value="Pgt">P(n&gt;r)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="iDv">Valor</label>
                  <input {...bind('iDv')} />
                </div>
              </div>
              <div className="row">
                <div>
                  <label htmlFor="iT">Grandeza de tempo 1</label>
                  <select {...bind('iT')}>
                    <option value="lam">λ</option>
                    <option value="mu">μ</option>
                    <option value="Wq">Wq</option>
                    <option value="W">W</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="iTv">Valor</label>
                  <input {...bind('iTv')} />
                </div>
              </div>
              <div className="row">
                <div>
                  <label htmlFor="iT2">Grandeza de tempo 2</label>
                  <select {...bind('iT2')}>
                    <option value="none">nenhuma</option>
                    <option value="lam">λ</option>
                    <option value="mu">μ</option>
                    <option value="Wq">Wq</option>
                    <option value="W">W</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="iTv2">Valor</label>
                  <input {...bind('iTv2')} />
                </div>
              </div>
            </div>
          )}

          {f.tool === 'lit' && (
            <div>
              <div className="hint">
                Vale para qualquer modelo: L = λW, Lq = λWq, W = Wq + 1/μ, L = Lq + λ/μ.
              </div>
              <div className="row">
                <div>
                  <label htmlFor="lLam">λ</label>
                  <input {...bind('lLam')} />
                </div>
                <div>
                  <label htmlFor="lMu">μ (por servidor)</label>
                  <input {...bind('lMu')} />
                </div>
              </div>
              <div className="row">
                <div>
                  <label htmlFor="lK">Medida conhecida</label>
                  <select {...bind('lK')}>
                    <option value="Wq">Wq</option>
                    <option value="W">W</option>
                    <option value="Lq">Lq</option>
                    <option value="L">L</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="lV">Valor</label>
                  <input {...bind('lV')} />
                </div>
              </div>
            </div>
          )}

          {f.tool === 'smin' && (
            <div>
              <div className="row">
                <div>
                  <label htmlFor="mLam">λ</label>
                  <input {...bind('mLam')} />
                </div>
                <div>
                  <label htmlFor="mMu">μ (por servidor)</label>
                  <input {...bind('mMu')} />
                </div>
              </div>
              <div className="hint">Metas opcionais: deixe em branco o que não quiser exigir.</div>
              <div className="row">
                <div>
                  <label htmlFor="gLq">Lq ≤</label>
                  <input {...bind('gLq')} />
                </div>
                <div>
                  <label htmlFor="gL">L ≤</label>
                  <input {...bind('gL')} />
                </div>
              </div>
              <div className="row">
                <div>
                  <label htmlFor="gWq">Wq ≤</label>
                  <input {...bind('gWq')} />
                </div>
                <div>
                  <label htmlFor="gW">W ≤</label>
                  <input {...bind('gW')} />
                </div>
              </div>
              <div className="row">
                <div>
                  <label htmlFor="mT">t para P(Wq&gt;t)</label>
                  <input {...bind('mT')} />
                </div>
                <div>
                  <label htmlFor="gPt">P(Wq&gt;t) ≤</label>
                  <input {...bind('gPt')} />
                </div>
              </div>
              <div className="row">
                <div>
                  <label htmlFor="mM">m para P(fila ≤ m)</label>
                  <input {...bind('mM')} />
                </div>
                <div>
                  <label htmlFor="gPf">P(fila ≤ m) ≥</label>
                  <input {...bind('gPf')} />
                </div>
              </div>
            </div>
          )}

          {f.tool === 'freq' && (
            <div>
              <label htmlFor="fTxt">
                Dados: uma linha por mês/período. "valor" ou "valor frequência" (a frequência pode
                ser relativa ou contagem)
              </label>
              <textarea
                {...bind('fTxt')}
                rows={8}
                style={{
                  width: '100%',
                  padding: 9,
                  border: '1px solid var(--line)',
                  borderRadius: 6,
                  background: 'var(--bg)',
                  color: 'var(--ink)',
                  font: 'inherit',
                }}
              />
              <div className="row">
                <div>
                  <label htmlFor="fRho">Taxa de ocupação ρ (opcional)</label>
                  <input {...bind('fRho')} placeholder="ex.: 0,88" />
                </div>
                <div>
                  <label htmlFor="fS">Servidores (s)</label>
                  <input {...bind('fS')} />
                </div>
              </div>
            </div>
          )}

          {f.tool === 'poi' && (
            <div>
              <div className="row">
                <div>
                  <label htmlFor="pM">Média no intervalo (λ·t ou μ·t)</label>
                  <input {...bind('pM')} />
                </div>
                <div>
                  <label htmlFor="pX">x</label>
                  <input {...bind('pX')} />
                </div>
              </div>
            </div>
          )}

          <button id="tgo" onClick={() => setToolOut(safely(() => calcTool(f)))}>
            Calcular ferramenta
          </button>
          <div id="tout" style={{ marginTop: 14 }}>
            <Blocks blocks={toolOut} />
          </div>
        </section>
      </main>
      <footer>Modelos: M/M/s, M/M/s/K, M/M/s/N, M/G/1 e filas com prioridades.</footer>
    </>
  )
}
