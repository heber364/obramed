import 'server-only';
import { randomBytes } from 'node:crypto';
import { requireSession } from '@/auth/require-session';
import { countPhotoUpload, uploadPhoto, canUploadPhoto } from '@/domain/rules/photos';
import { armazenamento } from '@/infra/storage';
import { dados } from '@/infra/data';
import { todayInSaoPaulo } from '@/lib/dates';
import {
  CORPO_MAXIMO,
  MENSAGENS_DAS_FOTOS,
  conferirArquivo,
  envioSchema,
  origemDaPropriaApp,
} from '../validation';

// POST /obras/[id]/fotos/enviar (multipart: foto e miniatura, já reduzidas no
// celular). Route handler e não Server Action: o limite padrão de Server
// Action é 1 MB. A foto só é gravada depois de conferir sessão, origem,
// tamanho, limite de envios, tipo pelos bytes, obra ativa e cota.

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function resposta(corpo: object, status: number): Response {
  return Response.json(corpo, { status, headers: { 'Cache-Control': 'no-store' } });
}
const erro = (mensagem: string, status: number) => resposta({ erro: mensagem }, status);

/** Chave só aleatória, sem empresa nem nome do arquivo. */
const novaChave = () => `f/${randomBytes(32).toString('base64url')}`;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sessao = await requireSession();
  if (!origemDaPropriaApp(request.headers)) return erro(MENSAGENS_DAS_FOTOS.origem, 403);
  const tamanho = Number(request.headers.get('content-length') ?? NaN);
  if (!Number.isFinite(tamanho) || tamanho > CORPO_MAXIMO) return erro(MENSAGENS_DAS_FOTOS.grande, 413);

  const loja = armazenamento();
  if (!loja) return erro(MENSAGENS_DAS_FOTOS.desligado, 503);

  const tentativas = dados().loginAttempts;
  if (!(await canUploadPhoto(tentativas, sessao.userId))) return erro(MENSAGENS_DAS_FOTOS.limite, 429);

  let formulario: FormData;
  try {
    formulario = await request.formData();
  } catch {
    return erro(MENSAGENS_DAS_FOTOS.estrutura, 400);
  }
  const campos = envioSchema.safeParse({
    foto: formulario.get('foto'),
    miniatura: formulario.get('miniatura'),
    dia: formulario.get('dia'),
  });
  if (!campos.success) return erro(campos.error.issues[0]?.message ?? MENSAGENS_DAS_FOTOS.estrutura, 400);

  // Conta o envio antes de ler os bytes: quem manda lixo também gasta o limite.
  await countPhotoUpload(tentativas, sessao.userId);
  const foto = await conferirArquivo(campos.data.foto);
  if (!foto.ok) return erro(foto.erro, 400);
  const miniatura = await conferirArquivo(campos.data.miniatura);
  if (!miniatura.ok) return erro(MENSAGENS_DAS_FOTOS.miniatura, 400);

  const { id } = await params;
  const hoje = todayInSaoPaulo();
  const envio = {
    projectId: id,
    diaryDate: campos.data.dia ?? hoje,
    today: hoje,
    photo: foto.image,
    thumbnail: miniatura.image,
  };
  const r = await dados().forCompany(sessao, (repos) =>
    uploadPhoto(repos, loja, envio, novaChave, (m) => console.warn(m)),
  );
  switch (r.status) {
    case 'enviada':
      return resposta({ id: r.photoRecord.id }, 201);
    case 'sem_obra':
      return erro(MENSAGENS_DAS_FOTOS.semObra, 404);
    case 'dia_invalido':
      return erro(MENSAGENS_DAS_FOTOS.dia, 400);
    case 'cota_cheia':
      return erro(MENSAGENS_DAS_FOTOS.cota, 507);
    case 'grande_demais':
      return erro(MENSAGENS_DAS_FOTOS.grande, 413);
    case 'miniatura_invalida':
      return erro(MENSAGENS_DAS_FOTOS.miniatura, 400);
    // 400: tentar de novo não adianta; a tela mostra a mensagem e não repete.
    case 'limite_do_plano':
      return erro(MENSAGENS_DAS_FOTOS.planoDasFotos, 400);
  }
}
