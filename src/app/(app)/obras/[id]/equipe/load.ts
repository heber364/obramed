import 'server-only';
import { notFound } from 'next/navigation';
import { requireSession } from '@/auth/require-session';
import type { Project, CrewMember } from '@/domain/entities';
import { dados } from '@/infra/data';

// Leituras das telas da equipe (#73). A equipe é da empresa da sessão; a obra
// só dá o nome do cabeçalho e o caminho de volta ao diário. Obra arquivada ou
// de outra empresa dá a tela "Essa obra não está mais aqui".

export async function carregarEquipe(
  obraId: string,
): Promise<{ obra: Project; naEquipe: CrewMember[]; fora: CrewMember[] }> {
  const sessao = await requireSession();
  const achado = await dados().forCompany(sessao, async (repos) => {
    const obra = await repos.projects.find(obraId);
    if (!obra || obra.archivedAt) return undefined;
    const todas = await repos.crew.list({ withArchived: true });
    return {
      obra,
      naEquipe: todas.filter((p) => p.archivedAt === null),
      fora: todas.filter((p) => p.archivedAt !== null),
    };
  });
  if (!achado) notFound();
  return achado;
}

/** Pessoa que está na equipe, para editar. Tirada ou de outra empresa: não encontrado. */
export async function carregarPessoa(
  obraId: string,
  pessoaId: string,
): Promise<{ obra: Project; pessoa: CrewMember }> {
  const sessao = await requireSession();
  const achado = await dados().forCompany(sessao, async (repos) => {
    const obra = await repos.projects.find(obraId);
    if (!obra || obra.archivedAt) return undefined;
    const pessoa = await repos.crew.find(pessoaId);
    return pessoa && pessoa.archivedAt === null ? { obra, pessoa } : undefined;
  });
  if (!achado) notFound();
  return achado;
}
