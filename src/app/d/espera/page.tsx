import { AlertIcon } from '@/app/icons';

// Too many visits from the same IP (issue 15). src/proxy.ts shows this screen with
// HTTP 429 at the link's own address, so "Try again" reloads.

export const dynamic = 'force-dynamic';

export default function ManyVisits() {
  return (
    <main className="pagina-publica__conteudo pilha">
      <h1 className="so-leitor">Muitas visitas</h1>
      <div className="aviso aviso--alerta" role="alert">
        <AlertIcon />
        <div>
          <p className="aviso__titulo">Muitas visitas em pouco tempo</p>
          <p>Por segurança, a página espera um pouco. Tente de novo em 1 minuto.</p>
        </div>
      </div>
      <a className="botao" href="">
        Tentar de novo
      </a>
    </main>
  );
}
