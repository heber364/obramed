import 'server-only';
import { notFound } from 'next/navigation';
import { exigirSessao } from '@/auth/exigir-sessao';
import type { Obra, RegistroDoDiario } from '@/dominio/entidades';
import { linhaDoTempo, type PaginaDaLinhaDoTempo } from '@/dominio/regras/diario';
import { dados } from '@/infra/dados';
import { ehDataValida } from '@/lib/datas';

// Leituras das telas do diário (#14). Obra arquivada, de outra empresa ou que
// não existe dá a mesma tela "Essa obra não está mais aqui".

/** A obra ativa e a primeira página da linha do tempo, numa transação só. */
export async function carregarDiario(obraId: string): Promise<{ obra: Obra; pagina: PaginaDaLinhaDoTempo }> {
  const sessao = await exigirSessao();
  const achado = await dados().naEmpresa(sessao, async (repos) => {
    const obra = await repos.obras.buscar(obraId);
    if (!obra || obra.arquivadaEm) return undefined;
    const pagina = await linhaDoTempo(repos, obra.id);
    return pagina && { obra, pagina };
  });
  if (!achado) notFound();
  return achado;
}

/** A obra ativa e o registro do dia, se tiver. Data inválida: não encontrado. */
export async function carregarDia(
  obraId: string,
  data: string,
): Promise<{ obra: Obra; registro: RegistroDoDiario | undefined }> {
  if (!ehDataValida(data)) notFound();
  const sessao = await exigirSessao();
  const achado = await dados().naEmpresa(sessao, async (repos) => {
    const obra = await repos.obras.buscar(obraId);
    if (!obra || obra.arquivadaEm) return undefined;
    return { obra, registro: await repos.diario.buscarPorData(obra.id, data) };
  });
  if (!achado) notFound();
  return achado;
}

/** Como carregarDia, mas dia sem registro também dá não encontrado. */
export async function carregarDiaRegistrado(
  obraId: string,
  data: string,
): Promise<{ obra: Obra; registro: RegistroDoDiario }> {
  const { obra, registro } = await carregarDia(obraId, data);
  if (!registro) notFound();
  return { obra, registro };
}
