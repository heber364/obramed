export default function CarregandoFinanceiro() {
  return (
    <main aria-busy="true">
      <header className="cabecalho-tela">
        <h1>Financeiro</h1>
      </header>
      <div className="pilha">
        <p className="so-leitor" role="status">
          Carregando lançamentos…
        </p>
        <div className="totais-mes" aria-hidden="true">
          {[1, 2, 3].map((n) => (
            <div key={n} className="totais-mes__item">
              <span className="esqueleto esqueleto--rotulo" />
              <span className="esqueleto esqueleto--linha" />
            </div>
          ))}
        </div>
        <ul className="lista lista--colada" aria-hidden="true">
          {[1, 2, 3, 4, 5].map((n) => (
            <li key={n} className="lancamento">
              <span className="esqueleto esqueleto--linha" />
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
