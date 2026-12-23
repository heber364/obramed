'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { exigirSessao } from '@/auth/require-session';
import { editarNoDiario, linhaDoTempo, registrarNoDiario, registroDaObraAtiva } from '@/domain/rules/diary';
import { salvarQuemVeio } from '@/domain/rules/crew';
import { ligarFotosAoDia } from '@/domain/rules/photos';
import { dados } from '@/infra/data';
import { diaEMes, ehDataValida, hojeEmSaoPaulo } from '@/lib/dates';
import { fotoDaTela } from '../fotos/load';
import type { FotoDaTela } from '../fotos/photo-helpers';
import { diaDaLinha, type DiaDaLinha } from './texts';
import {
  lerFormularioDoDia,
  lerFotosDoDia,
  lerQuemVeio,
  MENSAGENS_DO_DIARIO,
  resumoDosErros,
  type ErrosDoDia,
} from './validation';

// Ações do diário de obra (#14). Mesmo padrão das outras features:
// 1. exigirSessao()  2. validar com zod  3. ler/gravar só por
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

const QUEM_VEIO_MUDOU = 'A equipe mudou enquanto você preenchia. Confira quem veio e salve de novo.';
const SEM_OBRA = 'Essa obra não está mais aqui.';

function avisoDeDiaRegistrado(data: string): EstadoDoDia {
  const dia = diaEMes(data);
  return { erro: `${dia} já tem registro. Cada dia tem um só. Abra para editar.`, diaJaRegistrado: data };
}

/**
 * Salva o dia. Sem `dataOriginal`, é registro novo; com ela, edita o registro
 * daquele dia (e pode trocar a data). Volta para a linha do tempo com o aviso.
 */
export async function salvarDia(_anterior: EstadoDoDia, form: FormData): Promise<EstadoDoDia> {
  const sessao = await exigirSessao();
  const obraId = idSchema.safeParse(form.get('obraId'));
  if (!obraId.success) return { erro: SEM_OBRA };
  const original = form.get('dataOriginal');
  const dataOriginal = typeof original === 'string' && original !== '' ? original : undefined;
  if (dataOriginal !== undefined && !ehDataValida(dataOriginal)) return { erro: SEM_OBRA };
  const lido = lerFormularioDoDia(form);
  if (!lido.ok) return { erro: resumoDosErros(lido.erros), erros: lido.erros };
  // Com o "Quem veio hoje" (#73), o número da equipe é marcados + avulsos.
  const quem = form.get('quem_veio') === '1' ? lerQuemVeio(form) : undefined;
  if (quem && !quem.ok) return { erro: quem.erro, erros: { equipe: quem.erro } };
  const dia = quem ? { ...lido.dia, equipe: quem.quem.pessoaIds.length + quem.quem.avulsos } : lido.dia;
  const fotos = lerFotosDoDia(form);

  const hoje = hojeEmSaoPaulo();
  let resultado;
  try {
    resultado = await dados().naEmpresa(sessao, async (repos) => {
      const salvo =
        dataOriginal === undefined
          ? await registrarNoDiario(repos, { obraId: obraId.data, ...dia }, hoje)
          : await editarNoDiario(repos, obraId.data, dataOriginal, dia, hoje);
      if (salvo.situacao === 'salvo' && quem) {
        const r = await salvarQuemVeio(repos, obraId.data, salvo.registro.data, quem.quem);
        if (r !== 'salva') throw new QuemVeioMudou();
      }
      // As fotos mostradas no formulário vão com o dia, também se a data mudou (#72).
      if (salvo.situacao === 'salvo' && fotos.length > 0)
        await ligarFotosAoDia(repos, obraId.data, fotos, salvo.registro.data, hoje);
      return salvo;
    });
  } catch (erro) {
    if (erro instanceof QuemVeioMudou) return { erro: QUEM_VEIO_MUDOU, erros: { equipe: QUEM_VEIO_MUDOU } };
    throw erro;
  }

  switch (resultado.situacao) {
    case 'sem_obra':
      return { erro: SEM_OBRA };
    case 'data_futura':
      return { erro: MENSAGENS_DO_DIARIO.dataFutura, erros: { data: MENSAGENS_DO_DIARIO.dataFutura } };
    case 'dia_ja_registrado':
      return avisoDeDiaRegistrado(lido.dia.data);
    case 'salvo': {
      const { obraId: id, data } = resultado.registro;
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
  const sessao = await exigirSessao();
  const id = idSchema.safeParse(obraId);
  if (!id.success || !ehDataValida(data)) return false;
  const registro = await dados().naEmpresa(sessao, (repos) => registroDaObraAtiva(repos, id.data, data));
  return registro !== undefined;
}

/**
 * Photos already on a date, for the form when the person picks another date
 * (issue 145). Project from another company, archived or invalid date: none.
 */
export async function photosOfDate(obraId: string, data: string): Promise<FotoDaTela[]> {
  const sessao = await exigirSessao();
  const id = idSchema.safeParse(obraId);
  if (!id.success || !ehDataValida(data)) return [];
  return dados().naEmpresa(sessao, async (repos) => {
    const obra = await repos.obras.buscar(id.data);
    if (!obra || obra.arquivadaEm) return [];
    return (await repos.arquivos.listarDoDia(obra.id, data)).map(fotoDaTela);
  });
}

export type MaisDias = { ok: true; dias: DiaDaLinha[]; proximaAntesDe: string | undefined } | { ok: false };

/** Próxima página da linha do tempo, ao rolar. Obra fora da empresa: ok false. */
export async function maisDias(obraId: string, antesDe: string): Promise<MaisDias> {
  const sessao = await exigirSessao();
  const id = idSchema.safeParse(obraId);
  if (!id.success || !ehDataValida(antesDe)) return { ok: false };
  const pagina = await dados().naEmpresa(sessao, (repos) => linhaDoTempo(repos, id.data, antesDe));
  if (!pagina) return { ok: false };
  return { ok: true, dias: pagina.registros.map(diaDaLinha), proximaAntesDe: pagina.proximaAntesDe };
}
