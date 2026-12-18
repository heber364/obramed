import 'server-only';
import { notFound } from 'next/navigation';
import { exigirSessao } from '@/auth/exigir-sessao';
import type { Arquivo, Obra } from '@/dominio/entidades';
import { dados } from '@/infra/dados';
import type { FotoDaTela } from './textos';

export function fotoDaTela(a: Arquivo): FotoDaTela {
  return {
    id: a.id,
    criadoEm: a.criadoEm.toISOString(),
    criadoPorNome: a.criadoPorNome,
    dataDoDiario: a.dataDoDiario,
  };
}

/** A obra ativa e as fotos dela, numa transação só. Obra fora da empresa: não encontrada. */
export async function carregarFotos(obraId: string): Promise<{ obra: Obra; fotos: FotoDaTela[] }> {
  const sessao = await exigirSessao();
  const achado = await dados().naEmpresa(sessao, async (repos) => {
    const obra = await repos.obras.buscar(obraId);
    if (!obra || obra.arquivadaEm) return undefined;
    return { obra, fotos: (await repos.arquivos.listar(obra.id)).map(fotoDaTela) };
  });
  if (!achado) notFound();
  return achado;
}
