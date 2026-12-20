# Identidade visual do OBRAMED: Sinalização

Escolhida pelo Héber em 16/12/2026 entre três direções. O app fala a língua da
placa de obra: amarelo de segurança só no que se toca, tinta escura e quente no resto,
bordas grossas que mostram onde tocar e letra condensada e forte para ler no
sol. A ideia é fugir da cara de app genérico (gradiente roxo, cards iguais,
sombra borrada, ícone de emoji).

Os valores ficam em `src/app/tokens.css` e os componentes em
`src/app/componentes.css`. No código, use sempre `var(--nome)`; o teste
`tests/unit/tokens.test.ts` falha com cor solta e confere o contraste.

## Cores

- `--cor-primaria` `#FFC20E`: fundo do botão principal, item ativo, barra de progresso.
- `--cor-texto-sobre-primaria` `#32302C`: texto em cima do amarelo (8,1:1).
- `--cor-primaria-pressionada` `#E6AB00`: botão amarelo enquanto o dedo está em cima.
- `--cor-destaque-suave` `#FFF1C2`: item marcado, toque em card, aviso leve.
- `--cor-tinta` `#32302C`: cabeçalho da tela, barra inferior, bordas fortes. Tom quente
  desde 20/12/2026 (era `#161616`), no lugar do preto puro.
- `--cor-texto-sobre-tinta` `#F4F2ED`: texto em cima da tinta (11,8:1).
- `--cor-texto` `#32302C`: texto normal (11,8:1 no fundo).
- `--cor-texto-suave` `#4A4843`: rótulo, ajuda, data (8,2:1 no fundo).
- `--cor-fundo` `#F4F2ED`: fundo da tela, off-white quente que cansa menos que o branco.
- `--cor-superficie` `#FFFFFF`: card e campo.
- `--cor-borda` `#6B6862`: borda de campo (5,0:1; o mínimo para controle é 3:1).
- `--cor-borda-forte` `#32302C`: borda de botão e card.
- `--cor-sucesso` `#1E7A3C`: entrada de dinheiro, "pago", salvo (4,8:1).
- `--cor-alerta` `#A8480A`: vence logo, orçamento perto do limite (5,2:1).
- `--cor-erro` `#C4161C`: erro de campo, atraso, apagar (5,4:1).

Regras:

- **Amarelo nunca é texto** nem ícone sobre fundo claro (contraste 1,6:1). Ele é
  sempre fundo, com tinta por cima. Sobre a tinta, o amarelo pode ser texto.
- **Uma ação amarela por tela.** O amarelo aponta o que fazer agora (salvar,
  lançar, enviar). Ações secundárias usam `.botao--secundario`.
- **Cor nunca sozinha.** Erro tem texto; entrada e saída de dinheiro levam `+` e
  `−`; situação leva palavra (`PAGO`, `ATRASADO`). Daltônico e sol forte leem igual.
- Sem gradiente, sem transparência sobre foto, sem sombra borrada.

## Tipografia

- **Barlow** (400, 600, 700) no texto. Lê bem pequeno, tem acentos do português.
- **Barlow Semi Condensed** (700, 800) em título, botão, rótulo de card e número
  grande. Sempre em MAIÚSCULAS nesses lugares (`text-transform`, não no texto).
- Carregadas por `next/font` em `src/app/layout.tsx`, servidas pelo próprio app.

- `--fonte-tamanho-pequeno` 14 px: ajuda, data, etiqueta.
- `--fonte-tamanho-base` 17 px: texto e campos.
- `--fonte-tamanho-grande` 20 px: botão, subtítulo.
- `--fonte-tamanho-titulo` 30 px: título da tela.
- `--fonte-tamanho-numero` 44 px: saldo, % da obra.

Números de dinheiro usam `font-variant-numeric: tabular-nums` (já está em
`.card__numero`, `.lancamento__valor` e `.campo__entrada--valor`).

## Forma

- Raio pequeno: `--raio-medio` 4 px, `--raio-pequeno` 2 px. Nada de pílula.
- O que flutua sobre a tela (barra flutuante, folha que sobe, botão flutuante) usa
  `--raio-flutuante` 8 px. O resto continua quase quadrado, como placa.
- Borda de 2 px (`--borda-grossa`) em botão, campo e card; 3 px no campo com erro.
- Sombra dura, sem desfoque (`--sombra-media: 0 3px 0` tinta). Ao tocar, a
  sombra some e o elemento desce 2 px: parece um botão de verdade sendo apertado.
- Espaços em múltiplos de 4 px: `--espaco-1` (4) até `--espaco-8` (32).

## Toque e acessibilidade

- Alvo mínimo 48 px (`--alvo-de-toque`); botão principal 56 px (`--alvo-principal`).
- Foco do teclado: contorno de 3 px em tinta, afastado 2 px. Não remova.
- Contraste AA mínimo, conferido no teste. Par novo de cor entra no teste.
- `prefers-reduced-motion` desliga o movimento do toque.

## Componentes e estados

- `.botao`: normal, `:active` (pressionado), `:disabled` (tracejado e cinza),
  `aria-busy="true"` (salvando) e foco.
- `.botao--secundario`: branco com borda tinta; tocado fica `--cor-destaque-suave`.
- `.botao--perigo`: contorno e texto vermelhos, para apagar ou cancelar.
- `.campo` com `__rotulo`, `__entrada`, `__ajuda` e `__erro`: normal, foco (borda
  tinta), `:disabled` e `aria-invalid="true"` (borda 3 px vermelha e texto em
  `.campo__erro`).
- `.card`, `a.card` e `.card--destaque`: normal, tocado (quando é link) e destaque
  em tinta para o saldo.
- `.lancamento`: `__valor--entrada` (verde com `+`) e `__valor--saida` (tinta com `−`).
- `.aviso--sucesso`, `.aviso--alerta`, `.aviso--erro`: barra lateral grossa e ícone
  na cor, texto em tinta.
- `.etiqueta--sucesso`, `.etiqueta--alerta`, `.etiqueta--erro`: palavra curta em
  maiúsculas com contorno.
- `.cabecalho-tela`: fundo tinta, filete amarelo embaixo, subtítulo em amarelo.
- `.barra-inferior`: barra flutuante, fundo tinta, afastada das bordas e acima da
  área segura, cantos de `--raio-flutuante`. Cinco itens: Início, Financeiro, o
  Lançar amarelo no centro (sobe acima da barra), Diário e Avanço. O item atual
  tem `aria-current="page"`, em amarelo com filete embaixo. Some com o teclado
  aberto (`html[data-teclado='aberto']`). Como o Lançar está na barra, as telas da
  obra não repetem um botão Lançar embaixo; o botão que sobra acima da barra é
  branco (`.botao--secundario`).
- `.progresso`: trilho branco com borda, barra amarela.
- `.folha`: folha que sobe do rodapé (`<dialog>` modal), cantos de cima com
  `--raio-flutuante`. A `.folha--lancar` leva o Lançar e a edição de um
  lançamento na própria tela: rota interceptada em `obras/[id]/@folha`, com
  pegador para arrastar, ✕, Esc e toque no fundo para fechar, e o
  `.aviso-de-descarte` ("Descartar este lançamento?") quando há mudança. No
  passo do valor fica `.folha--alta`, quase até o topo, e sobe com o teclado
  (`--teclado-altura`).
- `.placa` (e `.placa--compacta`): placa preta do login e do cadastro, com a
  `.faixa-zebrada` de 12 px no topo, a marca OBRAMED em texto (`.placa__marca`)
  e as frases. A faixa zebrada fica só nessa faixa fina.
- `.campo-senha`: campo de senha com o botão Mostrar/Ocultar (`aria-pressed`)
  dentro dele, na altura toda do campo.
- `.icone`: 24 px, traço 2,5, cantos retos, herda a cor do texto.

Exemplo de campo com erro:

```
<label className="campo">
  <span className="campo__rotulo">Valor</span>
  <input
    className="campo__entrada campo__entrada--valor"
    inputMode="decimal"
    aria-invalid="true"
    aria-describedby="valor-erro"
  />
  <span id="valor-erro" className="campo__erro">Informe um valor maior que zero.</span>
</label>
```

Elementos puros (`button`, `input`, `h1`) já saem no estilo certo por
`globais.css`; as classes servem para variações e para links com cara de botão.

Ícones: use ícones de traço (por exemplo, lucide) com a classe `.icone`. Nada de
emoji na interface. Ícone sozinho sempre tem `aria-label`.

## Para o marketing (landing page)

- Mesma paleta e mesmas fontes (Barlow e Barlow Semi Condensed no Google Fonts).
- Título grande em Barlow Semi Condensed 800, maiúsculas, tinta sobre o fundo
  `#F4F2ED`, ou amarelo sobre tinta numa faixa escura.
- Um botão amarelo por dobra, igual ao do app: borda 2 px tinta, sombra dura.
- Faixa de "placa de obra": bloco tinta com filete amarelo de 4 px. Evite listras
  zebradas amarelo e preto em área grande, cansam a vista e parecem aviso de perigo.
- Fotos reais de canteiro (sem pessoas identificáveis sem autorização), sem
  filtro colorido por cima. Nada de ilustração 3D genérica ou gradiente.
- Prints do app só com dados de exemplo, nunca de cliente.

Referência visual das três direções e das telas de exemplo: página privada do
design (pedir o link ao designer).
