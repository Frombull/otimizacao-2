/* Envia o enunciado (texto e/ou imagem) para /api/ai, que consulta a OpenAI. */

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

export async function solveWithAi({ prompt, imageData, password, mode, reference }) {
  if (!prompt?.trim() && !imageData) {
    throw new Error('Escreva um enunciado ou cole uma imagem do exercício.')
  }

  let res
  try {
    res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, imageData, password, mode, reference }),
    })
  } catch {
    throw new Error('Falha de conexão com o servidor.')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok || !data) {
    throw new Error(data?.error || `Erro ao consultar IA (HTTP ${res.status}).`)
  }
  return data
}
