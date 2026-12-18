import Link from 'next/link';
import { exigirSessao } from '@/auth/exigir-sessao';
import { dados } from '@/infra/dados';
import { meuPlano } from '@/dominio/regras/meu-plano';
import { confirmacaoDoCancelar } from '@/dominio/regras/avisos-do-plano';
import { IconeOk, IconeVoltar } from '@/app/icones';
import { CorpoDoMeuPlano } from './meu-plano';

// Meu plano (#76): em que plano a conta está, o uso e o botão da situação.
// Os botões levam ao fluxo da cobrança (#79); só o dono vê o botão.
export default async function PaginaMeuPlano({
  searchParams,
}: {
  searchParams: Promise<{ cancelado?: string }>;
}) {
  const sessao = await exigirSessao();
  const { plano, assinatura } = await dados().naEmpresa(sessao, async (repos) => {
    const assinatura = await repos.assinatura.daEmpresa();
    const plano = meuPlano(
      assinatura,
      { obrasAtivas: await repos.obras.contarAtivas(), espacoUsado: await repos.arquivos.espacoUsado() },
      await repos.membros.meuPapel(),
      new Date(),
      await repos.assinatura.cobranca(),
    );
    return { plano, assinatura };
  });
  const { cancelado } = await searchParams;
  const valeAte = assinatura.pagoAte ?? assinatura.testeAte;
  const mostrarCancelado = cancelado === '1' && assinatura.situacao === 'cancelada' && valeAte !== null;

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href="/obras" aria-label="Voltar para a obra">
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>Meu plano</h1>
        </div>
      </header>
      {mostrarCancelado && (
        <div className="aviso aviso--sucesso" role="status">
          <IconeOk />
          <p>{confirmacaoDoCancelar(valeAte)}</p>
        </div>
      )}
      <CorpoDoMeuPlano plano={plano} />
    </main>
  );
}
