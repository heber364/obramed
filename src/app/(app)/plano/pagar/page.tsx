import Link from 'next/link';
import { redirect } from 'next/navigation';
import { GatewayIndisponivel, type CobrancaNoGateway, type PixDaCobranca } from '@/dominio/cobranca';
import { dataNoTexto, PIX, precoNoTexto } from '@/dominio/regras/avisos-do-plano';
import { podeAbrirCheckout } from '@/dominio/regras/cobranca';
import { gatewayDeCobranca } from '@/infra/cobranca';
import { IconeCadeado } from '@/app/icones';
import { irParaOPagamento } from '../acoes';
import {
  AvisoDeErro,
  BarraDaCobranca,
  CabecalhoDaCobranca,
  carregarParaODono,
  lerErro,
} from '../telas-da-cobranca';
import { CodigoPix } from './codigo-pix';

const EM_ABERTO = new Set<CobrancaNoGateway['situacao']>(['pendente', 'atrasada']);

// Pagar agora (#79). Três casos:
// - Pix do mês em aberto: o QR code e o copia e cola, aqui no app;
// - cartão recusado: a fatura do Asaas, para pagar com outro cartão ou Pix;
// - fim do teste com Pix: a página de pagamento do Asaas (ele pede o CPF).
export default async function PaginaPagar({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { assinatura, cobranca } = await carregarParaODono();
  let erro = lerErro((await searchParams).erro);
  const gateway = gatewayDeCobranca();

  let pix: PixDaCobranca | null = null;
  if (cobranca.cobrancaPendenteId && gateway) {
    let fatura: string | null = null;
    try {
      const pendente = await gateway.buscarCobranca(cobranca.cobrancaPendenteId);
      if (pendente && !pendente.removida && EM_ABERTO.has(pendente.situacao)) {
        if (pendente.forma === 'pix') pix = await gateway.pixDaCobranca(pendente.id);
        else fatura = pendente.linkDaFatura;
      }
    } catch (e) {
      if (!(e instanceof GatewayIndisponivel)) throw e;
      erro = 'asaas';
    }
    if (fatura) redirect(fatura);
  }

  if (pix) {
    return (
      <main>
        <CabecalhoDaCobranca titulo={PIX.titulo} voltar="/plano" />
        <div className="pilha">
          <p>{PIX.texto}</p>
          {/* O QR code vem do Asaas como PNG; o CSP já aceita imagem data:. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="pix__qr"
            src={`data:image/png;base64,${pix.imagemPngBase64}`}
            alt="QR code do Pix"
            width={240}
            height={240}
          />
          {pix.expiraEm && <p className="texto-suave">Vale até {dataNoTexto(pix.expiraEm)}.</p>}
          <CodigoPix codigo={pix.copiaECola} />
        </div>
      </main>
    );
  }

  if (!podeAbrirCheckout(assinatura, cobranca.formaDePagamento, new Date())) {
    if (erro) {
      return (
        <main>
          <CabecalhoDaCobranca titulo="Pagar o Pro" voltar="/plano" />
          <div className="pilha">
            <AvisoDeErro erro={erro} />
            <Link className="botao botao--secundario" href="/plano/pagar">
              Tentar de novo
            </Link>
          </div>
        </main>
      );
    }
    redirect('/plano');
  }

  const ciclo = cobranca.ciclo ?? 'mensal';
  return (
    <main>
      <CabecalhoDaCobranca titulo="Pagar o Pro" voltar="/plano" />
      <form className="pilha" action={irParaOPagamento}>
        <input type="hidden" name="ciclo" value={ciclo} />
        <input type="hidden" name="comTeste" value="0" />
        <input type="hidden" name="tela" value="pagar" />
        <AvisoDeErro erro={erro} />
        <p>
          Você paga {precoNoTexto(ciclo)} na página segura do Asaas, nosso parceiro de pagamento, com Pix ou
          cartão. Lá ele pede o seu CPF ou CNPJ para a cobrança.
        </p>
        <BarraDaCobranca>
          <button className="botao" type="submit">
            <IconeCadeado />
            Continuar para o pagamento
          </button>
        </BarraDaCobranca>
      </form>
    </main>
  );
}
