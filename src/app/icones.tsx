// Ícones de traço, desenhados no estilo da identidade (docs/design.md): 24 px,
// traço grosso, cantos retos, cor herdada do texto. Sem biblioteca nova.
// Ícone ao lado de texto é decorativo (aria-hidden); botão só com ícone leva
// aria-label no próprio botão.

function Svg({ children }: { children: React.ReactNode }) {
  return (
    <svg className="icone" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

export function IconeVoltar() {
  return (
    <Svg>
      <path d="M15 5 8 12l7 7" />
    </Svg>
  );
}

export function IconeDados() {
  return (
    <Svg>
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <path d="M14 4v6h4V4zM8 14v6h4v-6z" />
    </Svg>
  );
}

export function IconeOk() {
  return (
    <Svg>
      <path d="M4 12.5 9.5 18 20 6" />
    </Svg>
  );
}

export function IconeAlerta() {
  return (
    <Svg>
      <path d="M12 3 2 21h20zM12 10v5M12 17.5v.5" />
    </Svg>
  );
}

export function IconeErro() {
  return (
    <Svg>
      <path d="M3 3h18v18H3zM8 8l8 8M16 8l-8 8" />
    </Svg>
  );
}

// ---------- Feature 2: receitas e despesas ----------

export function IconeFechar() {
  return (
    <Svg>
      <path d="M5 5l14 14M19 5 5 19" />
    </Svg>
  );
}

export function IconeAvancar() {
  return (
    <Svg>
      <path d="M9 5l7 7-7 7" />
    </Svg>
  );
}

export function IconeInicio() {
  return (
    <Svg>
      <path d="M3 11 12 4l9 7M6 9v11h12V9M10 20v-6h4v6" />
    </Svg>
  );
}

export function IconeDinheiro() {
  return (
    <Svg>
      <path d="M3 6h18v12H3zM7 12h.5M16.5 12h.5" />
      <path d="M12 9v6M10 10.5h3.5M10.5 13.5H14" />
    </Svg>
  );
}

/** Folha com linhas: o relatório em PDF. */
export function IconeRelatorio() {
  return (
    <Svg>
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M14 3v5h5M9 12h7M9 15h7M9 18h4" />
    </Svg>
  );
}

export function IconeMais() {
  return (
    <Svg>
      <path d="M12 4v16M4 12h16" />
    </Svg>
  );
}

export function IconeApagar() {
  return (
    <Svg>
      <path d="M8 5h13v14H8l-6-7zM11 9l6 6M17 9l-6 6" />
    </Svg>
  );
}

export function IconeCalendario() {
  return (
    <Svg>
      <path d="M3 5h18v16H3zM3 10h18M8 2v5M16 2v5" />
    </Svg>
  );
}

export function IconeMaterial() {
  return (
    <Svg>
      <path d="M3 8h8v5H3zM13 8h8v5h-8zM8 13h8v5H8zM3 18h3M18 18h3" />
    </Svg>
  );
}

export function IconeMaoDeObra() {
  return (
    <Svg>
      <path d="M4 16a8 8 0 0 1 16 0M2 16h20v3H2zM10 8V5h4v3" />
    </Svg>
  );
}

export function IconeProjeto() {
  return (
    <Svg>
      <path d="M5 3h10l4 4v14H5zM15 3v4h4M8 12h8M8 16h8" />
    </Svg>
  );
}

export function IconeEquipamento() {
  return (
    <Svg>
      <path d="M14 4a4 4 0 0 0 5 5l-9 9-3 1 1-3 9-9" />
      <path d="M3 21l4-4" />
    </Svg>
  );
}

export function IconeOutros() {
  return (
    <Svg>
      <path d="M5 11h2v2H5zM11 11h2v2h-2zM17 11h2v2h-2z" />
    </Svg>
  );
}

export function IconeCaixa() {
  return (
    <Svg>
      <path d="M3 9 12 4l9 5M4 9h16M6 9v8M10 9v8M14 9v8M18 9v8M3 20h18" />
    </Svg>
  );
}

export function IconeCarteira() {
  return (
    <Svg>
      <path d="M3 6h15v3M3 6v14h18V9H3M16 14h2" />
    </Svg>
  );
}

export function IconeAvanco() {
  return (
    <Svg>
      <path d="M3 20h18M5 20v-5h3v5M10.5 20V10h3v10M16 20V5h3v15" />
    </Svg>
  );
}

export function IconeEditar() {
  return (
    <Svg>
      <path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" />
    </Svg>
  );
}

export function IconeHistorico() {
  return (
    <Svg>
      <path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4M12 8v4l3 2" />
    </Svg>
  );
}

export function IconeLixeira() {
  return (
    <Svg>
      <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />
    </Svg>
  );
}

export function IconeSubir() {
  return (
    <Svg>
      <path d="M6 15l6-6 6 6" />
    </Svg>
  );
}

export function IconeDescer() {
  return (
    <Svg>
      <path d="M6 9l6 6 6-6" />
    </Svg>
  );
}

export function IconeDiario() {
  return (
    <Svg>
      <path d="M5 3h12l2 2v16H5zM9 8h6M9 12h6M9 16h3" />
    </Svg>
  );
}

export function IconeSol() {
  return (
    <Svg>
      <path d="M8 8h8v8H8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" />
    </Svg>
  );
}

export function IconeNublado() {
  return (
    <Svg>
      <path d="M6 18h12a3 3 0 0 0 0-6h-1a5 5 0 0 0-9.6-1.5A4 4 0 0 0 6 18z" />
    </Svg>
  );
}

export function IconeChuva() {
  return (
    <Svg>
      <path d="M6 14h12a3 3 0 0 0 0-6h-1a5 5 0 0 0-9.6-1.5A4 4 0 0 0 6 14zM9 17l-1 3M15 17l-1 3" />
    </Svg>
  );
}

export function IconeChuvaForte() {
  return (
    <Svg>
      <path d="M6 13h12a3 3 0 0 0 0-6h-1a5 5 0 0 0-9.6-1.5A4 4 0 0 0 6 13zM8 16l-2 5M12 16l-2 5M16 16l-2 5" />
    </Svg>
  );
}

export function IconeEquipe() {
  return (
    <Svg>
      <path d="M6 7h5v5H6zM14 8h4v4h-4zM3 20v-3l3-2h5l3 2v3M15 15h3l3 2v3" />
    </Svg>
  );
}

export function IconeMenos() {
  return (
    <Svg>
      <path d="M5 12h14" />
    </Svg>
  );
}

export function IconeCamera() {
  return (
    <Svg>
      <path d="M3 7h4l2-3h6l2 3h4v13H3zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z" />
    </Svg>
  );
}

export function IconeGaleria() {
  return (
    <Svg>
      <path d="M3 4h18v16H3zM3 16l5-5 4 4 3-3 6 6M15 8h2" />
    </Svg>
  );
}

export function IconeCadeado() {
  return (
    <Svg>
      <path d="M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4M12 15v2" />
    </Svg>
  );
}

/** Ajustes da obra (página 16 do canvas): duas linhas com um botão redondo em cada. */
export function IconeAjustes() {
  return (
    <Svg>
      <path d="M3 8h9.5M17.5 8H21M3 16h3.5M11.5 16H21" />
      <circle cx="15" cy="8" r="2.5" />
      <circle cx="9" cy="16" r="2.5" />
    </Svg>
  );
}

export function IconeCompartilhar() {
  return (
    <Svg>
      <path d="M18 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM6 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM18 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM8.6 10.6l6.8-3.7M8.6 13.4l6.8 3.7" />
    </Svg>
  );
}

export function IconeRelogio() {
  return (
    <Svg>
      <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2" />
    </Svg>
  );
}

export function IconeSair() {
  return (
    <Svg>
      <path d="M10 4H4v16h6M14 8l4 4-4 4M18 12H9" />
    </Svg>
  );
}

// ---------- Login e cadastro (#67) ----------

export function IconeOlho() {
  return (
    <Svg>
      <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
      <path d="M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" />
    </Svg>
  );
}

export function IconeEstrela() {
  return (
    <Svg>
      <path d="m12 3 2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 17l-5.6 3 1.3-6.2L3 9.5l6.3-.7z" />
    </Svg>
  );
}

export function IconeInfo() {
  return (
    <Svg>
      <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5v.5" />
    </Svg>
  );
}
