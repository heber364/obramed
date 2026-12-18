import 'server-only';
import type { RepositoriosDaEmpresa } from '@/dominio/repositorios';
import { planoDaEmpresa } from '@/dominio/regras/obras';
import { limiteDeFotosPorObra, type Plano } from '@/dominio/regras/planos';

/** O que as telas precisam do plano para uma obra (#75). */
export interface PlanoDaTela {
  plano: Plano;
  /** A obra está além do limite do Grátis: só consulta. */
  soConsulta: boolean;
  /** Fotos por obra no plano; `null` é sem limite. */
  limiteDeFotos: number | null;
  testeUsado: boolean;
  /**
   * Só o dono assina (#76). Hoje toda conta tem um usuário só, o dono que a
   * criou; quando a conta tiver admin e membro, o papel vem da sessão.
   */
  podeAssinar: boolean;
}

/** Roda dentro de `naEmpresa`, na mesma transação da tela. */
export async function planoDaTela(
  repos: Pick<RepositoriosDaEmpresa, 'obras' | 'assinatura'>,
  obraId?: string,
): Promise<PlanoDaTela> {
  const p = await planoDaEmpresa(repos);
  return {
    plano: p.plano,
    soConsulta: obraId !== undefined && p.soConsulta.has(obraId),
    limiteDeFotos: limiteDeFotosPorObra(p.plano),
    testeUsado: p.testeUsado,
    podeAssinar: true,
  };
}
