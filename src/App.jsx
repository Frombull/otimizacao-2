import { Fragment, useEffect, useState } from 'react'
import AiPromptDialog from './AiPromptDialog.jsx'
import {
  calcModel,
  calcTool,
  clsCount,
  clsValue,
  fmt,
  safely,
} from './queueMath.js'

const MODELS = [
  { id: 'mms', code: 'M/M/s', desc: 'Capacidade infinita (s ≥ 1)' },
  { id: 'mmsk', code: 'M/M/s/K', desc: 'Capacidade finita K' },
  { id: 'mmsn', code: 'M/M/s/N', desc: 'População finita N' },
  { id: 'mg1', code: 'M/G/1', desc: 'Pollaczek-Khintchine' },
  { id: 'prio', code: 'Prioridades', desc: 'Com e sem interrupção' },
]

const TOOLS = [
  { id: 'inv', label: 'Problema inverso' },
  { id: 'lit', label: 'Lei de Little' },
  { id: 'smin', label: 'Servidores mínimos (s)' },
  { id: 'freq', label: 'Tabela de frequências' },
  { id: 'poi', label: 'Poisson' },
]

/* campos visíveis por modelo */
const NEED = {
  mms: ['lam', 'mu', 's', 'q', 't', 'c'],
  mmsk: ['lam', 'mu', 's', 'K', 'q', 'c'],
  mmsn: ['lam', 'mu', 's', 'N', 'q', 'c'],
  mg1: ['lam', 'mu', 'G'],
  prio: ['P'],
}

/* símbolos promovidos a cards KPI no topo do resultado */
const KPI_KEYS = new Set(['ρ', 'ρef', 'P₀', 'P(K)', 'Lq', 'L', 'Wq', 'W', 'λ', 'μ', 'λef'])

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
  tq: '0.2',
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

function applySchemeMeta(value) {
  const meta = document.querySelector('meta[name="color-scheme"]')
  if (meta) meta.content = value ?? 'light dark'
}

/* alterna entre claro e escuro sincronizando com <meta name="color-scheme"> */
function toggleColorScheme() {
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches
  const systemScheme = systemDark ? 'dark' : 'light'
  let stored = null
  try {
    stored = localStorage.getItem('color-scheme')
  } catch {}

  const current = stored === 'light' || stored === 'dark' ? stored : systemScheme
  const target = current === 'dark' ? 'light' : 'dark'

  if (target === systemScheme) {
    try {
      localStorage.removeItem('color-scheme')
    } catch {}
    applySchemeMeta('light dark')
  } else {
    try {
      localStorage.setItem('color-scheme', target)
    } catch {}
    applySchemeMeta(target)
  }
}

/* converte número formatado em pt-BR (ex.: "0,66667") para float */
function parsePtNumber(raw) {
  const cleaned = String(raw ?? '').trim().replace(/\./g, '').replace(',', '.')
  const num = parseFloat(cleaned)
  return Number.isFinite(num) ? num : null
}

function ModelIcon({ id }) {
  switch (id) {
    case 'mms':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18.178 8c5.096 0 5.096 8 0 8-5.095 0-7.133-8-12.739-8-4.585 0-4.585 8 0 8 5.606 0 7.644-8 12.74-8z" />
        </svg>
      )
    case 'mmsk':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="3" />
          <path d="M9 5v14M15 5v14" />
        </svg>
      )
    case 'mmsn':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="9" cy="8" r="3" />
          <path d="M3 19a6 6 0 0 1 12 0" />
          <circle cx="17" cy="9" r="2.5" />
          <path d="M16.5 14.5A4.5 4.5 0 0 1 21 19" />
        </svg>
      )
    case 'mg1':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 18c3 0 4.5-12 9-12s6 12 9 12" />
          <path d="M3 18h18" />
        </svg>
      )
    case 'prio':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m12 3 9 4.5-9 4.5L3 7.5 12 3z" />
          <path d="m3 12 9 4.5 9-4.5" />
          <path d="m3 16.5 9 4.5 9-4.5" />
        </svg>
      )
    default:
      return null
  }
}

/* barra visual de ocupação do sistema quando ρ ou ρef está entre 0 e 1 */
function UtilizationMeter({ row }) {
  const ratio = parsePtNumber(row[2])
  if (ratio === null || ratio < 0 || ratio > 1.0001) return null

  const pct = Math.max(0, Math.min(100, ratio * 100))
  const level =
    pct >= 90 ? 'crit' : pct >= 75 ? 'warn' : pct >= 45 ? 'mid' : 'low'
  const levelLabel =
    pct >= 90
      ? 'Carga crítica'
      : pct >= 75
        ? 'Carga alta'
        : pct >= 45
          ? 'Carga moderada'
          : 'Carga leve'

  return (
    <div className={`rho-meter rho-${level}`}>
      <div className="rho-head">
        <div className="rho-title">
          <span className="rho-sym">{row[0]}</span>
          <span>Ocupação do sistema</span>
        </div>
        <div className="rho-meta">
          <span className="rho-tag">{levelLabel}</span>
          <span className="rho-pct">{pct.toFixed(1).replace('.', ',')}%</span>
        </div>
      </div>
      <div className="rho-track" aria-hidden="true">
        <div className="rho-fill" style={{ '--rho-scale': (pct / 100).toFixed(4) }} />
      </div>
    </div>
  )
}

/* renderiza a lista de blocos produzida por queueMath.js */
function Blocks({ blocks, promoteKpis = false }) {
  let kpisDone = false
  let lastHeading = 'Tabela de resultados'

  return blocks.map((b, i) => {
    switch (b.t) {
      case 'h2':
        lastHeading = b.text
        return (
          <h2 className="res-h2" key={i}>
            {b.text}
          </h2>
        )

      case 'dl': {
        if (promoteKpis && !kpisDone && b.rows.length >= 4) {
          kpisDone = true
          const rhoRow = b.rows.find((r) => r[0] === 'ρ' || r[0] === 'ρef')
          const kpis = b.rows.filter((r) => KPI_KEYS.has(r[0]))
          const rest = b.rows.filter((r) => !KPI_KEYS.has(r[0]))
          return (
            <Fragment key={i}>
              {rhoRow && <UtilizationMeter row={rhoRow} />}
              {kpis.length > 0 && (
                <div className="kpi-grid">
                  {kpis.map((r, j) => (
                    <div className="kpi-card" key={j} style={{ '--i': j }}>
                      <span className="kpi-sym">{r[0]}</span>
                      <span className="kpi-val">{r[2]}</span>
                      <span className="kpi-lbl">{r[1]}</span>
                    </div>
                  ))}
                </div>
              )}
              {rest.length > 0 && (
                <dl className="metric-dl">
                  {rest.map((r, j) => (
                    <Fragment key={j}>
                      <dt>{r[0]}</dt>
                      <dd>{r[1]}</dd>
                      <dd className="v">{r[2]}</dd>
                    </Fragment>
                  ))}
                </dl>
              )}
            </Fragment>
          )
        }
        return (
          <dl className="metric-dl" key={i}>
            {b.rows.map((r, j) => (
              <Fragment key={j}>
                <dt>{r[0]}</dt>
                <dd>{r[1]}</dd>
                <dd className="v">{r[2]}</dd>
              </Fragment>
            ))}
          </dl>
        )
      }

      case 'table': {
        const isStateTable = b.head[0] === 'n' && b.head[1] === 'P(n)'
        return (
          <div
            className="table-wrapper"
            tabIndex={0}
            role="region"
            aria-label={lastHeading}
            key={i}
          >
            <table>
              <thead>
                <tr>
                  {b.head.map((h) => (
                    <th scope="col" key={h}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b.rows.map((r, j) => (
                  <tr key={j}>
                    {r.map((c, k) => {
                      if (k === 0) {
                        return (
                          <th scope="row" key={k}>
                            {typeof c === 'number' ? fmt(c) : c}
                          </th>
                        )
                      }
                      if (isStateTable && k === 1 && typeof c === 'number') {
                        const pct = Math.max(0, Math.min(100, c * 100))
                        return (
                          <td key={k}>
                            <span className="prob-cell">
                              <span className="prob-bar" aria-hidden="true">
                                <span style={{ width: `${pct.toFixed(1)}%` }} />
                              </span>
                              <span>{fmt(c)}</span>
                            </span>
                          </td>
                        )
                      }
                      if (c === 'sim' || c === 'não') {
                        return (
                          <td key={k}>
                            <span className={`status-pill ${c === 'sim' ? 'ok' : 'no'}`}>{c}</span>
                          </td>
                        )
                      }
                      return <td key={k}>{typeof c === 'number' ? fmt(c) : c}</td>
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      }

      case 'badge':
        return (
          <p className="badge-wrap" key={i}>
            <span className="badge">{b.text}</span>
          </p>
        )

      case 'err':
        return (
          <p key={i} className="err" role="alert">
            {b.text}
          </p>
        )

      case 'hint':
        return (
          <div key={i} className="hint-box">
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
  const [calcKey, setCalcKey] = useState(0)
  const [toolCalcKey, setToolCalcKey] = useState(0)

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === 'color-scheme') applySchemeMeta(e.newValue ?? 'light dark')
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const bind = (k) => ({
    id: k,
    value: f[k],
    onChange: (e) => {
      const value = e.target.value
      setF((p) => ({ ...p, [k]: value }))
    },
  })

  const setCls = (key, value) => setF((p) => ({ ...p, cls: { ...p.cls, [key]: value } }))

  const selectModel = (modelId) => {
    const next = { ...f, model: modelId }
    setF(next)
    setOut(safely(() => calcModel(next)))
    setCalcKey((k) => k + 1)
  }

  const selectTool = (toolId) => {
    setF((p) => ({ ...p, tool: toolId }))
    setToolOut([])
  }

  const has = (k) =>
    NEED[f.model].includes(k) ||
    (f.model === 'prio' && f.pk !== 'spt' && (k === 'mu' || k === 's'))

  const spt = f.pk === 'spt'
  const nCls = clsCount(f)
  const currentModel = MODELS.find((m) => m.id === f.model)

  const handleModelSubmit = (e) => {
    e.preventDefault()
    setOut(safely(() => calcModel(f)))
    setCalcKey((k) => k + 1)
  }

  const handleToolSubmit = (e) => {
    e.preventDefault()
    setToolOut(safely(() => calcTool(f)))
    setToolCalcKey((k) => k + 1)
  }

  const applyAiSolution = (solution) => {
    const fields = solution?.fields && typeof solution.fields === 'object' ? solution.fields : {}
    const MODEL_KEYS = [
      'lam', 'lamMode', 'mu', 'muMode', 's', 'K', 'N', 'dist', 'ek', 'sg',
      'pk', 'nc', 'nn', 'tt', 'tq', 'cw', 'cs', 'ch',
    ]
    const TOOL_KEYS = [
      'iM', 'iS', 'iR', 'iK', 'iD', 'iDv', 'iT', 'iTv', 'iT2', 'iTv2',
      'lLam', 'lMu', 'lK', 'lV', 'mLam', 'mMu', 'gLq', 'gL', 'gWq', 'gW',
      'mT', 'gPt', 'mM', 'gPf', 'fTxt', 'fRho', 'fS', 'pM', 'pX',
    ]

    if (solution.target === 'tool' && TOOLS.some((t) => t.id === solution.tool)) {
      const next = { ...f, tool: solution.tool }
      for (const k of TOOL_KEYS) next[k] = INITIAL[k]
      for (const k of TOOL_KEYS) {
        if (fields[k] !== undefined && fields[k] !== null) next[k] = String(fields[k])
      }
      setF(next)
      const blocks = safely(() => calcTool(next))
      setToolOut(blocks)
      setToolCalcKey((k) => k + 1)
      return { blocks, view: <Blocks blocks={blocks} /> }
    }

    if (MODELS.some((m) => m.id === solution.model)) {
      const next = { ...f, model: solution.model, cls: {} }
      for (const k of MODEL_KEYS) next[k] = INITIAL[k]
      for (const k of MODEL_KEYS) {
        if (fields[k] !== undefined && fields[k] !== null) next[k] = String(fields[k])
      }
      if (fields.cls && typeof fields.cls === 'object') {
        const cleanCls = {}
        for (const [ck, cv] of Object.entries(fields.cls)) {
          if (cv !== undefined && cv !== null) cleanCls[ck] = String(cv)
        }
        next.cls = cleanCls
      }
      setF(next)
      const blocks = safely(() => calcModel(next))
      setOut(blocks)
      setCalcKey((k) => k + 1)
      return { blocks, view: <Blocks blocks={blocks} /> }
    }
  }

  return (
    <>
      <div className="title-row">
        <h1>Calculadora de Teoria das Filas</h1>
        <button type="button" className="theme-toggle" onClick={toggleColorScheme}>
          <span className="theme-opt-light">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
            </svg>
            Tema claro
          </span>
          <span className="theme-opt-dark">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
            Tema escuro
          </span>
        </button>
      </div>

      <div className="model-bar" role="group" aria-label="Selecionar modelo de fila">
        <div className="model-grid">
          {MODELS.map((m) => (
            <button
              key={m.id}
              type="button"
              className="model-pill"
              aria-pressed={f.model === m.id}
              onClick={() => selectModel(m.id)}
            >
              <span className="model-pill-icon">
                <ModelIcon id={m.id} />
              </span>
              <span className="model-pill-text">
                <span className="model-pill-code">{m.code}</span>
                <span className="model-pill-desc">{m.desc}</span>
              </span>
            </button>
          ))}
        </div>
      </div>

      <main className="workspace">
        <div className="calc-grid">
          <section className="panel" aria-label="Entrada de dados">
            <div className="panel-head">
              <h2 className="panel-title">
                <span className="panel-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="4" y1="6" x2="20" y2="6" />
                    <circle cx="9" cy="6" r="2" fill="currentColor" />
                    <line x1="4" y1="12" x2="20" y2="12" />
                    <circle cx="15" cy="12" r="2" fill="currentColor" />
                    <line x1="4" y1="18" x2="20" y2="18" />
                    <circle cx="11" cy="18" r="2" fill="currentColor" />
                  </svg>
                </span>
                Parâmetros
              </h2>
              <span className="panel-chip">{currentModel?.code}</span>
            </div>

            <form key={f.model} className="form-anim" onSubmit={handleModelSubmit}>
              {has('lam') && (
                <div className="field">
                  <label htmlFor="lam">Chegadas</label>
                  <div className="row-rate">
                    <input {...bind('lam')} inputMode="decimal" />
                    <select {...bind('lamMode')} aria-label="Modo de entrada de chegadas">
                      <option value="r">taxa λ (por tempo)</option>
                      <option value="t">tempo médio entre chegadas</option>
                    </select>
                  </div>
                </div>
              )}

              {has('mu') && (
                <div className="field">
                  <label htmlFor="mu">Atendimento</label>
                  <div className="row-rate">
                    <input {...bind('mu')} inputMode="decimal" />
                    <select {...bind('muMode')} aria-label="Modo de entrada de atendimento">
                      <option value="r">taxa μ (por servidor)</option>
                      <option value="t">tempo médio de atendimento</option>
                    </select>
                  </div>
                </div>
              )}

              {(has('s') || has('K') || has('N')) && (
                <div className={has('K') || has('N') ? 'row field' : 'field'}>
                  {has('s') && (
                    <div>
                      <label htmlFor="s">Servidores (s)</label>
                      <input {...bind('s')} inputMode="numeric" />
                    </div>
                  )}
                  {has('K') && (
                    <div>
                      <label htmlFor="K">Capacidade máxima (K)</label>
                      <input {...bind('K')} inputMode="numeric" />
                    </div>
                  )}
                  {has('N') && (
                    <div>
                      <label htmlFor="N">População (N)</label>
                      <input {...bind('N')} inputMode="numeric" />
                    </div>
                  )}
                </div>
              )}

              {has('N') && (
                <div className="hint" style={{ marginTop: -8, marginBottom: 14 }}>
                  Em M/M/s/N, λ é a taxa individual de cada cliente fora do sistema.
                </div>
              )}

              {has('G') && (
                <>
                  <div className="field">
                    <label htmlFor="dist">Distribuição do tempo de atendimento</label>
                    <select {...bind('dist')}>
                      <option value="e">Exponencial (σ² = 1/μ²)</option>
                      <option value="d">Constante (σ² = 0)</option>
                      <option value="k">Erlang-k (σ² = 1/(kμ²))</option>
                      <option value="g">Geral (informar σ)</option>
                    </select>
                  </div>
                  {f.dist === 'k' && (
                    <div className="field">
                      <label htmlFor="ek">k (parâmetro de forma de Erlang)</label>
                      <input {...bind('ek')} inputMode="numeric" />
                    </div>
                  )}
                  {f.dist === 'g' && (
                    <div className="field">
                      <label htmlFor="sg">Desvio padrão σ do atendimento</label>
                      <input {...bind('sg')} inputMode="decimal" />
                    </div>
                  )}
                </>
              )}

              {has('P') && (
                <>
                  <div className="field">
                    <label htmlFor="pk">Disciplina de prioridade</label>
                    <select {...bind('pk')}>
                      <option value="pre">Com interrupção (preemptiva), μ igual</option>
                      <option value="non">Sem interrupção, μ igual</option>
                      <option value="spt">
                        Sem interrupção, serviço geral por classe (1 servidor)
                      </option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="nc">Número de classes (1 = maior prioridade)</label>
                    <input {...bind('nc')} inputMode="numeric" />
                  </div>
                  <div className="field" id="cls">
                    <div className="hint" style={{ marginTop: 0 }}>
                      {spt
                        ? 'Por classe: λ, tempo médio E[S] e variância Var[S].'
                        : 'Informe a taxa de chegada λ de cada classe.'}
                    </div>
                    <div className="cls-list">
                      {Array.from({ length: nCls }, (_, i) => (
                        <div
                          className="cls-row"
                          key={i}
                          style={{
                            gridTemplateColumns: spt ? 'auto 1fr 1fr 1fr' : 'auto 1fr',
                          }}
                        >
                          <span className="cls-idx">{i + 1}</span>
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
                </>
              )}

              {has('q') && (
                <details className="opt-group" open>
                  <summary>Consultas de probabilidade</summary>
                  <div className="opt-body">
                    <div className={has('t') ? 'row' : ''}>
                      <div>
                        <label htmlFor="nn">Valor de n</label>
                        <input {...bind('nn')} inputMode="numeric" />
                      </div>
                      {has('t') && (
                        <div>
                          <label htmlFor="tt">t para P(W &gt; t)</label>
                          <input {...bind('tt')} inputMode="decimal" />
                        </div>
                      )}
                      {has('t') && (
                        <div>
                          <label htmlFor="tq">t para P(Wq &gt; t)</label>
                          <input {...bind('tq')} inputMode="decimal" />
                        </div>
                      )}
                    </div>
                    <div className="hint">
                      {has('t')
                        ? 'Calcula P(n), P(>n), P(W > t) e P(Wq > t).'
                        : 'Calcula P(n clientes) e P(mais de n clientes).'}
                    </div>
                  </div>
                </details>
              )}

              {has('c') && (
                <details className="opt-group">
                  <summary>Análise de custos (opcional)</summary>
                  <div className="opt-body">
                    <div className="row field">
                      <div>
                        <label htmlFor="cw">Custo/tempo por cliente</label>
                        <input {...bind('cw')} placeholder="ex.: 100" inputMode="decimal" />
                      </div>
                      <div>
                        <label htmlFor="cs">Custo/tempo servidor ocupado</label>
                        <input {...bind('cs')} placeholder="ex.: 20" inputMode="decimal" />
                      </div>
                    </div>
                    <div className="field">
                      <label htmlFor="ch">Duração do período</label>
                      <input {...bind('ch')} placeholder="ex.: 8 (horas)" inputMode="decimal" />
                    </div>
                    <div className="hint">
                      Custo = (custo·L + custo servidor·servidores ocupados) × duração.
                    </div>
                  </div>
                </details>
              )}

              <button id="go" type="submit" className="btn-primary">
                <span>Calcular</span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12h14M13 5l7 7-7 7" />
                </svg>
              </button>
            </form>
          </section>

          <section id="out" className="panel" aria-live="polite">
            <div className="panel-head">
              <h2 className="panel-title">
                <span className="panel-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 3v18h18" />
                    <path d="M7 14l4-4 4 3 5-6" />
                  </svg>
                </span>
                Resultados
              </h2>
              <span className="panel-sub">Regime estacionário</span>
            </div>
            {out.length ? (
              <div key={calcKey} className="results-anim">
                <Blocks blocks={out} promoteKpis />
              </div>
            ) : (
              <div className="empty-state">Os resultados do cálculo aparecem aqui.</div>
            )}
          </section>
        </div>

        <section id="tools" className="tools-section" aria-label="Ferramentas extras">
          <div className="panel-head">
            <h2 className="panel-title">
              <span className="panel-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
                </svg>
              </span>
              Ferramentas extras
            </h2>
            <span className="panel-sub">Exercícios inversos e dimensionamento</span>
          </div>

          <div className="tool-pills" role="tablist" aria-label="Ferramentas extras">
            {TOOLS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                className="tool-pill"
                aria-selected={f.tool === t.id}
                onClick={() => selectTool(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="tools-grid">
            <form key={f.tool} className="form-anim" onSubmit={handleToolSubmit}>
              {f.tool === 'inv' && (
                <>
                  <div className="hint" style={{ marginTop: 0, marginBottom: 14 }}>
                    Informe uma grandeza adimensional (ρ, Lq, L, P₀ ou P(n&gt;r)) e uma de tempo
                    (λ, μ, Wq ou W), ou duas de tempo na mesma unidade.
                  </div>
                  <div className="field">
                    <label htmlFor="iM">Modelo</label>
                    <select {...bind('iM')}>
                      <option value="mms">M/M/s</option>
                      <option value="md1">M/D/1 (atendimento constante)</option>
                      <option value="mek">M/Ek/1 (Erlang-k)</option>
                    </select>
                  </div>
                  <div className="row field">
                    {f.iM === 'mms' && (
                      <div>
                        <label htmlFor="iS">Servidores (s)</label>
                        <input {...bind('iS')} inputMode="numeric" />
                      </div>
                    )}
                    {f.iM === 'mek' && (
                      <div>
                        <label htmlFor="iK">k de Erlang</label>
                        <input {...bind('iK')} inputMode="numeric" />
                      </div>
                    )}
                    {f.iD === 'Pgt' && (
                      <div>
                        <label htmlFor="iR">Valor de r em P(n&gt;r)</label>
                        <input {...bind('iR')} inputMode="numeric" />
                      </div>
                    )}
                  </div>
                  <div className="row field">
                    <div>
                      <label htmlFor="iD">Grandeza adimensional</label>
                      <select {...bind('iD')}>
                        <option value="none">nenhuma</option>
                        <option value="rho">ρ</option>
                        <option value="Lq">Lq</option>
                        <option value="L">L</option>
                        <option value="P0">P₀</option>
                        {f.iM === 'mms' && <option value="Pgt">P(n&gt;r)</option>}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="iDv">Valor</label>
                      <input {...bind('iDv')} inputMode="decimal" disabled={f.iD === 'none'} />
                    </div>
                  </div>
                  <div className="row field">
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
                      <input {...bind('iTv')} inputMode="decimal" />
                    </div>
                  </div>
                  <div className="row field">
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
                      <input {...bind('iTv2')} inputMode="decimal" disabled={f.iT2 === 'none'} />
                    </div>
                  </div>
                </>
              )}

              {f.tool === 'lit' && (
                <>
                  <div className="hint" style={{ marginTop: 0, marginBottom: 14 }}>
                    Válido para qualquer modelo: L = λW, Lq = λWq, W = Wq + 1/μ, L = Lq + λ/μ.
                  </div>
                  <div className="row field">
                    <div>
                      <label htmlFor="lLam">Taxa de chegada (λ)</label>
                      <input {...bind('lLam')} inputMode="decimal" />
                    </div>
                    <div>
                      <label htmlFor="lMu">Taxa de atendimento (μ)</label>
                      <input {...bind('lMu')} inputMode="decimal" />
                    </div>
                  </div>
                  <div className="row field">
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
                      <input {...bind('lV')} inputMode="decimal" />
                    </div>
                  </div>
                </>
              )}

              {f.tool === 'smin' && (
                <>
                  <div className="row field">
                    <div>
                      <label htmlFor="mLam">Taxa de chegada (λ)</label>
                      <input {...bind('mLam')} inputMode="decimal" />
                    </div>
                    <div>
                      <label htmlFor="mMu">Taxa por servidor (μ)</label>
                      <input {...bind('mMu')} inputMode="decimal" />
                    </div>
                  </div>
                  <div className="hint" style={{ marginBottom: 12 }}>
                    Metas opcionais — deixe em branco o que não quiser exigir.
                  </div>
                  <div className="row field">
                    <div>
                      <label htmlFor="gLq">Lq ≤</label>
                      <input {...bind('gLq')} inputMode="decimal" />
                    </div>
                    <div>
                      <label htmlFor="gL">L ≤</label>
                      <input {...bind('gL')} inputMode="decimal" />
                    </div>
                  </div>
                  <div className="row field">
                    <div>
                      <label htmlFor="gWq">Wq ≤</label>
                      <input {...bind('gWq')} inputMode="decimal" />
                    </div>
                    <div>
                      <label htmlFor="gW">W ≤</label>
                      <input {...bind('gW')} inputMode="decimal" />
                    </div>
                  </div>
                  <div className="row field">
                    <div>
                      <label htmlFor="mT">t para P(Wq &gt; t)</label>
                      <input {...bind('mT')} inputMode="decimal" />
                    </div>
                    <div>
                      <label htmlFor="gPt">P(Wq &gt; t) ≤</label>
                      <input {...bind('gPt')} inputMode="decimal" />
                    </div>
                  </div>
                  <div className="row field">
                    <div>
                      <label htmlFor="mM">m para P(fila ≤ m)</label>
                      <input {...bind('mM')} inputMode="numeric" />
                    </div>
                    <div>
                      <label htmlFor="gPf">P(fila ≤ m) ≥</label>
                      <input {...bind('gPf')} inputMode="decimal" />
                    </div>
                  </div>
                </>
              )}

              {f.tool === 'freq' && (
                <>
                  <div className="field">
                    <label htmlFor="fTxt">
                      Dados observados (&quot;valor&quot; ou &quot;valor frequência&quot;, um por
                      linha)
                    </label>
                    <textarea {...bind('fTxt')} rows={7} />
                  </div>
                  <div className="row field">
                    <div>
                      <label htmlFor="fRho">Taxa de ocupação ρ (opcional)</label>
                      <input {...bind('fRho')} placeholder="ex.: 0,88" inputMode="decimal" />
                    </div>
                    <div>
                      <label htmlFor="fS">Servidores (s)</label>
                      <input {...bind('fS')} inputMode="numeric" />
                    </div>
                  </div>
                </>
              )}

              {f.tool === 'poi' && (
                <div className="row field">
                  <div>
                    <label htmlFor="pM">Média no intervalo (λ·t ou μ·t)</label>
                    <input {...bind('pM')} inputMode="decimal" />
                  </div>
                  <div>
                    <label htmlFor="pX">Valor de x</label>
                    <input {...bind('pX')} inputMode="numeric" />
                  </div>
                </div>
              )}

              <button id="tgo" type="submit" className="btn-primary">
                <span>Calcular ferramenta</span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12h14M13 5l7 7-7 7" />
                </svg>
              </button>
            </form>

            <div id="tout" aria-live="polite">
              {toolOut.length ? (
                <div key={toolCalcKey} className="results-anim">
                  <Blocks blocks={toolOut} promoteKpis />
                </div>
              ) : (
                <div className="empty-state">
                  Preencha os campos ao lado e clique em <strong>Calcular ferramenta</strong>.
                </div>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer>
        <span>Modelos: M/M/s, M/M/s/K, M/M/s/N, M/G/1 e filas com prioridades.</span>
        <span className="footer-right">
          <AiPromptDialog onApply={applyAiSolution} />
          <span>Inatel · P108 – Otimização II</span>
        </span>
      </footer>
    </>
  )
}
