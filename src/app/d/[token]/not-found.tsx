// Uma tela só para link vencido, revogado, errado ou de obra arquivada (#15).
// Não diz o motivo e não mostra nome de obra nem empresa. HTTP 404.

export default function LinkQueNaoAbre() {
  return (
    <main className="pagina-publica__conteudo">
      <section className="link-invalido">
        <span className="link-invalido__listras" aria-hidden="true" />
        <h1>Este link não abre mais</h1>
        <p>Ele pode ter vencido ou sido trocado por um novo.</p>
        <p>
          <strong>Peça um link novo a quem mandou.</strong> Ele chega em segundos.
        </p>
      </section>
    </main>
  );
}
