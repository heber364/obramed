import { diaEMes, nomeDoMesMinusculo, semanaEDia } from '@/lib/datas';
import type { PeriodoDoPdf } from '@/dominio/regras/diario-em-pdf';

// Textos da tela "PDF do diário" e da folha "Compartilhar o diário" (#74,
// boards D2-compartilhar e D2-pdf-periodo). Sem servidor nem pdfkit: a tela
// do navegador também usa.

export function diasRegistrados(n: number): string {
  return n === 1 ? '1 dia registrado' : `${n} dias registrados`;
}

export function textoDasFotos(n: number): string {
  return n === 1 ? '1 foto' : `${n} fotos`;
}

/** "13 a 19/12"; se a semana passa de um mês para outro, "29/11 a 05/12". */
export function rotuloDaSemana(de: string, ate: string): string {
  return de.slice(5, 7) === ate.slice(5, 7)
    ? `${de.slice(8, 10)} a ${diaEMes(ate)}`
    : `${diaEMes(de)} a ${diaEMes(ate)}`;
}

/** A linha de baixo de cada opção pronta: "Terça, 15/12 · 1 dia registrado". */
export function detalheDaOpcao(
  escolha: 'dia' | 'semana' | 'mes',
  periodo: PeriodoDoPdf,
  dias: number,
): string {
  const quando =
    escolha === 'dia'
      ? semanaEDia(periodo.de)
      : escolha === 'semana'
        ? rotuloDaSemana(periodo.de, periodo.ate)
        : nomeDoMesMinusculo(periodo.de.slice(0, 7));
  return `${quando} · ${diasRegistrados(dias)}`;
}

/** "Até 4 por dia · 31 fotos". Em "Escolher datas" a conta só sai no PDF. */
export function detalheDasFotos(porDia: number, total: number | null): string {
  return total === null ? `Até ${porDia} por dia` : `Até ${porDia} por dia · ${textoDasFotos(total)}`;
}

/** "4,1 MB" ou "820 KB". */
export function tamanhoDoArquivo(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} MB`;
}

/** "12 dias · 31 fotos · 4,1 MB"; sem fotos, sem a parte das fotos. */
export function resumoDoArquivo(dias: number, fotos: number, bytes: number): string {
  const partes = [dias === 1 ? '1 dia' : `${dias} dias`];
  if (fotos > 0) partes.push(textoDasFotos(fotos));
  partes.push(tamanhoDoArquivo(bytes));
  return partes.join(' · ');
}

export const TEXTOS_DO_COMPARTILHAR = {
  titulo: 'Compartilhar o diário',
  link: 'Link da obra',
  linkDescricao: (dia: string) =>
    `O dono acompanha tudo pelo celular, sempre atualizado. Abre direto no dia ${dia}.`,
  linkAte: (data: string) => `É o link do dono, ativo até ${data}.`,
  semLink: 'Ainda não tem link do dono. Gere um em segundos e mande no WhatsApp.',
  gerarLink: 'Gerar link do dono',
  pdf: 'PDF do diário',
  pdfDescricao: 'Um arquivo para guardar ou mandar: este dia, a semana ou o mês.',
  notaPro: 'O link e o PDF não mostram valores, lançamentos nem endereço.',
  notaGratis: 'O link não mostra valores, lançamentos nem endereço.',
} as const;

export const TEXTOS_DA_TELA_DO_PDF = {
  titulo: 'PDF do diário',
  periodo: 'Período',
  soEsteDia: 'Só este dia',
  estaSemana: 'Esta semana',
  esteMes: 'Este mês',
  escolherDatas: 'Escolher datas',
  deUmDiaAOutro: 'De um dia a outro, até 31 dias',
  de: 'De',
  ate: 'Até',
  oQueEntra: 'O que entra',
  fotos: 'Fotos',
  nomes: 'Nomes da equipe',
  semNomes: 'Sem nomes: “2 pedreiros, 2 serventes”',
  gerar: 'Gerar PDF',
  gerando: 'Gerando PDF…',
  demora: 'Leva alguns segundos por causa das fotos.',
  pronto: 'PDF pronto',
  prontoSub: 'Agora é só mandar ou guardar.',
  whatsapp: 'Mandar no WhatsApp',
  baixar: 'Baixar',
  outro: 'Gerar outro PDF',
  falhou: 'Não deu para gerar o PDF. Confira a internet e tente de novo.',
  soPro: 'O PDF do diário é do plano Pro. No plano grátis, mande o link do dono.',
} as const;
