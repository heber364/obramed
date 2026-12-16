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
