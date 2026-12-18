import type { Assinatura } from '@/dominio/entidades';
import type { AssinaturasRepositorio, MembrosRepositorio } from '@/dominio/repositorios';
import { LimiteDoPlano, ObraSoConsulta } from '@/dominio/regras/planos';
import type { Trx } from './contexto';

export function repositorioDeAssinaturas(trx: Trx, empresaId: string): AssinaturasRepositorio {
  return {
    async daEmpresa(): Promise<Assinatura> {
      const linha = await trx
        .selectFrom('assinaturas')
        .select(['plano', 'situacao', 'teste_ate', 'pago_ate'])
        .where('empresa_id', '=', empresaId)
        .executeTakeFirst();
      if (!linha) return { plano: 'free', situacao: null, testeAte: null, pagoAte: null };
      return {
        plano: linha.plano,
        situacao: linha.situacao,
        testeAte: linha.teste_ate,
        pagoAte: linha.pago_ate,
      };
    },
  };
}

/**
 * Papel de quem está na sessão (#76). O RLS de membros já deixa ver só a
 * empresa do contexto; o filtro por empresa_id é a segunda camada.
 */
export function repositorioDeMembros(trx: Trx, empresaId: string, usuarioId: string): MembrosRepositorio {
  return {
    async meuPapel() {
      const linha = await trx
        .selectFrom('membros')
        .select('papel')
        .where('empresa_id', '=', empresaId)
        .where('usuario_id', '=', usuarioId)
        .executeTakeFirst();
      return linha?.papel;
    },
  };
}

/**
 * Troca os erros dos gatilhos do plano (migração 0010) pelos erros do
 * domínio, para as regras e telas não conhecerem códigos do Postgres.
 */
export function errosDoPlano(erro: unknown): unknown {
  const codigo = (erro as { code?: unknown } | null)?.code;
  if (codigo === 'OB001') return new LimiteDoPlano();
  if (codigo === 'OB002') return new ObraSoConsulta();
  return erro;
}
