import { z } from 'zod';
import { MAX_SIZE } from '@/domain/rules/photos';
import { isValidDate } from '@/lib/dates';
import { MENSAGEM_DE_FOTOS_DO_PLANO } from '@/app/plans/helpers';
import { photos as T } from '@/i18n/pt-BR/photos';
import { cleanImage, type CleanImage, type RejectionReason } from '@/lib/images';

/** Whole upload body: Vercel refuses above 4.5 MB. */
export const MAX_BODY = 4_500_000;

export const PHOTOS_MESSAGES = {
  origem: T.serverErrors.origin,
  grande: T.serverErrors.tooBig,
  formato: T.serverErrors.format,
  estrutura: T.serverErrors.structure,
  animacao: T.serverErrors.animated,
  dimensoes: T.serverErrors.dimensions,
  miniatura: T.serverErrors.thumbnail,
  semObra: T.serverErrors.noProject,
  cota: T.serverErrors.quota,
  limite: T.serverErrors.rateLimit,
  desligado: T.serverErrors.disabled,
  dia: T.serverErrors.day,
  planoDasFotos: MENSAGEM_DE_FOTOS_DO_PLANO,
} as const;

const file = z
  .instanceof(File)
  .refine((f) => f.size > 0, PHOTOS_MESSAGES.estrutura)
  .refine((f) => f.size <= MAX_SIZE, PHOTOS_MESSAGES.grande);

/** Diary day (#72). Without the field, the photo goes to today, as before. */
export const photoDaySchema = z.preprocess(
  (v) => (v === null || v === '' ? undefined : v),
  z.string().trim().refine(isValidDate, PHOTOS_MESSAGES.dia).optional(),
);

export const uploadSchema = z.object({ foto: file, miniatura: file, dia: photoDaySchema });

const REASON_MESSAGE: Record<RejectionReason, string> = {
  type: PHOTOS_MESSAGES.formato,
  structure: PHOTOS_MESSAGES.estrutura,
  animation: PHOTOS_MESSAGES.animacao,
  too_large: PHOTOS_MESSAGES.dimensoes,
};

/** Checks and cleans a file. The size was already checked before reading the bytes. */
export async function checkFile(
  f: File,
): Promise<{ ok: true; image: CleanImage } | { ok: false; error: string }> {
  const r = cleanImage(new Uint8Array(await f.arrayBuffer()));
  return r.ok ? r : { ok: false, error: REASON_MESSAGE[r.reason] };
}

/**
 * Did the request come from the app itself? Checks the Origin against the request host.
 * Without Origin, refuses: every current browser sends Origin on a POST.
 */
export function ownAppOrigin(headers: Headers): boolean {
  const origin = headers.get('origin');
  const host = headers.get('x-forwarded-host') ?? headers.get('host');
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
