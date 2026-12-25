import 'server-only';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { cache, type ReactNode } from 'react';
import { requireSession } from '@/auth/require-session';
import { IconeCadeado } from '@/app/icons';
import { planoDaEmpresa } from '@/domain/rules/projects';
import { dados } from '@/infra/data';
import { plans as T } from '@/i18n/pt-BR/plans';
import { ROTA_DO_PLANO, SO_CONSULTA } from './helpers';

// Obra só para consulta (#75, Pl-so-consulta): depois de voltar ao Grátis, as
// obras além da 3ª ficam para ver, sem mudar nada. O banco já recusa a
// gravação (erro OB002); estas peças deixam isso claro antes de a pessoa tentar.

/** A obra está só para consulta? Uma leitura por pedido, mesmo chamada em vários lugares. */
export const obraEstaSoConsulta = cache(async (obraId: string): Promise<boolean> => {
  const sessao = await requireSession();
  const plano = await dados().naEmpresa(sessao, (repos) => planoDaEmpresa(repos));
  return plano.soConsulta.has(obraId);
});

/** Telas que só servem para mudar a obra: com a obra só para consulta, voltam para ela. */
export async function exigirObraEditavel(obraId: string): Promise<void> {
  if (await obraEstaSoConsulta(obraId)) redirect(`/obras/${obraId}`);
}

/** Faixa embaixo do cabeçalho da obra. */
export function FaixaSoConsulta() {
  return (
    <div className="faixa-do-plano" role="status">
      <IconeCadeado />
      <div className="faixa-do-plano__texto">
        <p>{SO_CONSULTA}</p>
        <Link href={ROTA_DO_PLANO}>{T.viewMyPlan}</Link>
      </div>
    </div>
  );
}

/** Botão de mudar a obra: desligado quando a obra está só para consulta. */
export function LinkDeEditar({
  soConsulta,
  href,
  className,
  children,
  ...resto
}: {
  soConsulta: boolean;
  href: string;
  className: string;
  children?: ReactNode;
  'aria-label'?: string;
}) {
  if (soConsulta)
    return (
      <span className={className} aria-disabled="true" aria-label={resto['aria-label']}>
        {children}
      </span>
    );
  return (
    <Link className={className} href={href} aria-label={resto['aria-label']}>
      {children}
    </Link>
  );
}
