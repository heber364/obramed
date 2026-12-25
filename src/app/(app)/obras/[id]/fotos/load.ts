import 'server-only';
import { notFound } from 'next/navigation';
import { requireSession } from '@/auth/require-session';
import type { Arquivo, Obra } from '@/domain/entities';
import { dados } from '@/infra/data';
import { planoDaTela, type PlanoDaTela } from '@/app/plans/load';
import type { FotoDaTela } from './photo-helpers';

export function fotoDaTela(a: Arquivo): FotoDaTela {
  return {
    id: a.id,
    criadoEm: a.criadoEm.toISOString(),
    criadoPorNome: a.criadoPorNome,
    dataDoDiario: a.dataDoDiario,
  };
}

/** A obra ativa, as fotos dela e o plano, numa transação só. Obra fora da empresa: não encontrada. */
export async function carregarFotos(
  obraId: string,
): Promise<{ obra: Obra; fotos: FotoDaTela[]; plano: PlanoDaTela }> {
  const sessao = await requireSession();
  const achado = await dados().naEmpresa(sessao, async (repos) => {
    const obra = await repos.obras.buscar(obraId);
    if (!obra || obra.arquivadaEm) return undefined;
    return {
      obra,
      fotos: (await repos.arquivos.listar(obra.id)).map(fotoDaTela),
      plano: await planoDaTela(repos, obra.id),
    };
  });
  if (!achado) notFound();
  return achado;
}
