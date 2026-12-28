# OBRAMED visual identity: Signage

Chosen by Héber on 16/12/2026 from three directions. The app speaks the language
of the construction site sign: safety yellow only on what you touch, dark warm ink
on everything else, thick borders that show where to tap, and a strong condensed
typeface that reads in the sun. The idea is to avoid the look of a generic app
(purple gradient, identical cards, blurry shadow, emoji icon).

The values live in `src/app/tokens.css` and the components in
`src/app/components.css`. In code, always use `var(--name)`; the test
`tests/unit/tokens.test.ts` fails on a loose color and checks the contrast.

## Colors

- `--cor-primaria` `#FFC20E`: background of the main button, active item, progress bar.
- `--cor-texto-sobre-primaria` `#32302C`: text on top of the yellow (8.1:1).
- `--cor-primaria-pressionada` `#E6AB00`: yellow button while the finger is on it.
- `--cor-destaque-suave` `#FFF1C2`: checked item, tap on a card, light notice.
- `--cor-tinta` `#32302C`: screen header, bottom bar, strong borders. Warm tone
  since 20/12/2026 (it was `#161616`), in place of pure black.
- `--cor-texto-sobre-tinta` `#F4F2ED`: text on top of the ink (11.8:1).
- `--cor-texto` `#32302C`: normal text (11.8:1 on the background).
- `--cor-texto-suave` `#4A4843`: label, help, date (8.2:1 on the background).
- `--cor-fundo` `#F4F2ED`: screen background, a warm off-white that tires the eyes less than white.
- `--cor-superficie` `#FFFFFF`: card and field.
- `--cor-borda` `#6B6862`: field border (5.0:1; the minimum for a control is 3:1).
- `--cor-borda-forte` `#32302C`: button and card border.
- `--cor-sucesso` `#1E7A3C`: money in, "pago" (paid), saved (4.8:1).
- `--cor-alerta` `#A8480A`: due soon, budget near the limit (5.2:1).
- `--cor-erro` `#C4161C`: field error, overdue, delete (5.4:1).

Rules:

- **Yellow is never text** or an icon on a light background (contrast 1.6:1). It is
  always a background, with ink on top. On the ink, yellow may be text.
- **One yellow action per screen.** Yellow points to what to do now (save,
  post, send). Secondary actions use `.botao--secundario`.
- **Color never alone.** An error has text; money in and out carry `+` and
  `−`; status carries a word (`PAGO`, `ATRASADO`). Color-blind users and strong sun read it the same.
- No gradient, no transparency over a photo, no blurry shadow.

## Typography

- **Barlow** (400, 600, 700) for body text. It reads well small and has Portuguese accents.
- **Barlow Semi Condensed** (700, 800) for titles, buttons, card labels and big
  numbers. Always in UPPERCASE in those places (`text-transform`, not in the text).
- Loaded by `next/font` in `src/app/layout.tsx`, served by the app itself.

- `--fonte-tamanho-pequeno` 14 px: help, date, tag.
- `--fonte-tamanho-base` 17 px: text and fields.
- `--fonte-tamanho-grande` 20 px: button, subtitle.
- `--fonte-tamanho-titulo` 30 px: screen title.
- `--fonte-tamanho-numero` 44 px: balance, % of the project.

Money numbers use `font-variant-numeric: tabular-nums` (already in
`.card__numero`, `.lancamento__valor` and `.campo__entrada--valor`).

## Shape

- Small radius: `--raio-medio` 4 px, `--raio-pequeno` 2 px. No pills.
- What floats over the screen (floating bar, sheet that slides up, floating button) uses
  `--raio-flutuante` 8 px. The rest stays almost square, like a sign.
- 2 px border (`--borda-grossa`) on button, field and card; 3 px on a field with an error.
- Hard shadow, no blur (`--sombra-media: 0 3px 0` ink). On tap, the
  shadow disappears and the element moves down 2 px: it looks like a real button being pressed.
- Spacing in multiples of 4 px: `--espaco-1` (4) up to `--espaco-8` (32).

## Touch and accessibility

- Minimum target 48 px (`--alvo-de-toque`); main button 56 px (`--alvo-principal`).
- Keyboard focus: 3 px outline in ink, offset 2 px. Do not remove it.
- Minimum AA contrast, checked in the test. A new color pair goes into the test.
- `prefers-reduced-motion` turns off the tap movement.

## Components and states

- `.botao`: normal, `:active` (pressed), `:disabled` (dashed and gray),
  `aria-busy="true"` (saving) and focus.
- `.botao--secundario`: white with an ink border; when tapped it becomes `--cor-destaque-suave`.
- `.botao--perigo`: red outline and text, for deleting or canceling.
- `.campo` with `__rotulo`, `__entrada`, `__ajuda` and `__erro`: normal, focus (ink
  border), `:disabled` and `aria-invalid="true"` (3 px red border and text in
  `.campo__erro`).
- `.card`, `a.card` and `.card--destaque`: normal, tapped (when it is a link) and a
  highlight in ink for the balance.
- `.lancamento`: `__valor--entrada` (green with `+`) and `__valor--saida` (ink with `−`).
- `.aviso--sucesso`, `.aviso--alerta`, `.aviso--erro`: thick side bar and icon
  in the color, text in ink.
- `.etiqueta--sucesso`, `.etiqueta--alerta`, `.etiqueta--erro`: short word in
  uppercase with an outline.
- `.cabecalho-tela`: ink background, yellow thin line below, subtitle in yellow.
- `.barra-inferior`: floating bar, ink background, set off from the edges and above the
  safe area, corners of `--raio-flutuante`. Five items: "Início", "Financeiro", the
  yellow "Lançar" in the center (rises above the bar), "Diário" and "Avanço". The current
  item has `aria-current="page"`, in yellow with a thin line below. It disappears when the keyboard is
  open (`html[data-teclado='aberto']`). Since "Lançar" is in the bar, the project
  screens do not repeat a "Lançar" button at the bottom; the button left above the bar is
  white (`.botao--secundario`).
- `.progresso`: white track with a border, yellow bar.
- `.folha`: sheet that slides up from the bottom (modal `<dialog>`), top corners with
  `--raio-flutuante`. The `.folha--lancar` holds "Lançar" and the editing of an
  entry on the same screen: intercepted route in `obras/[id]/@sheet`, with a
  handle to drag, ✕, Esc and a tap on the background to close, and the
  `.aviso-de-descarte` ("Descartar este lançamento?") when there is a change. On the
  amount step it is `.folha--alta`, almost to the top, and rises with the keyboard
  (`--teclado-altura`).
- `.placa` (and `.placa--compacta`): black sign of the login and sign-up, with the
  12 px `.faixa-zebrada` at the top, the OBRAMED brand in text (`.placa__marca`)
  and the phrases. The zebra stripe stays only in that thin strip.
- `.campo-senha`: password field with the "Mostrar"/"Ocultar" button (`aria-pressed`)
  inside it, the full height of the field.
- `.icone`: 24 px, 2.5 stroke, square corners, inherits the text color.

Example of a field with an error:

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

Plain elements (`button`, `input`, `h1`) already come out in the right style from
`globals.css`; the classes are for variations and for links that look like buttons.

Icons: use stroke icons (for example, lucide) with the `.icone` class. No
emoji in the interface. An icon alone always has `aria-label`.

## For marketing (landing page)

- Same palette and same fonts (Barlow and Barlow Semi Condensed on Google Fonts).
- Big title in Barlow Semi Condensed 800, uppercase, ink on the `#F4F2ED`
  background, or yellow on ink in a dark band.
- One yellow button per fold, like the app's: 2 px ink border, hard shadow.
- "Construction sign" band: ink block with a 4 px yellow line. Avoid
  yellow and black zebra stripes over a large area; they tire the eyes and look like a danger warning.
- Real photos of the job site (no identifiable people without permission), with no
  colored filter on top. No generic 3D illustration or gradient.
- App screenshots only with sample data, never from a customer.

Visual reference for the three directions and the sample screens: private design
page (ask the designer for the link).
