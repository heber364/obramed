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
import { createMemoryStorage } from '@/infra/memory/memory-storage';
import { createMemoryData } from '@/infra/memory/memory-data';

async function account(d: ReturnType<typeof createMemoryData>) {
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

async function scenario() {
  const d = createMemoryData();
  const store = createMemoryStorage();
  const ctx = await account(d);
  const project = await d.forCompany(ctx, (r) => r.projects.create({ name: 'Casa Teste' }));
  return { d, store, ctx, project };
}

const image = (size: number, width = 2048, height = 1536): ImagemConferida => ({
  type: 'image/jpeg',
  bytes: new Uint8Array(size).fill(7),
  width: width,
  height: height,
});
const TODAY = '2026-12-11';
const DAY = { diaryDate: TODAY, today: TODAY };
const newKey = () => `f/${randomBytes(32).toString('base64url')}`;

async function readValue(stream: ReadableStream<Uint8Array>) {
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

describe('upload photo', () => {
  it('on Free, stops at 30 photos per project, without writing to storage; on Pro, continues', async () => {
    const { d, store, ctx, project } = await scenario();
    const submit = () =>
      d.forCompany(ctx, (repos) =>
        uploadPhoto(
          repos,
          store,
          { projectId: project.id, ...DAY, photo: image(300), thumbnail: image(20, 400, 300) },
          newKey,
        ),
      );
    for (let i = 0; i < PHOTOS_PER_PROJECT_ON_FREE; i++) expect((await submit()).status).toBe('enviada');
    const keysBefore = store.keys().length;
    expect(await submit()).toEqual({ status: 'limite_do_plano', limit: PHOTOS_PER_PROJECT_ON_FREE });
    expect(store.keys()).toHaveLength(keysBefore);

    d.changeSubscription(ctx.companyId, {
      plan: 'pro',
      status: 'teste',
      trialEndsAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      paidUntil: null,
    });
    expect((await submit()).status).toBe('enviada');
  });

  it('writes photo and thumbnail to storage and the row to the database', async () => {
    const { d, store, ctx, project } = await scenario();
    const r = await d.forCompany(ctx, (repos) =>
      uploadPhoto(
        repos,
        store,
        { projectId: project.id, ...DAY, photo: image(3000), thumbnail: image(200, 400, 300) },
        newKey,
      ),
    );
    expect(r.status).toBe('enviada');
    if (r.status !== 'enviada') return;
    expect(r.photoRecord).toMatchObject({
      projectId: project.id,
      size: 3000,
      thumbnailSize: 200,
      width: 2048,
    });
    expect(r.photoRecord.key).toMatch(/^f\/[A-Za-z0-9_-]{43}$/);
    expect(r.photoRecord.thumbnailKey).toBe(`${r.photoRecord.key}-m`);
    expect(store.keys().sort()).toEqual([r.photoRecord.key, r.photoRecord.thumbnailKey].sort());
    const object = await store.read(r.photoRecord.key);
    expect(object?.size).toBe(3000);
    expect(await readValue(object!.bytes)).toEqual(new Uint8Array(3000).fill(7));
  });

  it('an archived project, of another company or one that does not exist receives no photo and nothing goes to storage', async () => {
    const { d, store, ctx, project } = await scenario();
    const other = await account(d);
    const ofOther = await d.forCompany(other, (r) => r.projects.create({ name: 'Obra da outra' }));
    await d.forCompany(ctx, (r) => r.projects.archive(project.id));
    for (const projectId of [project.id, ofOther.id, randomUUID()]) {
      const r = await d.forCompany(ctx, (repos) =>
        uploadPhoto(
          repos,
          store,
          { projectId: projectId, ...DAY, photo: image(100), thumbnail: image(10, 100, 75) },
          newKey,
        ),
      );
      expect(r).toEqual({ status: 'sem_obra' });
    }
    expect(store.keys()).toEqual([]);
  });

  it('refuses a thumbnail larger than 512 px or larger than the photo', async () => {
    const { d, store, ctx, project } = await scenario();
    for (const thumbnail of [image(10, 600, 400), image(10, 400, 513), image(10, 400, 300)]) {
      const r = await d.forCompany(ctx, (repos) =>
        uploadPhoto(
          repos,
          store,
          { projectId: project.id, ...DAY, photo: image(100, 320, 240), thumbnail: thumbnail },
          newKey,
        ),
      );
      expect(r).toEqual({ status: 'miniatura_invalida' });
    }
    expect(store.keys()).toEqual([]);
  });

  it('refuses when the photo would go over the company quota, counting the thumbnail', async () => {
    const { d, store, ctx, project } = await scenario();
    // Fills almost the whole quota without writing real bytes.
    await d.forCompany(ctx, (r) =>
      r.photos.create({
        projectId: project.id,
        key: newKey(),
        thumbnailKey: 'x',
        type: 'image/jpeg',
        thumbnailType: 'image/jpeg',
        size: QUOTA_PER_COMPANY - 1000,
        thumbnailSize: 0,
        width: 10,
        height: 10,
        diaryDate: TODAY,
      }),
    );
    const submit = (photo: number, mini: number) =>
      d.forCompany(ctx, (repos) =>
        uploadPhoto(
          repos,
          store,
          { projectId: project.id, ...DAY, photo: image(photo), thumbnail: image(mini, 400, 300) },
          newKey,
        ),
      );
    expect(await submit(900, 101)).toEqual({ status: 'cota_cheia' });
    expect(store.keys()).toEqual([]);
    expect((await submit(900, 100)).status).toBe('enviada');
  });

  it('if something fails after the first write, deletes what it wrote and passes the error on', async () => {
    const { d, store, ctx, project } = await scenario();
    const storeFailingOnThumbnail = {
      ...store,
      write: async (key: string, bytes: Uint8Array, type: ImagemConferida['type']) => {
        if (key.endsWith('-m')) throw new Error('fora do ar');
        await store.write(key, bytes, type);
      },
    };
    await expect(
      d.forCompany(ctx, (repos) =>
        uploadPhoto(
          repos,
          storeFailingOnThumbnail,
          { projectId: project.id, ...DAY, photo: image(10), thumbnail: image(5, 400, 300) },
          newKey,
        ),
      ),
    ).rejects.toThrow('fora do ar');
    expect(store.keys()).toEqual([]);
    expect(await d.forCompany(ctx, (repos) => repos.photos.list(project.id))).toEqual([]);
  });

  it('if even deleting fails, only the key goes to the notice', async () => {
    const { d, store, ctx, project } = await scenario();
    const key = newKey();
    const notices: string[] = [];
    const brokenStore = {
      ...store,
      write: async (c: string, bytes: Uint8Array, type: ImagemConferida['type']) => {
        if (c.endsWith('-m')) throw new Error('fora do ar');
        await store.write(c, bytes, type);
      },
      delete: async () => Promise.reject(new Error('fora do ar')),
    };
    await expect(
      d.forCompany(ctx, (repos) =>
        uploadPhoto(
          repos,
          brokenStore,
          { projectId: project.id, ...DAY, photo: image(10), thumbnail: image(5, 400, 300) },
          () => key,
          (m) => notices.push(m),
        ),
      ),
    ).rejects.toThrow();
    expect(notices).toEqual([`foto órfã no armazenamento: ${key}`, `foto órfã no armazenamento: ${key}-m`]);
  });
});

describe('read and delete photo', () => {
  it('reads the photo of the active project and hides the one of an archived project', async () => {
    const { d, store, ctx, project } = await scenario();
    const r = await d.forCompany(ctx, (repos) =>
      uploadPhoto(
        repos,
        store,
        { projectId: project.id, ...DAY, photo: image(10), thumbnail: image(5, 400, 300) },
        newKey,
      ),
    );
    if (r.status !== 'enviada') throw new Error(r.status);
    expect(await d.forCompany(ctx, (repos) => photoToRead(repos, r.photoRecord.id))).toMatchObject({
      key: r.photoRecord.key,
      type: 'image/jpeg',
    });
    const other = await account(d);
    expect(await d.forCompany(other, (repos) => photoToRead(repos, r.photoRecord.id))).toBeUndefined();
    await d.forCompany(ctx, (repos) => repos.projects.archive(project.id));
    expect(await d.forCompany(ctx, (repos) => photoToRead(repos, r.photoRecord.id))).toBeUndefined();
  });

  it('deleting marks it in the database and deletes both objects; another company does not delete', async () => {
    const { d, store, ctx, project } = await scenario();
    const r = await d.forCompany(ctx, (repos) =>
      uploadPhoto(
        repos,
        store,
        { projectId: project.id, ...DAY, photo: image(10), thumbnail: image(5, 400, 300) },
        newKey,
      ),
    );
    if (r.status !== 'enviada') throw new Error(r.status);
    const other = await account(d);
    expect(await d.forCompany(other, (repos) => deletePhoto(repos, store, r.photoRecord.id))).toBe(false);
    expect(store.keys()).toHaveLength(2);
    expect(await d.forCompany(ctx, (repos) => deletePhoto(repos, store, r.photoRecord.id))).toBe(true);
    expect(store.keys()).toEqual([]);
    expect(await d.forCompany(ctx, (repos) => photoToRead(repos, r.photoRecord.id))).toBeUndefined();
    expect(await d.forCompany(ctx, (repos) => deletePhoto(repos, store, r.photoRecord.id))).toBe(false);
  });
});

describe('upload limit', () => {
  it(`allows ${UPLOADS_PER_WINDOW} uploads per person in the window and releases afterwards`, async () => {
    const d = createMemoryData();
    const person = randomUUID();
    const other = randomUUID();
    for (let i = 0; i < UPLOADS_PER_WINDOW; i++) {
      expect(await canUploadPhoto(d.loginAttempts, person)).toBe(true);
      await countPhotoUpload(d.loginAttempts, person);
    }
    expect(await canUploadPhoto(d.loginAttempts, person)).toBe(false);
    expect(await canUploadPhoto(d.loginAttempts, other)).toBe(true);
    const after = new Date(Date.now() + UPLOAD_WINDOW_MS + 60_000);
    expect(await canUploadPhoto(d.loginAttempts, person, after)).toBe(true);
  });
});

describe('photo tied to the diary day (issue 72)', () => {
  const submission = (projectId: string, diaryDate: string) => ({
    projectId,
    diaryDate,
    today: TODAY,
    photo: image(10),
    thumbnail: image(5, 400, 300),
  });

  it('stores the open diary day, not today', async () => {
    const { d, store, ctx, project } = await scenario();
    const r = await d.forCompany(ctx, (repos) =>
      uploadPhoto(repos, store, submission(project.id, '2026-12-10'), newKey),
    );
    expect(r.status === 'enviada' && r.photoRecord.diaryDate).toBe('2026-12-10');
  });

  it('refuses a future day or before 2000, without writing to storage', async () => {
    const { d, store, ctx, project } = await scenario();
    for (const day of ['2026-12-12', '1999-12-31']) {
      const r = await d.forCompany(ctx, (repos) =>
        uploadPhoto(repos, store, submission(project.id, day), newKey),
      );
      expect(r).toEqual({ status: 'dia_invalido' });
    }
    expect(store.keys()).toEqual([]);
  });

  it('moves the photo to another day of the same project', async () => {
    const { d, store, ctx, project } = await scenario();
    const r = await d.forCompany(ctx, (repos) =>
      uploadPhoto(repos, store, submission(project.id, TODAY), newKey),
    );
    if (r.status !== 'enviada') throw new Error('não enviou');
    const move = (projectId: string, day: string) =>
      d.forCompany(ctx, (repos) => movePhotoToDay(repos, projectId, r.photoRecord.id, day, TODAY));
    expect(await move(project.id, '2026-12-12')).toBe('dia_invalido');
    expect(await move(randomUUID(), '2026-12-09')).toBe('sem_foto');
    expect(await move(project.id, '2026-12-09')).toBe('movida');
    const readOne = await d.forCompany(ctx, (repos) => repos.photos.find(r.photoRecord.id));
    expect(readOne?.diaryDate).toBe('2026-12-09');
  });

  it('does not move a photo of an archived project or of another company', async () => {
    const { d, store, ctx, project } = await scenario();
    const r = await d.forCompany(ctx, (repos) =>
      uploadPhoto(repos, store, submission(project.id, TODAY), newKey),
    );
    if (r.status !== 'enviada') throw new Error('não enviou');
    const other = await account(d);
    expect(
      await d.forCompany(other, (repos) =>
        movePhotoToDay(repos, project.id, r.photoRecord.id, '2026-12-09', TODAY),
      ),
    ).toBe('sem_foto');
    await d.forCompany(ctx, (repos) => repos.projects.archive(project.id));
    expect(
      await d.forCompany(ctx, (repos) =>
        movePhotoToDay(repos, project.id, r.photoRecord.id, '2026-12-09', TODAY),
      ),
    ).toBe('sem_foto');
  });
});

describe('tie the form photos to the saved day (issue 72)', () => {
  const submission = (projectId: string, diaryDate: string) => ({
    projectId,
    diaryDate,
    today: TODAY,
    photo: image(3000),
    thumbnail: image(200, 400, 300),
  });

  it('takes the photos to the saved day, without counting repeated ones or those that do not exist', async () => {
    const { d, store, ctx, project } = await scenario();
    const ids = await d.forCompany(ctx, async (repos) => {
      const ids: string[] = [];
      for (const day of [TODAY, '2026-12-10']) {
        const r = await uploadPhoto(repos, store, submission(project.id, day), newKey);
        if (r.status !== 'enviada') throw new Error('não enviou');
        ids.push(r.photoRecord.id);
      }
      return ids;
    });
    const enabled = await d.forCompany(ctx, (repos) =>
      attachPhotosToDay(repos, project.id, [...ids, ids[0]!, randomUUID()], '2026-12-09', TODAY),
    );
    expect(enabled).toBe(2);
    const days = await d.forCompany(ctx, async (repos) =>
      Promise.all(ids.map(async (id) => (await repos.photos.find(id))?.diaryDate)),
    );
    expect(days).toEqual(['2026-12-09', '2026-12-09']);
  });

  it('does not touch a photo of another project nor take it to a future day', async () => {
    const { d, store, ctx, project } = await scenario();
    const other = await d.forCompany(ctx, (r) => r.projects.create({ name: 'Outra obra' }));
    const r = await d.forCompany(ctx, (repos) =>
      uploadPhoto(repos, store, submission(other.id, TODAY), newKey),
    );
    if (r.status !== 'enviada') throw new Error('não enviou');
    expect(
      await d.forCompany(ctx, (repos) =>
        attachPhotosToDay(repos, project.id, [r.photoRecord.id], TODAY, TODAY),
      ),
    ).toBe(0);
    expect(
      await d.forCompany(ctx, (repos) =>
        attachPhotosToDay(repos, other.id, [r.photoRecord.id], '2026-12-12', TODAY),
      ),
    ).toBe(0);
    expect((await d.forCompany(ctx, (repos) => repos.photos.find(r.photoRecord.id)))?.diaryDate).toBe(TODAY);
  });
});
