import type { RepositoriosDaEmpresa } from '../repositorios';

// Primeiros passos (#77): a lista do primeiro login. Cada passo marca sozinho
// quando a ação acontece de verdade, porque o estado sai dos próprios dados da
// empresa: tem obra, tem dia registrado, tem foto, tem link do dono. Não há
// tabela nem migração. Quem entra numa obra que já existe (admin ou membro)
// já vê o passo 1 feito.

export const PASSOS = ['obra', 'dia', 'foto', 'link'] as const;
export type Passo = (typeof PASSOS)[number];

export interface PrimeirosPassos {
  feitos: Record<Passo, boolean>;
  quantos: number;
  /** O primeiro que falta, ou null quando todos estão feitos. */
  proximo: Passo | null;
}

/**
 * Obras olhadas para o dia e o link. A lista é para quem está começando: com
 * mais obras que isso, ela já foi fechada ou está toda feita.
 */
export const OBRAS_OLHADAS = 10;

export function resumirPassos(feitos: Record<Passo, boolean>): PrimeirosPassos {
  return {
    feitos,
    quantos: PASSOS.filter((p) => feitos[p]).length,
    proximo: PASSOS.find((p) => !feitos[p]) ?? null,
  };
}

/** Roda dentro de `naEmpresa`: só vê os dados da empresa da sessão. */
export async function lerPrimeirosPassos(
  repos: Pick<RepositoriosDaEmpresa, 'obras' | 'diario' | 'arquivos' | 'linksDoDono'>,
): Promise<PrimeirosPassos> {
  const obras = (await repos.obras.listar()).slice(0, OBRAS_OLHADAS);
  let dia = false;
  let link = false;
  for (const obra of obras) {
    if (!dia) dia = (await repos.diario.listar(obra.id, { limite: 1 })).length > 0;
    if (!link) link = (await repos.linksDoDono.atual(obra.id)) !== undefined;
    if (dia && link) break;
  }
  const foto = obras.length > 0 && (await repos.arquivos.espacoUsado()) > 0;
  return resumirPassos({ obra: obras.length > 0, dia, foto, link });
}
