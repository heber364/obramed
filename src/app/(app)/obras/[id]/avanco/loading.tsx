export default function CarregandoAvanco() {
  return (
    <main aria-busy="true">
      <header className="cabecalho-tela">
        <h1>Avanço</h1>
      </header>
      <div className="pilha">
        <p className="so-leitor" role="status">
          Carregando o avanço…
        </p>
        <div className="card card--esqueleto" aria-hidden="true">
          <span className="esqueleto esqueleto--rotulo" />
          <span className="esqueleto esqueleto--numero" />
        </div>
        <ul className="etapas" aria-hidden="true">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <li key={n} className="etapas__item">
              <span className="esqueleto esqueleto--linha" />
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
