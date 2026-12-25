import { randomBytes, randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  QUOTA_PER_COMPANY,
  UPLOADS_PER_WINDOW,
  UPLOAD_WINDOW_MS,
  countPhotoUpload,
  uploadPhoto,
  deletePhoto,
  photoToRead,
  attachPhotosToDay,
  movePhotoToDay,
  canUploadPhoto,
  type ImagemConferida,
} from '@/domain/rules/photos';
import { PHOTOS_PER_PROJECT_ON_FREE } from '@/domain/rules/plans';
import { criarArmazenamentoEmMemoria } from '@/infra/memory/memory-storage';
import { criarDadosEmMemoria } from '@/infra/memory/memory-data';

async function conta(d: ReturnType<typeof criarDadosEmMemoria>) {
  const userId = randomUUID();
  const companyId = randomUUID();
  await d.createAccount({
    userId: userId,
    companyId: companyId,
    email: `${userId}@teste.invalid`,
    name: 'Pessoa de teste',
    passwordHash: 'hash-de-teste',
    companyName: 'Empresa de teste',
  });
  return { companyId, userId };
}

async function cenario() {
  const d = criarDadosEmMemoria();
  const loja = criarArmazenamentoEmMemoria();
  const ctx = await conta(d);
  const obra = await d.forCompany(ctx, (r) => r.projects.create({ name: 'Casa Teste' }));
  return { d, loja, ctx, obra };
}

const imagem = (tamanho: number, largura = 2048, altura = 1536): ImagemConferida => ({
  type: 'image/jpeg',
  bytes: new Uint8Array(tamanho).fill(7),
  width: largura,
  height: altura,
});
const HOJE = '2026-12-11';
const DIA = { diaryDate: HOJE, today: HOJE };
const novaChave = () => `f/${randomBytes(32).toString('base64url')}`;

async function ler(stream: ReadableStream<Uint8Array>) {
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

describe('enviar foto', () => {
  it('no Grátis, para em 30 fotos por obra, sem gravar no armazenamento; no Pro, segue', async () => {
    const { d, loja, ctx, obra } = await cenario();
    const enviar = () =>
      d.forCompany(ctx, (repos) =>
        uploadPhoto(
          repos,
          loja,
          { projectId: obra.id, ...DIA, photo: imagem(300), thumbnail: imagem(20, 400, 300) },
          novaChave,
        ),
      );
    for (let i = 0; i < PHOTOS_PER_PROJECT_ON_FREE; i++) expect((await enviar()).status).toBe('enviada');
    const chavesAntes = loja.chaves().length;
    expect(await enviar()).toEqual({ status: 'limite_do_plano', limit: PHOTOS_PER_PROJECT_ON_FREE });
    expect(loja.chaves()).toHaveLength(chavesAntes);

    d.mudarAssinatura(ctx.companyId, {
      plan: 'pro',
      status: 'teste',
      trialEndsAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      paidUntil: null,
    });
    expect((await enviar()).status).toBe('enviada');
  });

  it('grava foto e miniatura no armazenamento e a linha no banco', async () => {
    const { d, loja, ctx, obra } = await cenario();
    const r = await d.forCompany(ctx, (repos) =>
      uploadPhoto(
        repos,
        loja,
        { projectId: obra.id, ...DIA, photo: imagem(3000), thumbnail: imagem(200, 400, 300) },
        novaChave,
      ),
    );
    expect(r.status).toBe('enviada');
    if (r.status !== 'enviada') return;
    expect(r.photoRecord).toMatchObject({ projectId: obra.id, size: 3000, thumbnailSize: 200, width: 2048 });
    expect(r.photoRecord.key).toMatch(/^f\/[A-Za-z0-9_-]{43}$/);
    expect(r.photoRecord.thumbnailKey).toBe(`${r.photoRecord.key}-m`);
    expect(loja.chaves().sort()).toEqual([r.photoRecord.key, r.photoRecord.thumbnailKey].sort());
    const objeto = await loja.read(r.photoRecord.key);
    expect(objeto?.size).toBe(3000);
    expect(await ler(objeto!.bytes)).toEqual(new Uint8Array(3000).fill(7));
  });

  it('obra arquivada, de outra empresa ou que não existe não recebe foto e nada vai para o armazenamento', async () => {
    const { d, loja, ctx, obra } = await cenario();
    const outra = await conta(d);
    const daOutra = await d.forCompany(outra, (r) => r.projects.create({ name: 'Obra da outra' }));
    await d.forCompany(ctx, (r) => r.projects.archive(obra.id));
    for (const obraId of [obra.id, daOutra.id, randomUUID()]) {
      const r = await d.forCompany(ctx, (repos) =>
        uploadPhoto(
          repos,
          loja,
          { projectId: obraId, ...DIA, photo: imagem(100), thumbnail: imagem(10, 100, 75) },
          novaChave,
        ),
      );
      expect(r).toEqual({ status: 'sem_obra' });
    }
    expect(loja.chaves()).toEqual([]);
  });

  it('recusa miniatura maior que 512 px ou maior que a foto', async () => {
    const { d, loja, ctx, obra } = await cenario();
    for (const miniatura of [imagem(10, 600, 400), imagem(10, 400, 513), imagem(10, 400, 300)]) {
      const r = await d.forCompany(ctx, (repos) =>
        uploadPhoto(
          repos,
          loja,
          { projectId: obra.id, ...DIA, photo: imagem(100, 320, 240), thumbnail: miniatura },
          novaChave,
        ),
      );
      expect(r).toEqual({ status: 'miniatura_invalida' });
    }
    expect(loja.chaves()).toEqual([]);
  });

  it('recusa quando a foto passaria da cota da empresa, contando a miniatura', async () => {
    const { d, loja, ctx, obra } = await cenario();
    // Enche quase toda a cota sem gravar bytes de verdade.
    await d.forCompany(ctx, (r) =>
      r.photos.create({
        projectId: obra.id,
        key: novaChave(),
        thumbnailKey: 'x',
        type: 'image/jpeg',
        thumbnailType: 'image/jpeg',
        size: QUOTA_PER_COMPANY - 1000,
        thumbnailSize: 0,
        width: 10,
        height: 10,
        diaryDate: HOJE,
      }),
    );
    const enviar = (foto: number, mini: number) =>
      d.forCompany(ctx, (repos) =>
        uploadPhoto(
          repos,
          loja,
          { projectId: obra.id, ...DIA, photo: imagem(foto), thumbnail: imagem(mini, 400, 300) },
          novaChave,
        ),
      );
    expect(await enviar(900, 101)).toEqual({ status: 'cota_cheia' });
    expect(loja.chaves()).toEqual([]);
    expect((await enviar(900, 100)).status).toBe('enviada');
  });

  it('se algo falha depois da primeira gravação, apaga o que gravou e repassa o erro', async () => {
    const { d, loja, ctx, obra } = await cenario();
    const lojaQueFalhaNaMiniatura = {
      ...loja,
      write: async (chave: string, bytes: Uint8Array, tipo: ImagemConferida['type']) => {
        if (chave.endsWith('-m')) throw new Error('fora do ar');
        await loja.write(chave, bytes, tipo);
      },
    };
    await expect(
      d.forCompany(ctx, (repos) =>
        uploadPhoto(
          repos,
          lojaQueFalhaNaMiniatura,
          { projectId: obra.id, ...DIA, photo: imagem(10), thumbnail: imagem(5, 400, 300) },
          novaChave,
        ),
      ),
    ).rejects.toThrow('fora do ar');
    expect(loja.chaves()).toEqual([]);
    expect(await d.forCompany(ctx, (repos) => repos.photos.list(obra.id))).toEqual([]);
  });

  it('se nem apagar der, só a chave vai para o aviso', async () => {
    const { d, loja, ctx, obra } = await cenario();
    const chave = novaChave();
    const avisos: string[] = [];
    const lojaQuebrada = {
      ...loja,
      write: async (c: string, bytes: Uint8Array, tipo: ImagemConferida['type']) => {
        if (c.endsWith('-m')) throw new Error('fora do ar');
        await loja.write(c, bytes, tipo);
      },
      delete: async () => Promise.reject(new Error('fora do ar')),
    };
    await expect(
      d.forCompany(ctx, (repos) =>
        uploadPhoto(
          repos,
          lojaQuebrada,
          { projectId: obra.id, ...DIA, photo: imagem(10), thumbnail: imagem(5, 400, 300) },
          () => chave,
          (m) => avisos.push(m),
        ),
      ),
    ).rejects.toThrow();
    expect(avisos).toEqual([
      `foto órfã no armazenamento: ${chave}`,
      `foto órfã no armazenamento: ${chave}-m`,
    ]);
  });
});

describe('ler e excluir foto', () => {
  it('lê a foto da obra ativa e esconde a de obra arquivada', async () => {
    const { d, loja, ctx, obra } = await cenario();
    const r = await d.forCompany(ctx, (repos) =>
      uploadPhoto(
        repos,
        loja,
        { projectId: obra.id, ...DIA, photo: imagem(10), thumbnail: imagem(5, 400, 300) },
        novaChave,
      ),
    );
    if (r.status !== 'enviada') throw new Error(r.status);
    expect(await d.forCompany(ctx, (repos) => photoToRead(repos, r.photoRecord.id))).toMatchObject({
      key: r.photoRecord.key,
      type: 'image/jpeg',
    });
    const outra = await conta(d);
    expect(await d.forCompany(outra, (repos) => photoToRead(repos, r.photoRecord.id))).toBeUndefined();
    await d.forCompany(ctx, (repos) => repos.projects.archive(obra.id));
    expect(await d.forCompany(ctx, (repos) => photoToRead(repos, r.photoRecord.id))).toBeUndefined();
  });

  it('excluir marca no banco e apaga os dois objetos; outra empresa não exclui', async () => {
    const { d, loja, ctx, obra } = await cenario();
    const r = await d.forCompany(ctx, (repos) =>
      uploadPhoto(
        repos,
        loja,
        { projectId: obra.id, ...DIA, photo: imagem(10), thumbnail: imagem(5, 400, 300) },
        novaChave,
      ),
    );
    if (r.status !== 'enviada') throw new Error(r.status);
    const outra = await conta(d);
    expect(await d.forCompany(outra, (repos) => deletePhoto(repos, loja, r.photoRecord.id))).toBe(false);
    expect(loja.chaves()).toHaveLength(2);
    expect(await d.forCompany(ctx, (repos) => deletePhoto(repos, loja, r.photoRecord.id))).toBe(true);
    expect(loja.chaves()).toEqual([]);
    expect(await d.forCompany(ctx, (repos) => photoToRead(repos, r.photoRecord.id))).toBeUndefined();
    expect(await d.forCompany(ctx, (repos) => deletePhoto(repos, loja, r.photoRecord.id))).toBe(false);
  });
});

describe('limite de envios', () => {
  it(`deixa ${UPLOADS_PER_WINDOW} envios por pessoa na janela e libera depois`, async () => {
    const d = criarDadosEmMemoria();
    const pessoa = randomUUID();
    const outra = randomUUID();
    for (let i = 0; i < UPLOADS_PER_WINDOW; i++) {
      expect(await canUploadPhoto(d.loginAttempts, pessoa)).toBe(true);
      await countPhotoUpload(d.loginAttempts, pessoa);
    }
    expect(await canUploadPhoto(d.loginAttempts, pessoa)).toBe(false);
    expect(await canUploadPhoto(d.loginAttempts, outra)).toBe(true);
    const depois = new Date(Date.now() + UPLOAD_WINDOW_MS + 60_000);
    expect(await canUploadPhoto(d.loginAttempts, pessoa, depois)).toBe(true);
  });
});

describe('foto ligada ao dia do diário (#72)', () => {
  const envio = (projectId: string, diaryDate: string) => ({
    projectId,
    diaryDate,
    today: HOJE,
    photo: imagem(10),
    thumbnail: imagem(5, 400, 300),
  });

  it('grava o dia do diário aberto, não o de hoje', async () => {
    const { d, loja, ctx, obra } = await cenario();
    const r = await d.forCompany(ctx, (repos) =>
      uploadPhoto(repos, loja, envio(obra.id, '2026-12-10'), novaChave),
    );
    expect(r.status === 'enviada' && r.photoRecord.diaryDate).toBe('2026-12-10');
  });

  it('recusa dia futuro ou antes de 2000, sem gravar no armazenamento', async () => {
    const { d, loja, ctx, obra } = await cenario();
    for (const dia of ['2026-12-12', '1999-12-31']) {
      const r = await d.forCompany(ctx, (repos) => uploadPhoto(repos, loja, envio(obra.id, dia), novaChave));
      expect(r).toEqual({ status: 'dia_invalido' });
    }
    expect(loja.chaves()).toEqual([]);
  });

  it('move a foto para outro dia da mesma obra', async () => {
    const { d, loja, ctx, obra } = await cenario();
    const r = await d.forCompany(ctx, (repos) => uploadPhoto(repos, loja, envio(obra.id, HOJE), novaChave));
    if (r.status !== 'enviada') throw new Error('não enviou');
    const mover = (obraId: string, dia: string) =>
      d.forCompany(ctx, (repos) => movePhotoToDay(repos, obraId, r.photoRecord.id, dia, HOJE));
    expect(await mover(obra.id, '2026-12-12')).toBe('dia_invalido');
    expect(await mover(randomUUID(), '2026-12-09')).toBe('sem_foto');
    expect(await mover(obra.id, '2026-12-09')).toBe('movida');
    const lida = await d.forCompany(ctx, (repos) => repos.photos.find(r.photoRecord.id));
    expect(lida?.diaryDate).toBe('2026-12-09');
  });

  it('não move foto de obra arquivada nem de outra empresa', async () => {
    const { d, loja, ctx, obra } = await cenario();
    const r = await d.forCompany(ctx, (repos) => uploadPhoto(repos, loja, envio(obra.id, HOJE), novaChave));
    if (r.status !== 'enviada') throw new Error('não enviou');
    const outra = await conta(d);
    expect(
      await d.forCompany(outra, (repos) =>
        movePhotoToDay(repos, obra.id, r.photoRecord.id, '2026-12-09', HOJE),
      ),
    ).toBe('sem_foto');
    await d.forCompany(ctx, (repos) => repos.projects.archive(obra.id));
    expect(
      await d.forCompany(ctx, (repos) =>
        movePhotoToDay(repos, obra.id, r.photoRecord.id, '2026-12-09', HOJE),
      ),
    ).toBe('sem_foto');
  });
});

describe('ligar as fotos do formulário ao dia salvo (#72)', () => {
  const envio = (projectId: string, diaryDate: string) => ({
    projectId,
    diaryDate,
    today: HOJE,
    photo: imagem(3000),
    thumbnail: imagem(200, 400, 300),
  });

  it('leva as fotos para o dia salvo, sem contar repetidas nem as que não existem', async () => {
    const { d, loja, ctx, obra } = await cenario();
    const ids = await d.forCompany(ctx, async (repos) => {
      const ids: string[] = [];
      for (const dia of [HOJE, '2026-12-10']) {
        const r = await uploadPhoto(repos, loja, envio(obra.id, dia), novaChave);
        if (r.status !== 'enviada') throw new Error('não enviou');
        ids.push(r.photoRecord.id);
      }
      return ids;
    });
    const ligadas = await d.forCompany(ctx, (repos) =>
      attachPhotosToDay(repos, obra.id, [...ids, ids[0]!, randomUUID()], '2026-12-09', HOJE),
    );
    expect(ligadas).toBe(2);
    const dias = await d.forCompany(ctx, async (repos) =>
      Promise.all(ids.map(async (id) => (await repos.photos.find(id))?.diaryDate)),
    );
    expect(dias).toEqual(['2026-12-09', '2026-12-09']);
  });

  it('não mexe em foto de outra obra nem leva para dia futuro', async () => {
    const { d, loja, ctx, obra } = await cenario();
    const outra = await d.forCompany(ctx, (r) => r.projects.create({ name: 'Outra obra' }));
    const r = await d.forCompany(ctx, (repos) => uploadPhoto(repos, loja, envio(outra.id, HOJE), novaChave));
    if (r.status !== 'enviada') throw new Error('não enviou');
    expect(
      await d.forCompany(ctx, (repos) => attachPhotosToDay(repos, obra.id, [r.photoRecord.id], HOJE, HOJE)),
    ).toBe(0);
    expect(
      await d.forCompany(ctx, (repos) =>
        attachPhotosToDay(repos, outra.id, [r.photoRecord.id], '2026-12-12', HOJE),
      ),
    ).toBe(0);
    expect((await d.forCompany(ctx, (repos) => repos.photos.find(r.photoRecord.id)))?.diaryDate).toBe(HOJE);
  });
});
