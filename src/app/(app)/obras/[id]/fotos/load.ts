import 'server-only';
import { notFound } from 'next/navigation';
import { requireSession } from '@/auth/require-session';
import type { Photo, Project } from '@/domain/entities';
import { dados } from '@/infra/data';
import { planoDaTela, type PlanoDaTela } from '@/app/plans/load';
import type { FotoDaTela } from './photo-helpers';

export function fotoDaTela(a: Photo): FotoDaTela {
  return {
    id: a.id,
    criadoEm: a.createdAt.toISOString(),
    criadoPorNome: a.createdByName,
    dataDoDiario: a.diaryDate,
  };
}

/** A obra ativa, as fotos dela e o plano, numa transação só. Obra fora da empresa: não encontrada. */
export async function carregarFotos(
  obraId: string,
): Promise<{ obra: Project; fotos: FotoDaTela[]; plano: PlanoDaTela }> {
  const sessao = await requireSession();
  const achado = await dados().forCompany(sessao, async (repos) => {
    const obra = await repos.projects.find(obraId);
    if (!obra || obra.archivedAt) return undefined;
    return {
      obra,
      fotos: (await repos.photos.list(obra.id)).map(fotoDaTela),
      plano: await planoDaTela(repos, obra.id),
    };
  });
  if (!achado) notFound();
  return achado;
}
