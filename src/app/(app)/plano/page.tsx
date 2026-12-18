import Link from 'next/link';
import { exigirSessao } from '@/auth/exigir-sessao';
import { dados } from '@/infra/dados';
import { meuPlano } from '@/dominio/regras/meu-plano';
import { IconeVoltar } from '@/app/icones';
import { CorpoDoMeuPlano } from './meu-plano';

// Meu plano (#76): em que plano a conta está, o uso e o botão da situação.
// Os botões levam ao fluxo da cobrança (#79); só o dono vê o botão.
export default async function PaginaMeuPlano() {
  const sessao = await exigirSessao();
  const plano = await dados().naEmpresa(sessao, async (repos) =>
    meuPlano(
      await repos.assinatura.daEmpresa(),
      { obrasAtivas: await repos.obras.contarAtivas(), espacoUsado: await repos.arquivos.espacoUsado() },
      await repos.membros.meuPapel(),
      new Date(),
    ),
  );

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
      <CorpoDoMeuPlano plano={plano} />
    </main>
  );
}
