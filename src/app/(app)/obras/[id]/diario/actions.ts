'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireSession } from '@/auth/require-session';
import { editDiaryEntry, timeline, createDiaryEntry, entryOfActiveProject } from '@/domain/rules/diary';
import { saveAttendance } from '@/domain/rules/crew';
import { attachPhotosToDay } from '@/domain/rules/photos';
import { dados } from '@/infra/data';
import { dailyLog as T } from '@/i18n/pt-BR/daily-log';
import { dayAndMonth, isValidDate, todayInSaoPaulo } from '@/lib/dates';
import { fotoDaTela } from '../fotos/load';
import type { FotoDaTela } from '../fotos/photo-helpers';
import { diaDaLinha, type DiaDaLinha } from './diary-helpers';
import {
  lerFormularioDoDia,
  lerFotosDoDia,
  lerQuemVeio,
  MENSAGENS_DO_DIARIO,
  resumoDosErros,
  type ErrosDoDia,
} from './validation';

// Ações do diário de obra (#14). Mesmo padrão das outras features:
// 1. requireSession()  2. validar com zod  3. ler/gravar só por
// dados().naEmpresa(sessao, ...). A empresa vem da sessão; o id da obra vem
// do formulário, mas o repositório só aceita obra da empresa da sessão.

export interface EstadoDoDia {
  /** Mensagem geral, no topo da tela. */
  erro?: string;
  /** Um erro por campo. */
  erros?: ErrosDoDia;
  /** A data escolhida já tem registro: a tela mostra "Abrir 15/12". */
  diaJaRegistrado?: string;
}

const idSchema = z.uuid();

/** Alguém marcado saiu da equipe enquanto a tela estava aberta: desfaz o dia todo. */
class QuemVeioMudou extends Error {}

const QUEM_VEIO_MUDOU = T.crewChanged;
const SEM_OBRA = T.projectGone;

function avisoDeDiaRegistrado(data: string): EstadoDoDia {
  return { erro: T.dayTaken(dayAndMonth(data)), diaJaRegistrado: data };
}

/**
 * Salva o dia. Sem `dataOriginal`, é registro novo; com ela, edita o registro
 * daquele dia (e pode trocar a data). Volta para a linha do tempo com o aviso.
 */
export async function salvarDia(_anterior: EstadoDoDia, form: FormData): Promise<EstadoDoDia> {
  const sessao = await requireSession();
  const obraId = idSchema.safeParse(form.get('obraId'));
  if (!obraId.success) return { erro: SEM_OBRA };
  const original = form.get('dataOriginal');
  const dataOriginal = typeof original === 'string' && original !== '' ? original : undefined;
  if (dataOriginal !== undefined && !isValidDate(dataOriginal)) return { erro: SEM_OBRA };
  const lido = lerFormularioDoDia(form);
  if (!lido.ok) return { erro: resumoDosErros(lido.erros), erros: lido.erros };
  // Com o "Quem veio hoje" (#73), o número da equipe é marcados + avulsos.
  const quem = form.get('quem_veio') === '1' ? lerQuemVeio(form) : undefined;
  if (quem && !quem.ok) return { erro: quem.erro, erros: { equipe: quem.erro } };
  const dia = {
    date: lido.dia.data,
    weather: lido.dia.clima,
    crewSize: quem ? quem.quem.pessoaIds.length + quem.quem.avulsos : lido.dia.equipe,
    services: lido.dia.servicos,
  };
  const fotos = lerFotosDoDia(form);

  const hoje = todayInSaoPaulo();
  let resultado;
  try {
    resultado = await dados().forCompany(sessao, async (repos) => {
      const salvo =
        dataOriginal === undefined
          ? await createDiaryEntry(repos, { projectId: obraId.data, ...dia }, hoje)
          : await editDiaryEntry(repos, obraId.data, dataOriginal, dia, hoje);
      if (salvo.status === 'salvo' && quem) {
        const r = await saveAttendance(repos, obraId.data, salvo.entry.date, {
          memberIds: quem.quem.pessoaIds,
          unregistered: quem.quem.avulsos,
        });
        if (r !== 'salva') throw new QuemVeioMudou();
      }
      // As fotos mostradas no formulário vão com o dia, também se a data mudou (#72).
      if (salvo.status === 'salvo' && fotos.length > 0)
        await attachPhotosToDay(repos, obraId.data, fotos, salvo.entry.date, hoje);
      return salvo;
    });
  } catch (erro) {
    if (erro instanceof QuemVeioMudou) return { erro: QUEM_VEIO_MUDOU, erros: { equipe: QUEM_VEIO_MUDOU } };
    throw erro;
  }

  switch (resultado.status) {
    case 'sem_obra':
      return { erro: SEM_OBRA };
    case 'data_futura':
      return { erro: MENSAGENS_DO_DIARIO.dataFutura, erros: { data: MENSAGENS_DO_DIARIO.dataFutura } };
    case 'dia_ja_registrado':
      return avisoDeDiaRegistrado(lido.dia.data);
    case 'salvo': {
      const { projectId: id, date: data } = resultado.entry;
      revalidatePath(`/obras/${id}`, 'layout');
      const aviso = dataOriginal === undefined ? 'registrado' : 'atualizado';
      redirect(`/obras/${id}/diario?${aviso}=${data}`);
    }
  }
}

/**
 * Ao trocar a data no formulário: a data já tem registro? A tela mostra o
 * aviso e desativa Salvar antes de a pessoa preencher tudo.
 */
export async function diaTemRegistro(obraId: string, data: string): Promise<boolean> {
  const sessao = await requireSession();
  const id = idSchema.safeParse(obraId);
  if (!id.success || !isValidDate(data)) return false;
  const registro = await dados().forCompany(sessao, (repos) => entryOfActiveProject(repos, id.data, data));
  return registro !== undefined;
}

/**
 * Photos already on a date, for the form when the person picks another date
 * (issue 145). Project from another company, archived or invalid date: none.
 */
export async function photosOfDate(obraId: string, data: string): Promise<FotoDaTela[]> {
  const sessao = await requireSession();
  const id = idSchema.safeParse(obraId);
  if (!id.success || !isValidDate(data)) return [];
  return dados().forCompany(sessao, async (repos) => {
    const obra = await repos.projects.find(id.data);
    if (!obra || obra.archivedAt) return [];
    return (await repos.photos.listForDay(obra.id, data)).map(fotoDaTela);
  });
}

export type MaisDias = { ok: true; dias: DiaDaLinha[]; proximaAntesDe: string | undefined } | { ok: false };

/** Próxima página da linha do tempo, ao rolar. Obra fora da empresa: ok false. */
export async function maisDias(obraId: string, antesDe: string): Promise<MaisDias> {
  const sessao = await requireSession();
  const id = idSchema.safeParse(obraId);
  if (!id.success || !isValidDate(antesDe)) return { ok: false };
  const pagina = await dados().forCompany(sessao, (repos) => timeline(repos, id.data, antesDe));
  if (!pagina) return { ok: false };
  return { ok: true, dias: pagina.entries.map(diaDaLinha), proximaAntesDe: pagina.nextBefore };
}
