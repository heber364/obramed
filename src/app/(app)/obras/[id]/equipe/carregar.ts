import 'server-only';
import { notFound } from 'next/navigation';
import { exigirSessao } from '@/auth/exigir-sessao';
import type { Obra, PessoaDaEquipe } from '@/dominio/entidades';
import { dados } from '@/infra/dados';

// Leituras das telas da equipe (#73). A equipe é da empresa da sessão; a obra
// só dá o nome do cabeçalho e o caminho de volta ao diário. Obra arquivada ou
// de outra empresa dá a tela "Essa obra não está mais aqui".

export async function carregarEquipe(
  obraId: string,
): Promise<{ obra: Obra; naEquipe: PessoaDaEquipe[]; fora: PessoaDaEquipe[] }> {
  const sessao = await exigirSessao();
  const achado = await dados().naEmpresa(sessao, async (repos) => {
    const obra = await repos.obras.buscar(obraId);
    if (!obra || obra.arquivadaEm) return undefined;
    const todas = await repos.equipe.listar({ comArquivadas: true });
    return {
      obra,
      naEquipe: todas.filter((p) => p.arquivadaEm === null),
      fora: todas.filter((p) => p.arquivadaEm !== null),
    };
  });
  if (!achado) notFound();
  return achado;
}

/** Pessoa que está na equipe, para editar. Tirada ou de outra empresa: não encontrado. */
export async function carregarPessoa(
  obraId: string,
  pessoaId: string,
): Promise<{ obra: Obra; pessoa: PessoaDaEquipe }> {
  const sessao = await exigirSessao();
  const achado = await dados().naEmpresa(sessao, async (repos) => {
    const obra = await repos.obras.buscar(obraId);
    if (!obra || obra.arquivadaEm) return undefined;
    const pessoa = await repos.equipe.buscar(pessoaId);
    return pessoa && pessoa.arquivadaEm === null ? { obra, pessoa } : undefined;
  });
  if (!achado) notFound();
  return achado;
}
