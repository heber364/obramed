// Black sign with the OBRAMED brand at the top of login and sign-up (issue 67).
// The brand is text in a <p>, not an image or a heading: the screen's h1 is still
// "Entrar" or "Criar conta".
import { auth } from '@/i18n/pt-BR/auth';

const T = auth.brand;

export function ProjectSign({ compact: compact = false }: { compact?: boolean }) {
  return (
    <header className={compact ? 'placa placa--compacta' : 'placa'}>
      <span className="faixa-zebrada" aria-hidden="true" />
      <div className="placa__conteudo">
        <p className="placa__marca">
          <span className="placa__quadrado" aria-hidden="true" />
          {T.name}
        </p>
        <div className="placa__frases">
          <p className="placa__chamada">{T.tagline}</p>
          {!compact && <p className="placa__texto">{T.description}</p>}
        </div>
      </div>
    </header>
  );
}
