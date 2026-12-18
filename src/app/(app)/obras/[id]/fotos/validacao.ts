import { z } from 'zod';
import { TAMANHO_MAXIMO } from '@/dominio/regras/fotos';
import { ehDataValida } from '@/lib/datas';
import { MENSAGEM_DE_FOTOS_DO_PLANO } from '@/app/planos/textos';
import { limparImagem, type ImagemLimpa, type MotivoDaRecusa } from '@/lib/imagens';

/** Corpo inteiro do envio: a Vercel recusa acima de 4,5 MB. */
export const CORPO_MAXIMO = 4_500_000;

export const MENSAGENS_DAS_FOTOS = {
  origem: 'Envio recusado.',
  grande: 'A foto passou de 4 MB. Tente de novo pelo app.',
  formato: 'Use foto JPG, PNG ou WebP.',
  estrutura: 'Não deu para ler essa foto. Tire outra.',
  animacao: 'Foto animada não entra. Use uma foto parada.',
  dimensoes: 'A foto passou de 4096 pixels. Tente de novo pelo app.',
  miniatura: 'A foto veio incompleta. Tente de novo.',
  semObra: 'Essa obra não está mais aqui.',
  cota: 'O espaço de fotos da sua conta acabou. Apague fotos que não precisa mais para liberar espaço.',
  limite: 'Muitas fotos em pouco tempo. Espere alguns minutos e tente de novo.',
  desligado: 'O envio de fotos ainda não está ligado.',
  dia: 'Escolha um dia do diário até hoje.',
  planoDasFotos: MENSAGEM_DE_FOTOS_DO_PLANO,
} as const;

const arquivo = z
  .instanceof(File)
  .refine((f) => f.size > 0, MENSAGENS_DAS_FOTOS.estrutura)
  .refine((f) => f.size <= TAMANHO_MAXIMO, MENSAGENS_DAS_FOTOS.grande);

/** Dia do diário (#72). Sem o campo, a foto vai para hoje, como antes. */
export const diaDaFotoSchema = z.preprocess(
  (v) => (v === null || v === '' ? undefined : v),
  z.string().trim().refine(ehDataValida, MENSAGENS_DAS_FOTOS.dia).optional(),
);

export const envioSchema = z.object({ foto: arquivo, miniatura: arquivo, dia: diaDaFotoSchema });

const MENSAGEM_DO_MOTIVO: Record<MotivoDaRecusa, string> = {
  tipo: MENSAGENS_DAS_FOTOS.formato,
  estrutura: MENSAGENS_DAS_FOTOS.estrutura,
  animacao: MENSAGENS_DAS_FOTOS.animacao,
  grande_demais: MENSAGENS_DAS_FOTOS.dimensoes,
};

/** Confere e limpa um arquivo. O tamanho já foi conferido antes de ler os bytes. */
export async function conferirArquivo(
  f: File,
): Promise<{ ok: true; imagem: ImagemLimpa } | { ok: false; erro: string }> {
  const r = limparImagem(new Uint8Array(await f.arrayBuffer()));
  return r.ok ? r : { ok: false, erro: MENSAGEM_DO_MOTIVO[r.motivo] };
}

/**
 * O pedido veio da própria app? Confere o Origin contra o host do pedido.
 * Sem Origin, recusa: todo navegador atual manda Origin num POST.
 */
export function origemDaPropriaApp(headers: Headers): boolean {
  const origem = headers.get('origin');
  const host = headers.get('x-forwarded-host') ?? headers.get('host');
  if (!origem || !host) return false;
  try {
    return new URL(origem).host === host;
  } catch {
    return false;
  }
}
