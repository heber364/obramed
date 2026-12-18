import type { NovaObra, Obra } from '../entidades';
import type { RepositoriosDaEmpresa } from '../repositorios';
import { limiteDeObras, obrasSoConsulta, planoVigente, type Plano } from './planos';

// Regras de negócio das obras. O limite de obras ativas vem do plano
// (src/dominio/regras/planos.ts). O banco confere de novo, com trava
// (migração 0010), para dois pedidos ao mesmo tempo não passarem do limite.

/** Pode criar mais uma obra com `ativas` obras não arquivadas? */
export function podeCriarObra(ativas: number, plano: Plano): boolean {
  const limite = limiteDeObras(plano);
  return limite === null || ativas < limite;
}

export type ResultadoDaCriacao =
  | { ok: true; obra: Obra }
  | { ok: false; motivo: 'limite_do_plano'; obraAtiva: Pick<Obra, 'id' | 'nome'> | undefined };

/**
 * Cria a obra se o plano ainda permitir. Roda dentro de `naEmpresa`, então a
 * contagem e a gravação são da mesma empresa e da mesma transação. Se outro
 * pedido criou uma obra entre a conta e a gravação, o banco recusa e
 * `naEmpresa` lança LimiteDoPlano: quem chama trata como limite também.
 */
export async function criarObraDentroDoLimite(
  repos: Pick<RepositoriosDaEmpresa, 'obras' | 'assinatura'>,
  nova: NovaObra,
  agora: Date = new Date(),
): Promise<ResultadoDaCriacao> {
  const plano = planoVigente(await repos.assinatura.daEmpresa(), agora);
  if (!podeCriarObra(await repos.obras.contarAtivas(), plano)) {
    const [ativa] = await repos.obras.listarAtivas();
    return { ok: false, motivo: 'limite_do_plano', obraAtiva: ativa && { id: ativa.id, nome: ativa.nome } };
  }
  return { ok: true, obra: await repos.obras.criar(nova) };
}

export interface PlanoDaEmpresa {
  plano: Plano;
  /** Obras ativas que o plano permite; `null` é sem limite. */
  limiteDeObras: number | null;
  /** Obras ativas além do limite: só consulta, até assinar ou arquivar outra. */
  soConsulta: Set<string>;
  /** A empresa já teve o teste do Pro: o convite oferece assinar, não testar. */
  testeUsado: boolean;
}

/** O plano que vale agora e quais obras estão só para consulta, para as telas. */
export async function planoDaEmpresa(
  repos: Pick<RepositoriosDaEmpresa, 'obras' | 'assinatura'>,
  agora: Date = new Date(),
): Promise<PlanoDaEmpresa> {
  const assinatura = await repos.assinatura.daEmpresa();
  const plano = planoVigente(assinatura, agora);
  const limite = limiteDeObras(plano);
  const soConsulta =
    limite === null ? new Set<string>() : obrasSoConsulta(await repos.obras.listarAtivas(), limite);
  return { plano, limiteDeObras: limite, soConsulta, testeUsado: assinatura.testeAte !== null };
}
