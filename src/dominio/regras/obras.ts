import type { NovaObra, Obra } from '../entidades';
import type { ObrasRepositorio } from '../repositorios';

// Regras de negócio das obras. Ficam no domínio, e não no banco, porque mudam
// com o plano: o Essencial permite uma obra ativa, e o plano Construtora vai
// liberar mais sem precisar de migração.

export type Plano = 'essencial';

const OBRAS_ATIVAS_POR_PLANO: Record<Plano, number> = {
  essencial: 1,
};

export function limiteDeObrasAtivas(plano: Plano): number {
  return OBRAS_ATIVAS_POR_PLANO[plano];
}

/** Pode criar mais uma obra com `ativas` obras não arquivadas? */
export function podeCriarObra(ativas: number, plano: Plano = 'essencial'): boolean {
  return ativas < limiteDeObrasAtivas(plano);
}

export type ResultadoDaCriacao =
  | { ok: true; obra: Obra }
  | { ok: false; motivo: 'limite_do_plano'; obraAtiva: Pick<Obra, 'id' | 'nome'> | undefined };

/**
 * Cria a obra se o plano ainda permitir. Roda dentro de `naEmpresa`, então a
 * contagem e a gravação são da mesma empresa e da mesma transação.
 */
export async function criarObraDentroDoLimite(
  obras: ObrasRepositorio,
  nova: NovaObra,
  plano: Plano = 'essencial',
): Promise<ResultadoDaCriacao> {
  if (!podeCriarObra(await obras.contarAtivas(), plano)) {
    const [ativa] = await obras.listarAtivas();
    return { ok: false, motivo: 'limite_do_plano', obraAtiva: ativa && { id: ativa.id, nome: ativa.nome } };
  }
  return { ok: true, obra: await obras.criar(nova) };
}
