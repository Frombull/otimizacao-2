/* Integração client-side (BYOK) com a REST API do Gemini para interpretar
   enunciados de Teoria das Filas (texto e/ou imagem) e mapear para os campos
   exatos de queueMath.js. */

const STORAGE_KEY = 'p108_gemini_api_key'
const DEFAULT_MODEL = 'gemini-3.8-flash'

export function getSavedApiKey() {
  try {
    return localStorage.getItem(STORAGE_KEY) || ''
  } catch {
    return ''
  }
}

export function saveApiKey(key) {
  try {
    const clean = key.trim()
    if (clean) localStorage.setItem(STORAGE_KEY, clean)
    else localStorage.removeItem(STORAGE_KEY)
  } catch {}
}

const SYSTEM_PROMPT = `Você é um especialista em Pesquisa Operacional / Teoria das Filas (disciplina P108 - Otimização II).
Sua tarefa é ler um enunciado (texto e/ou imagem), identificar qual modelo ou ferramenta da calculadora resolve o exercício e devolver APENAS um JSON válido com os campos exatos da calculadora.

REGRAS CRÍTICAS:
1. Converta TODAS as taxas, tempos, desvios-padrão e durações para a MESMA unidade de tempo (ex: tudo em horas, ou tudo em minutos). Informe essa unidade em "unit".
2. Use ponto decimal nos números (ex: "0.25", "4.5"). Todos os valores em "fields" devem ser strings (exceto "cls", que é um objeto de strings).
3. Só preencha campos relevantes ao problema. Deixe de fora campos opcionais que o enunciado não pediu (ex: custos cw/cs/ch se não houver custos).
4. NÃO invente dados ausentes. Se faltar dado essencial, explique em "explanation" o que faltou.

OPÇÕES DE "target":

A) target = "model" (Modelos principais):
- model: "mms" | "mmsk" | "mmsn" | "mg1" | "prio"
- Campos comuns:
  - lam: taxa de chegada λ (se lamMode="r") ou tempo médio entre chegadas 1/λ (se lamMode="t")
  - lamMode: "r" (padrão) ou "t"
  - mu: taxa de atendimento por servidor μ (se muMode="r") ou tempo médio de atendimento 1/μ (se muMode="t")
  - muMode: "r" (padrão) ou "t"
  - s: número de servidores (inteiro >= 1) — usado em mms, mmsk, mmsn e prio (exceto spt)
  - K: capacidade máxima do sistema (em atendimento + fila) — só em "mmsk"
  - N: tamanho da população finita — só em "mmsn"
  - nn: inteiro n para consultar P(n), P(≤n), P(>n) — opcional (padrão "3")
  - tt: tempo t para P(W>t) e P(Wq>t) — opcional, só em "mms" (na mesma unidade de tempo!)
  - cw: custo por unidade de tempo por cliente no sistema — opcional
  - cs: custo por unidade de tempo por servidor ocupado — opcional
  - ch: duração do período para custo total — opcional (padrão "1")
- Exclusivos de model = "mg1":
  - dist: "e" (Exponencial), "d" (Constante/Determinístico, σ=0), "k" (Erlang-k), "g" (Geral com σ conhecido)
  - ek: parâmetro k da Erlang (se dist="k")
  - sg: desvio-padrão σ do tempo de atendimento na mesma unidade de tempo (se dist="g")
- Exclusivos de model = "prio":
  - pk: "pre" (com interrupção / preemptivo), "np" (sem interrupção / não-preemptivo), "spt" (tempos distintos por classe, s=1)
  - nc: quantidade de classes (1 a 10, string)
  - cls: objeto com chaves por índice i = 0, 1, ..., nc-1:
    - "l0", "l1", ...: taxa de chegada λ_k da classe k
    - Se pk="spt": "e0", "e1", ... (tempo médio de serviço E[S_k]) e "v0", "v1", ... (variância Var[S_k] = σ_k²)

B) target = "tool" (Ferramentas extras — use quando o enunciado pedir problema inverso, Lei de Little, nº mínimo de servidores s, tabela de frequências ou probabilidade de Poisson):
- tool = "inv" (Problema inverso: achar λ, μ ou outra métrica a partir de 2 grandezas):
  - iM: "mms" | "md1" | "mek"
  - iS: servidores s (se iM="mms"), iK: k de Erlang (se iM="mek")
  - iD: "none" | "rho" | "Lq" | "L" | "P0" | "Pgt" (P(n>r), só mms)
  - iDv: valor da grandeza adimensional, iR: valor de r (se iD="Pgt")
  - iT: "lam" | "mu" | "Wq" | "W", iTv: valor
  - iT2: "none" | "lam" | "mu" | "Wq" | "W", iTv2: valor
- tool = "lit" (Lei de Little):
  - lLam: λ, lMu: μ, lK: "Wq" | "W" | "Lq" | "L", lV: valor conhecido
- tool = "smin" (Número mínimo de servidores s em M/M/s para cumprir metas):
  - mLam: λ, mMu: μ
  - Metas opcionais (deixe "" se não exigida): gLq (Lq ≤), gL (L ≤), gWq (Wq ≤), gW (W ≤), mT + gPt (P(Wq > t) ≤), mM + gPf (P(fila ≤ m) ≥)
- tool = "freq" (Tabela de frequências observadas):
  - fTxt: linhas no formato "valor frequencia" separadas por \\n
  - fRho: ρ opcional, fS: servidores s
- tool = "poi" (Distribuição de Poisson):
  - pM: média no intervalo (λ·t ou μ·t), pX: valor inteiro x

FORMATO EXATO DA RESPOSTA JSON:
{
  "target": "model" | "tool" | "none",
  "model": "mms",
  "tool": "inv",
  "unit": "hora",
  "fields": { ... },
  "explanation": "Resumo bem curto em português (1 a 2 frases): modelo escolhido e conversões. Se não for um exercício de filas, use target='none' e responda brevemente aqui."
}`

/**
 * Converte um File/Blob de imagem em { mimeType, data } (base64 sem prefixo data:).
 */
export function fileToInlineData(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = String(reader.result || '')
      const comma = result.indexOf(',')
      if (comma === -1) {
        reject(new Error('Não foi possível ler a imagem.'))
        return
      }
      resolve({
        mimeType: file.type || 'image/png',
        data: result.slice(comma + 1),
      })
    }
    reader.onerror = () => reject(new Error('Erro ao ler o arquivo de imagem.'))
    reader.readAsDataURL(file)
  })
}

let serverKeyPromise = null

/**
 * Verifica se o endpoint /api/gemini (Vercel Function) está ativo com GEMINI_API_KEY.
 */
export function hasServerApiKey() {
  if (!serverKeyPromise) {
    serverKeyPromise = fetch('/api/gemini')
      .then((r) => (r.ok ? r.json() : { configured: false }))
      .then((d) => Boolean(d?.configured))
      .catch(() => false)
  }
  return serverKeyPromise
}

/**
 * Envia texto e/ou imagem ao Gemini (via /api/gemini na Vercel ou direto com
 * chave local BYOK) e retorna o JSON estruturado para preencher a calculadora.
 */
export async function solveWithGemini({ apiKey, prompt, imageData, model = DEFAULT_MODEL }) {
  if (!prompt?.trim() && !imageData) {
    throw new Error('Escreva um enunciado ou cole uma imagem do exercício.')
  }

  const key = (apiKey || '').trim()
  const useServer = !key && (await hasServerApiKey())

  if (useServer) {
    let res
    try {
      res = await fetch('/api/gemini', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, imageData, model }),
      })
    } catch {
      throw new Error('Falha de conexão com o servidor.')
    }
    const data = await res.json().catch(() => null)
    if (!res.ok) {
      throw new Error(data?.error || `Erro ao consultar IA (HTTP ${res.status}).`)
    }
    return data
  }

  if (!key) throw new Error('Informe sua chave da API do Gemini antes de enviar.')

  const parts = []
  if (prompt?.trim()) {
    parts.push({ text: prompt.trim() })
  } else {
    parts.push({
      text: 'Leia o exercício de Teoria das Filas na imagem e preencha os parâmetros correspondentes.',
    })
  }
  if (imageData) {
    parts.push({
      inlineData: {
        mimeType: imageData.mimeType,
        data: imageData.data,
      },
    })
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model,
  )}:generateContent?key=${encodeURIComponent(key)}`

  let res
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      }),
    })
  } catch {
    throw new Error('Falha de conexão com a API do Gemini. Verifique sua internet.')
  }

  const payload = await res.json().catch(() => null)
  if (!res.ok) {
    const apiMsg = payload?.error?.message || ''
    if (res.status === 400 && /api key/i.test(apiMsg)) {
      throw new Error('Chave da API inválida. Verifique a chave colada do Google AI Studio.')
    }
    if (res.status === 403) {
      throw new Error('Acesso negado pela API do Gemini. Confira permissões da sua chave.')
    }
    if (res.status === 429) {
      throw new Error('Limite de requisições atingido (cota gratuita). Aguarde alguns segundos.')
    }
    throw new Error(apiMsg || `Erro da API do Gemini (HTTP ${res.status}).`)
  }

  const rawText = payload?.candidates?.[0]?.content?.parts
    ?.map((p) => p.text || '')
    .join('')
    .trim()

  if (!rawText) {
    throw new Error('O Gemini não retornou conteúdo. Tente reformular ou enviar uma imagem mais nítida.')
  }

  // Remove cercas markdown caso o modelo envolva o JSON mesmo com responseMimeType
  const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  let parsed
  try {
    parsed = JSON.parse(cleaned)
  } catch {
    throw new Error('A resposta da IA não veio em formato JSON válido. Tente novamente.')
  }

  if (parsed.target !== 'model' && parsed.target !== 'tool' && parsed.target !== 'none') {
    throw new Error('Resposta inesperada da IA. Tente novamente.')
  }

  return parsed
}
