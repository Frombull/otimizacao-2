/* Cálculos de Teoria das Filas (portado do index.html original).
   Todas as funções públicas recebem o estado do formulário `f` e devolvem
   uma lista de "blocos" ({t:'h2'|'dl'|'table'|'hint'|'badge'|'err'}) que o
   React renderiza. Erros de validação são lançados com `throw new Error(...)`. */

export const fmt = (x) =>
  isFinite(x) ? x.toLocaleString('pt-BR', { maximumFractionDigits: 5 }) : '—'

const fact = (n) => {
  let r = 1
  for (let i = 2; i <= n; i++) r *= i
  return r
}
const fail = (m) => {
  throw new Error(m)
}
const parse = (v) => parseFloat(String(v).replace(',', '.'))
const rate = (v, mode) => (mode === 't' ? 1 / v : v)

/* valores padrão das classes de prioridade */
const CLS_DEFAULT = {
  l: (i) => [0.2, 0.6, 1.2][i] ?? 1,
  e: () => 0.05,
  v: () => 0.0006,
}
export const clsValue = (f, c, i) => f.cls[c + i] ?? CLS_DEFAULT[c](i)
export const clsCount = (f) => Math.max(1, Math.min(10, parseInt(f.nc) || 1))

/* ---------- helpers de blocos ---------- */
const section = (text) => ({ t: 'h2', text })
const dl = (rows) => ({ t: 'dl', rows })
const table = (head, rows) => ({ t: 'table', head, rows })
const stateTable = (p, upto) => {
  const rows = []
  let acc = 0
  for (let n = 0; n <= upto; n++) {
    const x = p(n)
    acc += x
    rows.push([n, x, acc])
  }
  return [section('Probabilidades de estado'), table(['n', 'P(n)', 'Acumulada'], rows)]
}

/* ---------- M/M/s infinito ---------- */
function mms(lam, mu, s) {
  const r = lam / mu
  const rho = r / s
  if (rho >= 1)
    fail(`Sistema instável: ρ = λ/(sμ) = ${fmt(rho)} ≥ 1. Aumente μ ou s, ou reduza λ.`)
  let sum = 0
  for (let n = 0; n < s; n++) sum += Math.pow(r, n) / fact(n)
  const P0 = 1 / (sum + Math.pow(r, s) / fact(s) / (1 - rho))
  const Lq = (P0 * Math.pow(r, s) * rho) / (fact(s) * Math.pow(1 - rho, 2))
  const Wq = Lq / lam
  const W = Wq + 1 / mu
  const L = lam * W
  const pn = (n) =>
    n <= s
      ? (Math.pow(r, n) / fact(n)) * P0
      : (Math.pow(r, n) / (fact(s) * Math.pow(s, n - s))) * P0
  let pw0 = 0
  for (let n = 0; n < s; n++) pw0 += pn(n)
  const PW = (t) => {
    const x = s - 1 - r
    const c = (P0 * Math.pow(r, s)) / (fact(s) * (1 - rho))
    const g = Math.abs(x) < 1e-9 ? mu * t : (1 - Math.exp(-mu * t * x)) / x
    return Math.exp(-mu * t) * (1 + c * g)
  }
  const PWq = (t) => (1 - pw0) * Math.exp(-s * mu * (1 - rho) * t)
  return { r, rho, P0, Lq, Wq, W, L, pn, pw0, PW, PWq }
}

/* cadeia de nascimento e morte finita */
function bd(lamF, muF, top) {
  const w = [1]
  for (let n = 1; n <= top; n++) w[n] = (w[n - 1] * lamF(n - 1)) / muF(n)
  const z = w.reduce((a, b) => a + b, 0)
  return w.map((x) => x / z)
}

/* ---------- modelo principal ---------- */
export function calcModel(f) {
  const num = (k) => parse(f[k])
  const costRow = (L, b) => {
    const cw = num('cw') || 0
    const cs = num('cs') || 0
    const H = num('ch') || 1
    return cw || cs ? [['Custo', 'Custo do período', fmt((cw * L + cs * b) * H)]] : []
  }
  const m = f.model
  if (m === 'prio') return prio(f)

  const v = (x) => {
    if (!(x > 0)) fail('Preencha todos os campos com números maiores que zero.')
    return x
  }
  const lam = v(rate(num('lam'), f.lamMode))
  const mu = v(rate(num('mu'), f.muMode))
  const nn = Math.floor(num('nn'))
  const tt = num('tt')
  const tq = num('tq')

  if (m === 'mg1') {
    const rho = lam / mu
    if (rho >= 1) fail(`Sistema instável: ρ = ${fmt(rho)} ≥ 1.`)
    const d = f.dist
    let s2
    if (d === 'e') s2 = 1 / (mu * mu)
    else if (d === 'd') s2 = 0
    else if (d === 'k') s2 = 1 / (v(num('ek')) * mu * mu)
    else s2 = Math.pow(num('sg'), 2)
    if (!isFinite(s2)) fail('Informe σ válido.')
    const Lq = (lam * lam * s2 + rho * rho) / (2 * (1 - rho))
    const Wq = Lq / lam
    const W = Wq + 1 / mu
    const L = rho + Lq
    return [
      section('M/G/1'),
      dl([
        ['ρ', 'Taxa de ocupação', fmt(rho)],
        ['σ²', 'Variância do tempo de atendimento', fmt(s2)],
        ['P₀', 'Probabilidade de sistema vazio', fmt(1 - rho)],
        ['Lq', 'Clientes na fila', fmt(Lq)],
        ['L', 'Clientes no sistema', fmt(L)],
        ['Wq', 'Tempo médio na fila', fmt(Wq)],
        ['W', 'Tempo médio no sistema', fmt(W)],
      ]),
    ]
  }

  const s =
    m === 'mms' || m === 'mmsk' || m === 'mmsn' ? Math.max(1, Math.floor(v(num('s')))) : 1

  if (m === 'mms') {
    const o = mms(lam, mu, s)
    const out = [
      section(s === 1 ? 'M/M/1' : `M/M/${s}`),
      dl([
        ['ρ', 'Taxa de ocupação λ/(sμ)', fmt(o.rho)],
        ['P₀', 'Probabilidade de sistema vazio', fmt(o.P0)],
        ['1−P₀', 'Probabilidade de sistema não vazio', fmt(1 - o.P0)],
        ['Lq', 'Clientes na fila', fmt(o.Lq)],
        ['L', 'Clientes no sistema', fmt(o.L)],
        ['Wq', 'Tempo médio na fila', fmt(o.Wq)],
        ['W', 'Tempo médio no sistema', fmt(o.W)],
        ['P(Wq=0)', 'Cliente não espera', fmt(o.pw0)],
        ...costRow(o.L, lam / mu),
      ]),
    ]
    if (isFinite(nn) && nn >= 0) {
      let a = 0
      for (let i = 0; i <= nn; i++) a += o.pn(i)
      out.push(
        section('Consultas'),
        dl([
          [`P(n=${nn})`, 'Exatamente n clientes', fmt(o.pn(nn))],
          [`P(n>${nn})`, 'Mais de n clientes', fmt(1 - a)],
        ]),
      )
    }
    const timeRows = []
    if (tt >= 0)
      timeRows.push([`P(W>${fmt(tt)})`, 'Tempo no sistema maior que t', fmt(o.PW(tt))])
    if (tq >= 0)
      timeRows.push([`P(Wq>${fmt(tq)})`, 'Espera na fila maior que t', fmt(o.PWq(tq))])
    if (timeRows.length) out.push(dl(timeRows))
    return [...out, ...stateTable(o.pn, Math.max(10, s + 6))]
  }

  /* modelos finitos */
  let cap, lamF, title
  if (m === 'mmsk') {
    cap = Math.floor(v(num('K')))
    if (cap < s) fail('K deve ser ≥ s.')
    lamF = () => lam
    title = `M/M/${s}/${cap}`
  } else {
    cap = Math.floor(v(num('N')))
    if (cap < s) fail('N deve ser ≥ s.')
    const N = cap
    lamF = (n) => (N - n) * lam
    title = `M/M/${s}/∞/${cap}`
  }
  const p = bd(lamF, (n) => Math.min(n, s) * mu, cap)
  let L = 0
  let Lq = 0
  let le = 0
  p.forEach((x, n) => {
    L += n * x
    Lq += Math.max(0, n - s) * x
    if (n < cap) le += lamF(n) * x
  })
  const W = L / le
  const Wq = Lq / le
  const ut = (L - Lq) / s
  const rows = [
    ['P₀', 'Probabilidade de sistema vazio', fmt(p[0])],
    ['1−P₀', 'Probabilidade de sistema não vazio', fmt(1 - p[0])],
  ]
  if (m === 'mmsk') rows.push(['P(K)', 'Probabilidade de bloqueio (sistema cheio)', fmt(p[cap])])
  rows.push(
    ['λef', 'Taxa efetiva de entrada', fmt(le)],
    ['ρef', 'Utilização média por servidor', fmt(ut)],
    ['Lq', 'Clientes na fila', fmt(Lq)],
    ['L', 'Clientes no sistema', fmt(L)],
    ['Wq', 'Tempo médio na fila', fmt(Wq)],
    ['W', 'Tempo médio no sistema', fmt(W)],
  )
  if (m === 'mmsn')
    rows.push([
      '1−L/N',
      'Fração do tempo em que cada cliente está fora do sistema (operando)',
      fmt(1 - L / cap),
    ])
  rows.push(...costRow(L, L - Lq))
  const out = [section(title), dl(rows)]
  if (isFinite(nn) && nn >= 0 && nn <= cap) {
    let a = 0
    for (let i = 0; i <= nn; i++) a += p[i]
    out.push(
      section('Consultas'),
      dl([
        [`P(n=${nn})`, 'Exatamente n clientes', fmt(p[nn])],
        [`P(n>${nn})`, 'Mais de n clientes', fmt(1 - a)],
      ]),
    )
  }
  return [...out, ...stateTable((n) => p[n], Math.min(cap, 30))]
}

/* ---------- filas com prioridades ---------- */
function prio(f) {
  const k = f.pk
  const spt = k === 'spt'
  const n = clsCount(f)
  const ip = Array.from({ length: n }, (_, i) =>
    (spt ? ['l', 'e', 'v'] : ['l']).map((c) => parse(clsValue(f, c, i))),
  )
  const lam = ip.map((a) => a[0])
  if (lam.some((x) => !(x > 0))) fail('Informe λ > 0 em todas as classes.')
  const cum = [0]
  lam.forEach((x, i) => (cum[i + 1] = cum[i] + x))
  const T = cum[n]
  const out = []
  let title
  if (spt) {
    const E = ip.map((a) => a[1])
    const V = ip.map((a) => a[2])
    if (E.some((x) => !(x > 0)) || V.some((x) => !(x >= 0)))
      fail('Informe E[S] > 0 e Var[S] ≥ 0 em todas as classes.')
    const rho = lam.map((l, i) => l * E[i])
    const sr = [0]
    rho.forEach((x, i) => (sr[i + 1] = sr[i] + x))
    if (sr[n] >= 1) fail(`Sistema instável: Σρᵢ = ${fmt(sr[n])} ≥ 1.`)
    const num_ = lam.reduce((a, l, i) => a + l * (V[i] + E[i] * E[i]), 0)
    for (let i = 0; i < n; i++) {
      const Wq = num_ / (2 * (1 - sr[i]) * (1 - sr[i + 1]))
      const W = E[i] + Wq
      out.push([i + 1, lam[i], Wq, W, lam[i] * Wq, lam[i] * W])
    }
    title = 'Prioridades sem interrupção (serviço geral, 1 servidor)'
  } else {
    const s = Math.max(1, Math.floor(parse(f.s)) || 1)
    const mu = rate(parse(f.mu), f.muMode)
    if (!(mu > 0)) fail('Informe μ > 0.')
    if (T >= s * mu) fail(`Sistema instável: Σλᵢ = ${fmt(T)} ≥ sμ = ${fmt(s * mu)}.`)
    if (k === 'pre') {
      const Wb = [0]
      for (let i = 1; i <= n; i++) Wb[i] = mms(cum[i], mu, s).W
      for (let i = 1; i <= n; i++) {
        const W = (cum[i] * Wb[i] - cum[i - 1] * Wb[i - 1]) / lam[i - 1]
        out.push([i, lam[i - 1], W - 1 / mu, W, lam[i - 1] * (W - 1 / mu), lam[i - 1] * W])
      }
      title = `Prioridades com interrupção (M/M/${s})`
    } else {
      const r = T / mu
      let sm = 0
      for (let j = 0; j < s; j++) sm += Math.pow(r, j) / fact(j)
      const A = ((fact(s) * (s * mu - T)) / Math.pow(r, s)) * sm + s * mu
      for (let i = 1; i <= n; i++) {
        const W =
          1 / (A * (1 - cum[i - 1] / (s * mu)) * (1 - cum[i] / (s * mu))) + 1 / mu
        out.push([i, lam[i - 1], W - 1 / mu, W, lam[i - 1] * (W - 1 / mu), lam[i - 1] * W])
      }
      title = `Prioridades sem interrupção (M/M/${s})`
    }
  }
  const tot = out.reduce((a, r) => [a[0] + r[1] * r[2], a[1] + r[1] * r[3]], [0, 0])
  const head = ['Classe', 'λ', 'Wq', 'W', 'Lq', 'L']
  /* Convenção do slide (μ igual): Lq e L da linha k usam λ acumulado λ₁+…+λk.
     Pela Lei de Little, os valores só da classe k (λk·W) vão numa tabela à parte. */
  const tables = spt
    ? [table(head, out)]
    : [
        table(
          ['Classe', 'λ', 'λ acumulado', 'Wq', 'W', 'Lq', 'L'],
          out.map(([k, l, Wq, W], i) => [k, l, cum[i + 1], Wq, W, cum[i + 1] * Wq, cum[i + 1] * W]),
        ),
        section('Somente a classe (λ da classe)'),
        table(
          ['Classe', 'Lq', 'L'],
          out.map((r) => [r[0], r[4], r[5]]),
        ),
      ]
  return [
    section(title),
    ...tables,
    section('Média geral do sistema'),
    dl([
      ['Wq', 'Espera média na fila (todas as classes)', fmt(tot[0] / T)],
      ['W', 'Tempo médio no sistema', fmt(tot[1] / T)],
      ['Lq', 'Clientes na fila', fmt(tot[0])],
      ['L', 'Clientes no sistema', fmt(tot[1])],
    ]),
  ]
}

/* ---------- ferramentas extras ---------- */
function root(f) {
  let p = 0.0005
  let fp = f(p)
  for (let x = 0.001; x < 0.9995; x += 0.0005) {
    const fx = f(x)
    if (fp * fx <= 0) {
      let lo = p
      let hi = x
      for (let i = 0; i < 60; i++) {
        const md = (lo + hi) / 2
        if (f(lo) * f(md) <= 0) hi = md
        else lo = md
      }
      return (lo + hi) / 2
    }
    p = x
    fp = fx
  }
  return fail('Nenhuma solução com ρ < 1 para esses dados. Confira os valores.')
}

function inv(f) {
  const nv = (k) => parse(f[k])
  const s = f.iM === 'mms' ? Math.max(1, Math.floor(nv('iS')) || 1) : 1
  const Dn = f.iD
  const Dv = nv('iDv')
  const r = Math.floor(nv('iR'))
  const T1 = f.iT
  const v1 = nv('iTv')
  const T2 = f.iT2
  const v2 = nv('iTv2')
  const gm = f.iM
  const cv = gm === 'md1' ? 0 : gm === 'mek' ? 1 / Math.max(1, Math.floor(nv('iK')) || 1) : null
  const q = (x) =>
    cv === null
      ? mms(x * s, 1, s)
      : (() => {
          const Lq = (x * x * (1 + cv)) / (2 * (1 - x))
          return { Lq, L: x + Lq, P0: 1 - x, pn: () => NaN }
        })()
  const a = (x) => q(x).Lq / (x * s)
  const dimf = (x) => {
    const o = q(x)
    if (Dn === 'rho') return x
    if (Dn === 'Lq') return o.Lq
    if (Dn === 'L') return o.L
    if (Dn === 'P0') return o.P0
    let c = 0
    for (let i = 0; i <= r; i++) c += o.pn(i)
    return 1 - c
  }
  const mu1 = (T, v, x) =>
    T === 'lam' ? v / (s * x) : T === 'mu' ? v : T === 'Wq' ? a(x) / v : (a(x) + 1) / v
  let rho
  let mu = null
  if (Dn !== 'none') {
    if (!isFinite(Dv)) fail('Informe o valor da grandeza adimensional.')
    rho = root((x) => dimf(x) - Dv)
    if (isFinite(v1) && v1 > 0) mu = mu1(T1, v1, rho)
  } else if (T2 !== 'none' && v1 > 0 && v2 > 0) {
    rho = root((x) => mu1(T1, v1, x) - mu1(T2, v2, x))
    mu = mu1(T1, v1, rho)
  } else fail('Informe uma grandeza adimensional e uma de tempo, ou duas de tempo.')
  const o = q(rho)
  const rows = [
    ['s', 'Servidores', s],
    ['ρ', 'Taxa de ocupação', fmt(rho)],
    ['P₀', 'Sistema vazio', fmt(o.P0)],
    ['Lq', 'Clientes na fila', fmt(o.Lq)],
    ['L', 'Clientes no sistema', fmt(o.L)],
  ]
  if (mu) {
    const lam = rho * s * mu
    const Wq = o.Lq / lam
    rows.push(
      ['λ', 'Taxa de chegada', fmt(lam)],
      ['μ', 'Taxa de atendimento por servidor', fmt(mu)],
      ['Wq', 'Tempo médio na fila', fmt(Wq)],
      ['W', 'Tempo médio no sistema', fmt(Wq + 1 / mu)],
    )
  }
  return [
    section('Resultado do problema inverso'),
    dl(rows),
    { t: 'hint', text: 'Use λ e μ no modelo acima para consultar probabilidades.' },
  ]
}

function lit(f) {
  const lam = parse(f.lLam)
  const mu = parse(f.lMu)
  const v = parse(f.lV)
  const k = f.lK
  if (!(lam > 0 && mu > 0 && v >= 0)) fail('Informe λ > 0, μ > 0 e um valor válido.')
  let Wq, W
  if (k === 'Wq') {
    Wq = v
    W = Wq + 1 / mu
  } else if (k === 'W') {
    W = v
    Wq = W - 1 / mu
  } else if (k === 'Lq') {
    Wq = v / lam
    W = Wq + 1 / mu
  } else {
    W = v / lam
    Wq = W - 1 / mu
  }
  if (Wq < 0) fail('Valores incompatíveis: W não pode ser menor que 1/μ.')
  return [
    section('Lei de Little'),
    dl([
      ['Lq', 'Clientes na fila', fmt(lam * Wq)],
      ['L', 'Clientes no sistema', fmt(lam * W)],
      ['Wq', 'Tempo médio na fila', fmt(Wq)],
      ['W', 'Tempo médio no sistema', fmt(W)],
    ]),
  ]
}

function smin(f) {
  const nv = (k) => parse(f[k])
  const lam = nv('mLam')
  const mu = nv('mMu')
  const t = nv('mT')
  const m = Math.floor(nv('mM'))
  if (!(lam > 0 && mu > 0)) fail('Informe λ e μ maiores que zero.')
  const g = {
    Lq: nv('gLq'),
    L: nv('gL'),
    Wq: nv('gWq'),
    W: nv('gW'),
    Pt: nv('gPt'),
    Pf: nv('gPf'),
  }
  const le = (v, l) => !isFinite(l) || v <= l
  const rows = []
  let first = null
  const s0 = Math.floor(lam / mu) + 1
  for (let s = s0; s <= s0 + 40 && rows.length < 40; s++) {
    const o = mms(lam, mu, s)
    let pf = 0
    for (let i = 0; i <= m + s; i++) pf += o.pn(i)
    const pt = t >= 0 ? o.PWq(t) : NaN
    const ok =
      le(o.Lq, g.Lq) &&
      le(o.L, g.L) &&
      le(o.Wq, g.Wq) &&
      le(o.W, g.W) &&
      le(pt, g.Pt) &&
      (!isFinite(g.Pf) || pf >= g.Pf)
    if (ok && first === null) first = s
    rows.push([s, o.rho, o.Lq, o.L, o.Wq, o.W, pt, pf, ok ? 'sim' : 'não'])
    if (first !== null && s >= first + 2) break
  }
  return [
    section('Número de servidores'),
    first !== null
      ? { t: 'badge', text: `s mínimo = ${first}` }
      : { t: 'err', text: 'Nenhum s testado atende todas as metas.' },
    table(['s', 'ρ', 'Lq', 'L', 'Wq', 'W', 'P(Wq>t)', 'P(fila≤m)', 'Atende'], rows),
  ]
}

function freq(f) {
  const L = f.fTxt
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => l.split(/[\s;]+/).map((x) => parseFloat(x.replace(',', '.'))))
  if (!L.length || L.some((r) => r.some(isNaN)))
    fail('Use apenas números, um por linha ou "valor frequência".')
  const w = L.every((r) => r.length === 2)
  let sx = 0
  let sf = 0
  L.forEach((r) => {
    const fr = w ? r[1] : 1
    sx += r[0] * fr
    sf += fr
  })
  const lam = sx / sf
  const rho = parse(f.fRho)
  const s = Math.max(1, Math.floor(parse(f.fS)) || 1)
  const rows = [['λ', 'Média observada (taxa de chegada por período)', fmt(lam)]]
  if (rho > 0 && rho < 1)
    rows.push(['μ', 'Taxa de atendimento por servidor, λ/(sρ)', fmt(lam / (s * rho))])
  return [section('Taxa de chegada'), dl(rows)]
}

function poi(f) {
  const m = parse(f.pM)
  const x = Math.floor(parse(f.pX))
  if (!(m > 0) || !(x >= 0)) fail('Informe média > 0 e x ≥ 0.')
  let p = Math.exp(-m)
  let c = p
  for (let i = 1; i <= x; i++) {
    p *= m / i
    c += p
  }
  return [
    section('Poisson'),
    dl([
      [`P(X=${x})`, 'Exatamente x', fmt(p)],
      [`P(X≤${x})`, 'No máximo x', fmt(c)],
      [`P(X>${x})`, 'Mais de x', fmt(1 - c)],
    ]),
  ]
}

export const calcTool = (f) => ({ inv, lit, smin, freq, poi })[f.tool](f)

/* executa uma função de cálculo e converte erros em bloco de erro */
export const safely = (fn) => {
  try {
    return fn()
  } catch (e) {
    return [{ t: 'err', text: e.message }]
  }
}
