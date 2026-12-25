import 'server-only';
import { randomBytes } from 'node:crypto';
import { requireSession } from '@/auth/require-session';
import { countPhotoUpload, uploadPhoto, canUploadPhoto } from '@/domain/rules/photos';
import { storage } from '@/infra/storage';
import { data } from '@/infra/data';
import { todayInSaoPaulo } from '@/lib/dates';
import { MAX_BODY, PHOTOS_MESSAGES, checkFile, uploadSchema, ownAppOrigin } from '../validation';

// POST /obras/[id]/fotos/enviar (multipart: photo and thumbnail, already shrunk on the
// phone). Route handler and not Server Action: the default Server Action limit is
// 1 MB. The photo is only saved after checking session, origin, size, upload rate limit,
// type by the bytes, active project and quota.

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function response(body: object, status: number): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}
const error = (message: string, status: number) => response({ erro: message }, status);

/** Random-only key, with no company or file name. */
const newKey = () => `f/${randomBytes(32).toString('base64url')}`;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!ownAppOrigin(request.headers)) return error(PHOTOS_MESSAGES.origem, 403);
  const size = Number(request.headers.get('content-length') ?? NaN);
  if (!Number.isFinite(size) || size > MAX_BODY) return error(PHOTOS_MESSAGES.grande, 413);

  const store = storage();
  if (!store) return error(PHOTOS_MESSAGES.desligado, 503);

  const attempts = data().loginAttempts;
  if (!(await canUploadPhoto(attempts, session.userId))) return error(PHOTOS_MESSAGES.limite, 429);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return error(PHOTOS_MESSAGES.estrutura, 400);
  }
  const fields = uploadSchema.safeParse({
    foto: form.get('foto'),
    miniatura: form.get('miniatura'),
    dia: form.get('dia'),
  });
  if (!fields.success) return error(fields.error.issues[0]?.message ?? PHOTOS_MESSAGES.estrutura, 400);

  // Counts the upload before reading the bytes: whoever sends junk also spends the limit.
  await countPhotoUpload(attempts, session.userId);
  const photo = await checkFile(fields.data.foto);
  if (!photo.ok) return error(photo.error, 400);
  const thumbnail = await checkFile(fields.data.miniatura);
  if (!thumbnail.ok) return error(PHOTOS_MESSAGES.miniatura, 400);

  const { id } = await params;
  const today = todayInSaoPaulo();
  const upload = {
    projectId: id,
    diaryDate: fields.data.dia ?? today,
    today,
    photo: photo.image,
    thumbnail: thumbnail.image,
  };
  const r = await data().forCompany(session, (repos) =>
    uploadPhoto(repos, store, upload, newKey, (m) => console.warn(m)),
  );
  switch (r.status) {
    case 'enviada':
      return response({ id: r.photoRecord.id }, 201);
    case 'sem_obra':
      return error(PHOTOS_MESSAGES.semObra, 404);
    case 'dia_invalido':
      return error(PHOTOS_MESSAGES.dia, 400);
    case 'cota_cheia':
      return error(PHOTOS_MESSAGES.cota, 507);
    case 'grande_demais':
      return error(PHOTOS_MESSAGES.grande, 413);
    case 'miniatura_invalida':
      return error(PHOTOS_MESSAGES.miniatura, 400);
    // 400: trying again does not help; the screen shows the message and does not repeat.
    case 'limite_do_plano':
      return error(PHOTOS_MESSAGES.planoDasFotos, 400);
  }
}
