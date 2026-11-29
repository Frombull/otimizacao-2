/* Vercel Function: proxy para a API da OpenAI.
   A chave fica só no servidor (variável de ambiente OPENAI_API_KEY na Vercel).
   Só responde a quem enviar a senha definida em APP_PASSWORD. */

const DEFAULT_MODEL = 'gpt-6.2-sol'

const SYSTEM_PROMPT = `Você é um especialista em Pesquisa Operacional / Teoria das Filas (disciplina P108 - Otimização II).
Sua tarefa é ler um enunciado (texto e/ou imagem), identificar qual modelo ou ferramenta da calculadora resolve o exercício e devolver APENAS um JSON válido com os campos exatos da calculadora.

REGRAS CRÍTICAS:
1. Converta TODAS as taxas, tempos, desvios-padrão e durações para a MESMA unidade de tempo (ex: tudo em horas, ou tudo em minutos). Informe essa unidade em "unit".
2. Use ponto decimal nos números (ex: "0.25", "4.5"). Todos os valores em "fields" devem ser strings (exceto "cls", que é um objeto de strings).
3. Só preencha campos relevantes ao problema. Deixe de fora campos opcionais que o enunciado não pediu (ex: custos cw/cs/ch se não houver custos).
4. NÃO invente dados ausentes. Se faltar dado essencial, explique em "explanation" o que faltou.
   EXCEÇÃO: se faltar apenas o número de servidores "s", use s="1", preencha todos os outros campos normalmente e avise em "explanation" que s=1 foi assumido e deve ser alterado se o exercício ou a aula usar outro valor.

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
  - tt: tempo t para P(W>t), tempo no sistema — opcional, só em "mms" (na mesma unidade de tempo!)
  - tq: tempo t para P(Wq>t), espera na fila — opcional, só em "mms" (na mesma unidade de tempo!)
  - cw: custo por unidade de tempo por cliente no sistema — opcional
  - cs: custo por unidade de tempo por servidor ocupado — opcional
  - ch: duração do período para custo total — opcional (padrão "1")
- Exclusivos de model = "mg1":
  - dist: "e" (Exponencial), "d" (Constante/Determinístico, σ=0), "k" (Erlang-k), "g" (Geral com σ conhecido)
  - ek: parâmetro k da Erlang (se dist="k")
  - sg: desvio-padrão σ do tempo de atendimento na mesma unidade de tempo (se dist="g")
- Exclusivos de model = "prio":
  - pk: "pre" (com interrupção / preemptivo), "non" (sem interrupção / não-preemptivo), "spt" (tempos distintos por classe, s=1)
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

const SOLVE_PROMPT = `Você é um professor de Teoria das Filas (disciplina P108 - Otimização II). Resolva o exercício por completo, em português.
- Responda TODOS os itens pedidos, mostrando fórmula, substituição dos valores e resultado, e termine com um resumo das respostas.
- Faça as contas com cuidado, com 4 ou 5 casas decimais.
- Se faltar um dado (ex.: número de servidores), diga claramente o que assumiu. Se o texto sugerir mais de um valor, mostre o resultado para cada um.
- Em prioridades com mu igual para as classes, o material da disciplina calcula L_k = (λ1+...+λk)·W_k e Lq_k = (λ1+...+λk)·Wq_k. Apresente esses valores e também, em uma linha à parte, os da Lei de Little só da classe (λk·W_k e λk·Wq_k).
- Se houver "Valores da calculadora", use-os para conferir suas contas, desde que tenham sido calculados com os mesmos dados do enunciado. Se divergirem, refaça a conta e avise.
- Escreva em texto simples: sem Markdown, sem LaTeX, sem tabelas.`

const error = (message, status) => Response.json({ error: message }, { status })

export async function POST(request) {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) return error('OPENAI_API_KEY não configurada na Vercel.', 500)

  const appPassword = process.env.APP_PASSWORD
  if (!appPassword) return error('APP_PASSWORD não configurada na Vercel.', 500)

  const body = await request.json().catch(() => null)
  const { prompt, imageData, password, mode, reference } = body || {}
  const solving = mode === 'solve'
  if (password !== appPassword) return error('Senha incorreta.', 401)
  if (!prompt?.trim() && !imageData) {
    return error('Escreva um enunciado ou cole uma imagem do exercício.', 400)
  }

  const content = [
    {
      type: 'input_text',
      text: `${prompt?.trim() || 'Leia o exercício de Teoria das Filas na imagem.'}${
        solving
          ? reference ? `\n\nValores da calculadora:\n${reference}` : ''
          : '\n\nResponda em JSON.'
      }`,
    },
  ]
  if (imageData?.data && imageData?.mimeType) {
    content.push({
      type: 'input_image',
      image_url: `data:${imageData.mimeType};base64,${imageData.data}`,
    })
  }

  try {
    const res = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || DEFAULT_MODEL,
        instructions: solving ? SOLVE_PROMPT : SYSTEM_PROMPT,
        input: [{ role: 'user', content }],
        ...(solving ? {} : { text: { format: { type: 'json_object' } } }),
      }),
    })

    const payload = await res.json().catch(() => null)
    if (!res.ok) {
      const message = payload?.error?.message || `Erro da API da OpenAI (HTTP ${res.status}).`
      console.error('OpenAI API error:', res.status, message)
      return error(message, res.status)
    }

    const text = payload?.output
      ?.flatMap((item) => item.content || [])
      .filter((part) => part.type === 'output_text')
      .map((part) => part.text)
      .join('')
    if (!text) return error('A IA não retornou conteúdo. Tente novamente.', 502)

    if (solving) return Response.json({ answer: text })

    const parsed = JSON.parse(text)
    if (!['model', 'tool', 'none'].includes(parsed.target)) {
      return error('Resposta inesperada da IA.', 502)
    }
    return Response.json(parsed)
  } catch (err) {
    console.error('OpenAI proxy failure:', err)
    return error('Falha ao consultar a API da OpenAI.', 502)
  }
}
