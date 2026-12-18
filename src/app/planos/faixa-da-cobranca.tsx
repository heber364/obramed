import Link from 'next/link';
import { exigirSessao } from '@/auth/exigir-sessao';
import {
  avisoDaVolta,
  faixaDoPlano,
  type FaixaDoPlano,
  type VoltaDoGateway,
} from '@/dominio/regras/avisos-do-plano';
import { podeMudarOPlano } from '@/dominio/regras/planos';
import { dados } from '@/infra/dados';
import { IconeAlerta, IconeOk, IconeRelogio } from '@/app/icones';
import { ROTA_DO_PLANO } from './textos';

// Faixa da cobrança no topo do Início da obra e o aviso de volta do Asaas
// (#79, designs das faixas e dos avisos).

const VOLTAS: ReadonlySet<string> = new Set<VoltaDoGateway>(['feito', 'sem-concluir', 'teste-pix']);

/** O `plano` da URL, se for uma volta conhecida. */
export function lerVolta(valor: string | undefined): VoltaDoGateway | null {
  return valor && VOLTAS.has(valor) ? (valor as VoltaDoGateway) : null;
}

async function carregar() {
  const sessao = await exigirSessao();
  return dados().naEmpresa(sessao, async (repos) => ({
    assinatura: await repos.assinatura.daEmpresa(),
    cobranca: await repos.assinatura.cobranca(),
    podeAssinar: podeMudarOPlano(await repos.membros.meuPapel()),
  }));
}

export async function FaixaDaCobranca() {
  const { assinatura, cobranca, podeAssinar } = await carregar();
  const faixa = faixaDoPlano(assinatura, cobranca, podeAssinar, new Date());
  if (!faixa) return null;
  return <Faixa faixa={faixa} />;
}

export function Faixa({ faixa }: { faixa: FaixaDoPlano }) {
  const erro = faixa.tipo === 'atrasado';
  return (
    <div className={`faixa-do-plano${erro ? ' faixa-do-plano--erro' : ''}`} role={erro ? 'alert' : 'status'}>
      {erro ? <IconeAlerta /> : <IconeRelogio />}
      <div className="faixa-do-plano__texto">
        <p>{faixa.texto}</p>
        {faixa.acao === 'ver' && <Link href={ROTA_DO_PLANO}>Ver meu plano</Link>}
      </div>
      {faixa.acao === 'pagar' && (
        <Link className="botao faixa-do-plano__botao" href={`${ROTA_DO_PLANO}/pagar`}>
          Pagar agora
        </Link>
      )}
    </div>
  );
}

export async function AvisoDaVoltaDoAsaas({ volta }: { volta: VoltaDoGateway }) {
  const { assinatura, cobranca } = await carregar();
  const aviso = avisoDaVolta(volta, assinatura, cobranca, new Date());
  const ok = aviso.tom === 'sucesso';
  return (
    <div className={`aviso aviso--${aviso.tom}`} role="status">
      {ok ? <IconeOk /> : <IconeAlerta />}
      <div className="aviso__corpo">
        <p>{aviso.texto}</p>
        {aviso.tentarDeNovo && (
          <Link className="link-forte" href={`${ROTA_DO_PLANO}/testar`}>
            Tentar de novo
          </Link>
        )}
      </div>
    </div>
  );
}
