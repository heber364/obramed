import 'server-only';
import { notFound } from 'next/navigation';
import { requireSession } from '@/auth/require-session';
import type { Project, DiaryEntry } from '@/domain/entities';
import { timeline, type TimelinePage } from '@/domain/rules/diary';
import { crewToRepeat } from '@/domain/rules/crew';
import { linkExpired } from '@/domain/rules/owner-link';
import type { CompanyRepositories } from '@/domain/repositories';
import { dados } from '@/infra/data';
import { planoDaTela } from '@/app/plans/load';
import { fotoDaTela } from '../fotos/load';
import type { FotoDaTela } from '../fotos/photo-helpers';
import { isValidDate, formatDate, todayInSaoPaulo } from '@/lib/dates';

// Leituras das telas do diário (#14). Obra arquivada, de outra empresa ou que
// não existe dá a mesma tela "Essa obra não está mais aqui".

/** A obra ativa e a primeira página da linha do tempo, numa transação só. */
export async function carregarDiario(obraId: string): Promise<{ obra: Project; pagina: TimelinePage }> {
  const sessao = await requireSession();
  const achado = await dados().forCompany(sessao, async (repos) => {
    const obra = await repos.projects.find(obraId);
    if (!obra || obra.archivedAt) return undefined;
    const pagina = await timeline(repos, obra.id);
    return pagina && { obra, pagina };
  });
  if (!achado) notFound();
  return achado;
}

/** A obra ativa e o registro do dia, se tiver. Data inválida: não encontrado. */
export async function carregarDia(
  obraId: string,
  data: string,
): Promise<{ obra: Project; registro: DiaryEntry | undefined }> {
  if (!isValidDate(data)) notFound();
  const sessao = await requireSession();
  const achado = await dados().forCompany(sessao, async (repos) => {
    const obra = await repos.projects.find(obraId);
    if (!obra || obra.archivedAt) return undefined;
    return { obra, registro: await repos.diary.findByDate(obra.id, data) };
  });
  if (!achado) notFound();
  return achado;
}

/** Como carregarDia, mas dia sem registro também dá não encontrado. */
export async function carregarDiaRegistrado(
  obraId: string,
  data: string,
): Promise<{ obra: Project; registro: DiaryEntry }> {
  const { obra, registro } = await carregarDia(obraId, data);
  if (!registro) notFound();
  return { obra, registro };
}

/** Alguém da equipe na lista do "Quem veio hoje". */
export interface PessoaNoDia {
  id: string;
  nome: string;
  funcao: string;
}

/** O que o "Quem veio hoje" precisa para abrir (#73). */
export interface EquipeDoFormulario {
  /** Quem está na equipe, mais quem foi tirada mas veio neste dia. */
  pessoas: PessoaNoDia[];
  marcados: string[];
  avulsos: number;
  /** Quem veio no último dia anterior com alguém marcado, só quem ainda está na equipe. */
  ontem: string[];
}

async function equipeDoFormulario(
  repos: CompanyRepositories,
  obraId: string,
  data: string,
  registro: DiaryEntry | undefined,
): Promise<EquipeDoFormulario> {
  const todas = await repos.crew.list({ withArchived: true });
  const presencas = registro ? await repos.crew.attendanceForEntry(registro.id) : [];
  const funcaoNoDia = new Map(presencas.map((p) => [p.memberId, p.jobTitle]));
  const pessoas = todas
    .filter((p) => p.archivedAt === null || funcaoNoDia.has(p.id))
    .map((p) => ({ id: p.id, nome: p.name, funcao: funcaoNoDia.get(p.id) ?? p.jobTitle }));
  return {
    pessoas,
    marcados: presencas.map((p) => p.memberId),
    avulsos: registro ? Math.max(0, registro.crewSize - presencas.length) : 0,
    ontem: await crewToRepeat(repos, obraId, data),
  };
}

/** Fotos ligadas a um dia do diário (#72), na ordem da galeria. */
async function fotosDoDia(repos: CompanyRepositories, obraId: string, data: string): Promise<FotoDaTela[]> {
  return (await repos.photos.listForDay(obraId, data)).map(fotoDaTela);
}

/** Para o formulário do dia: a obra ativa, o registro (se tiver), a equipe e as fotos do dia. */
export async function carregarFormularioDoDia(
  obraId: string,
  data: string,
  { soRegistrado = false }: { soRegistrado?: boolean } = {},
): Promise<{
  obra: Project;
  registro: DiaryEntry | undefined;
  equipe: EquipeDoFormulario;
  fotos: FotoDaTela[];
}> {
  if (!isValidDate(data)) notFound();
  const sessao = await requireSession();
  const achado = await dados().forCompany(sessao, async (repos) => {
    const obra = await repos.projects.find(obraId);
    if (!obra || obra.archivedAt) return undefined;
    const registro = await repos.diary.findByDate(obra.id, data);
    if (soRegistrado && !registro) return undefined;
    return {
      obra,
      registro,
      equipe: await equipeDoFormulario(repos, obra.id, data, registro),
      fotos: await fotosDoDia(repos, obra.id, data),
    };
  });
  if (!achado) notFound();
  return achado;
}

/** O que a folha "Compartilhar o diário" precisa (#74). */
export interface CompartilharDoDia {
  /** "16/03/2027" se a obra tem link do dono ativo e não vencido; null se não tem. */
  linkValeAte: string | null;
  pro: boolean;
  testeUsado: boolean;
  podeAssinar: boolean;
}

/** Quem esteve na obra no dia aberto, com a função do dia, as fotos do dia e o que o Compartilhar precisa. */
export async function carregarDiaAberto(
  obraId: string,
  data: string,
): Promise<{
  obra: Project;
  registro: DiaryEntry;
  quem: { nome: string; funcao: string }[];
  compartilhar: CompartilharDoDia;
  fotos: FotoDaTela[];
}> {
  if (!isValidDate(data)) notFound();
  const sessao = await requireSession();
  const achado = await dados().forCompany(sessao, async (repos) => {
    const obra = await repos.projects.find(obraId);
    if (!obra || obra.archivedAt) return undefined;
    const registro = await repos.diary.findByDate(obra.id, data);
    if (!registro) return undefined;
    const presencas = await repos.crew.attendanceForEntry(registro.id);
    const nomes = new Map((await repos.crew.list({ withArchived: true })).map((p) => [p.id, p.name]));
    const quem = presencas.map((p) => ({ nome: nomes.get(p.memberId) ?? '', funcao: p.jobTitle }));
    const link = await repos.ownerLinks.current(obra.id);
    const plano = await planoDaTela(repos, obra.id);
    const compartilhar: CompartilharDoDia = {
      linkValeAte: link && !linkExpired(link) ? formatDate(todayInSaoPaulo(link.validUntil)) : null,
      pro: plano.plano === 'pro',
      testeUsado: plano.testeUsado,
      podeAssinar: plano.podeAssinar,
    };
    return { obra, registro, quem, fotos: await fotosDoDia(repos, obra.id, registro.date), compartilhar };
  });
  if (!achado) notFound();
  return achado;
}
