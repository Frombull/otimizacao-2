# Calculadora de Teoria das Filas (React + Vite)

## Estrutura
```
package.json        dependências e scripts (npm run build)
vite.config.js      base './' (caminhos relativos)
index.html          ponto de entrada
src/main.jsx        monta o React
src/App.jsx         interface
src/queueMath.js    todos os cálculos (M/M/s, M/M/s/K, M/M/s/N, M/G/1, prioridades, ferramentas)
src/styles.css      estilos (mesmos do HTML original)
src/assets/         logo
```

## Rodar / gerar o build
```
npm install
npm run dev      # desenvolvimento local
npm run build    # gera a pasta dist/
```

## Publicar na Hostinger
**Hospedagem compartilhada (hPanel > Gerenciador de Arquivos):** envie o *conteúdo*
da pasta `dist/` (ou o zip "publico" já pronto) para dentro de `public_html/`.
O `index.html` precisa ficar direto em `public_html/`, junto da pasta `assets/`.

**Plano com aplicações Node.js:** envie este projeto (sem `node_modules` e sem `dist`)
como zip ou via GitHub, escolha o preset Vite/React, comando de build `npm run build`
e diretório de saída `dist`.

## Publicar na Vercel (com IA)
1. Importe o repositório na Vercel (preset Vite).
2. Em Settings > Environment Variables, crie `OPENAI_API_KEY` e `APP_PASSWORD`, a senha pedida para usar a IA (opcional: `OPENAI_MODEL`).
3. Faça o deploy (ou redeploy, se a variável foi criada depois).

No site, segure Shift (fora de um campo de texto) e clique em "IA" no rodapé.
A IA precisa da função em `api/`, então não funciona em hospedagem só estática.
