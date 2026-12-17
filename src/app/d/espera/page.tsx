import { IconeAlerta } from '@/app/icones';

// Muitas visitas do mesmo IP (#15). O src/proxy.ts mostra esta tela com
// HTTP 429 no próprio endereço do link, então "Tentar de novo" recarrega.

export const dynamic = 'force-dynamic';

export default function MuitasVisitas() {
  return (
    <main className="pagina-publica__conteudo pilha">
      <h1 className="so-leitor">Muitas visitas</h1>
      <div className="aviso aviso--alerta" role="alert">
        <IconeAlerta />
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
