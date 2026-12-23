// Placa preta com a marca OBRAMED no topo do login e do cadastro (issue #67).
// A marca é texto num <p>, não imagem e não título: o h1 da tela continua
// sendo "Entrar" ou "Criar conta".
import { auth } from '@/i18n/pt-BR/auth';

const T = auth.brand;

export function PlacaDeObra({ compacta = false }: { compacta?: boolean }) {
  return (
    <header className={compacta ? 'placa placa--compacta' : 'placa'}>
      <span className="faixa-zebrada" aria-hidden="true" />
      <div className="placa__conteudo">
        <p className="placa__marca">
          <span className="placa__quadrado" aria-hidden="true" />
          {T.name}
        </p>
        <div className="placa__frases">
          <p className="placa__chamada">{T.tagline}</p>
          {!compacta && <p className="placa__texto">{T.description}</p>}
        </div>
      </div>
    </header>
  );
}
