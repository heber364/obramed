import { ownerPage } from '@/i18n/pt-BR/owner-link';

const T = ownerPage.invalid;

// A single screen for an expired, revoked, wrong or archived-project link (issue 15).
// It does not say the reason and shows no project or company name. HTTP 404.

export default function DeadLink() {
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
