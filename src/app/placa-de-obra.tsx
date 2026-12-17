// Placa preta com a marca OBRAMED no topo do login e do cadastro (issue #67).
// A marca é texto num <p>, não imagem e não título: o h1 da tela continua
// sendo "Entrar" ou "Criar conta".
export function PlacaDeObra({ compacta = false }: { compacta?: boolean }) {
  return (
    <header className={compacta ? 'placa placa--compacta' : 'placa'}>
      <span className="faixa-zebrada" aria-hidden="true" />
      <div className="placa__conteudo">
        <p className="placa__marca">
          <span className="placa__quadrado" aria-hidden="true" />
          OBRAMED
        </p>
        <div className="placa__frases">
          <p className="placa__chamada">Sua obra no celular.</p>
          {!compacta && (
            <p className="placa__texto">Gastos, diário com fotos e avanço da obra, num lugar só.</p>
          )}
        </div>
      </div>
    </header>
  );
}
