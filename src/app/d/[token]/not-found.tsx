import { ownerPage } from '@/i18n/pt-BR/owner-link';

const T = ownerPage.invalid;

// Uma tela só para link vencido, revogado, errado ou de obra arquivada (#15).
// Não diz o motivo e não mostra nome de obra nem empresa. HTTP 404.

export default function LinkQueNaoAbre() {
  return (
    <main className="pagina-publica__conteudo">
      <section className="link-invalido">
        <span className="link-invalido__listras" aria-hidden="true" />
        <h1>{T.title}</h1>
        <p>{T.hint}</p>
        <p>
          <strong>{T.ask}</strong> {T.askAfter}
        </p>
      </section>
    </main>
  );
}
