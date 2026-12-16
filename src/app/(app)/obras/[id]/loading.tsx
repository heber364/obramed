export default function CarregandoObra() {
  return (
    <main aria-busy="true">
      <header className="cabecalho-tela">
        <h1 className="so-leitor">Carregando a obra</h1>
        <span className="esqueleto esqueleto--numero" />
      </header>
      <div className="pilha">
        <p role="status">Carregando a obra…</p>
        {['Avanço da obra', 'Total gasto', 'Saldo'].map((nome) => (
          <div key={nome} className="card card--esqueleto" aria-hidden="true">
            <span className="esqueleto esqueleto--rotulo" />
            <span className="esqueleto esqueleto--numero" />
            <span className="esqueleto esqueleto--rotulo" />
          </div>
        ))}
      </div>
    </main>
  );
}
