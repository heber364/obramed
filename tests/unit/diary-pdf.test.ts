import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  diasRegistrados,
  generateDiaryPdf,
  fileName,
  daySummary,
} from '@/app/(app)/obras/[id]/diario/pdf/diary-pdf';
import { diaryPdfRequest } from '@/app/(app)/obras/[id]/diario/pdf/validation';
import type { Photo } from '@/domain/entities';
import {
  MAX_DAYS_IN_PDF,
  PHOTOS_PER_DAY_IN_PDF,
  jobTitlesOfDay,
  readPdfPhotos,
  lineWithNames,
  buildPdfDiary,
  resolvePdfPeriod,
  labelForTwoDates,
  weekOf,
  type PdfDiary,
  type PdfPeriod,
} from '@/domain/rules/diary-pdf';
import { createMemoryStorage } from '@/infra/memory/memory-storage';
import { createMemoryData } from '@/infra/memory/memory-data';
import { JPEG_WITH_EXIF } from './images.fixtures';

const NOW = new Date('2026-12-16T21:10:00Z');
const DAY_MS = 86_400_000;
const JPEG = Uint8Array.from(Buffer.from(JPEG_WITH_EXIF, 'base64'));

// Reads the text of an uncompressed PDF, as in financial-pdf.test.ts.
function pdfText(bytes: Uint8Array): string {
  const pdf = new TextDecoder('latin1').decode(bytes);
  const win1252 = new TextDecoder('windows-1252');
  return [...pdf.matchAll(/\[([^\]]*)\]\s*TJ/g)]
    .map((m) => {
      const hex = [...(m[1] ?? '').matchAll(/<([0-9a-f]*)>/gi)].map((h) => h[1]).join('');
      return win1252.decode(Uint8Array.from(hex.match(/../g) ?? [], (b) => parseInt(b, 16)));
    })
    .join(' ');
}

function period(from: string, to: string): PdfPeriod {
  return { from: from, to: to, label: labelForTwoDates(from, to), fileSuffix: `${from}-a-${to}` };
}

describe('diary PDF period', () => {
  it('day, week from Sunday to Saturday and month of the open day', () => {
    expect(resolvePdfPeriod({ choice: 'dia', day: '2026-12-15' })).toEqual({
      from: '2026-12-15',
      to: '2026-12-15',
      label: '15/12/2026',
      fileSuffix: '2026-12-15',
    });
    expect(weekOf('2026-12-15')).toEqual({ from: '2026-12-13', to: '2026-12-19' });
    expect(weekOf('2026-12-13')).toEqual({ from: '2026-12-13', to: '2026-12-19' });
    expect(resolvePdfPeriod({ choice: 'semana', day: '2026-12-31' })).toMatchObject({
      from: '2026-12-27',
      to: '2027-01-02',
      label: '27/12/2026 a 02/01/2027',
    });
    expect(resolvePdfPeriod({ choice: 'mes', day: '2026-02-10' })).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
      label: 'Fevereiro 2026',
      fileSuffix: '2026-02',
    });
  });

  it('picking dates goes up to 31 days; more than that gives a clear error', () => {
    expect(
      resolvePdfPeriod({ choice: 'datas', day: '2026-12-15', from: '2026-12-01', to: '2026-12-31' }),
    ).toMatchObject({ from: '2026-12-01', to: '2026-12-31', label: '01/12 a 31/12/2026' });
    expect(MAX_DAYS_IN_PDF).toBe(31);
    expect(
      resolvePdfPeriod({ choice: 'datas', day: '2026-12-15', from: '2026-11-30', to: '2026-12-31' }),
    ).toEqual({ error: 'periodo-longo' });
    expect(
      resolvePdfPeriod({ choice: 'datas', day: '2026-12-15', from: '2026-12-10', to: '2026-12-01' }),
    ).toEqual({ error: 'datas-invertidas' });
    expect(
      resolvePdfPeriod({ choice: 'datas', day: '2026-12-15', from: '2026-02-30', to: '2026-03-01' }),
    ).toEqual({ error: 'datas-invalidas' });
    expect(resolvePdfPeriod({ choice: 'datas', day: '2026-12-15' })).toEqual({
      error: 'datas-invalidas',
    });
    expect(resolvePdfPeriod({ choice: 'dia', day: '2026-13-01' })).toEqual({ error: 'datas-invalidas' });
  });

  it('the URL is checked with zod', () => {
    expect(diaryPdfRequest.safeParse({ periodo: 'mes', dia: '2026-12-15', fotos: '1' }).success).toBe(true);
    expect(diaryPdfRequest.safeParse({ periodo: 'ano', dia: '2026-12-15' }).success).toBe(false);
    expect(diaryPdfRequest.safeParse({ periodo: 'dia', dia: "'; drop table" }).success).toBe(false);
    expect(diaryPdfRequest.safeParse({ periodo: 'dia', dia: '2026-12-15', nomes: 'sim' }).success).toBe(
      false,
    );
  });
});

describe('crew in the PDF', () => {
  const attendance = [
    { memberId: 'p1', jobTitle: 'Pedreiro' },
    { memberId: 'p2', jobTitle: 'Servente' },
    { memberId: 'p3', jobTitle: 'pedreiro' },
  ];

  it('no names, only the role, the most numerous first', () => {
    expect(jobTitlesOfDay(attendance)).toEqual([
      { jobTitle: 'Pedreiro', count: 2 },
      { jobTitle: 'Servente', count: 1 },
    ]);
  });

  it('with names only when asked, and whoever came unregistered becomes helper', () => {
    const names = new Map([
      ['p1', 'Ana'],
      ['p2', 'Bruno'],
    ]);
    expect(lineWithNames(attendance, names, 5)).toBe(
      'Ana (pedreiro), Bruno (servente), pedreiro e 2 ajudantes',
    );
    expect(lineWithNames([], names, 3)).toBe('');
  });

  it('day block texts and file name', () => {
    expect(daySummary({ weather: 'sol', crewSize: 6 })).toBe('Sol · 6 na obra');
    expect(daySummary({ weather: 'chuva_forte', crewSize: 0 })).toBe('Chuva forte · ninguém na obra');
    expect(diasRegistrados(1)).toBe('1 dia registrado');
    expect(diasRegistrados(12)).toBe('12 dias registrados');
    expect(fileName('Casa Rua das Acácias / Bloco 2', '2026-12')).toBe(
      'diario-casa-rua-das-acacias-bloco-2-2026-12.pdf',
    );
    expect(fileName('🏠', '2026-12-15')).toBe('diario-obra-2026-12-15.pdf');
  });
});

async function createCompany(d: ReturnType<typeof createMemoryData>, name: string, pro: boolean) {
  const userId = randomUUID();
  const companyId = randomUUID();
  await d.createAccount({
    userId,
    companyId,
    email: `${userId}@teste.invalid`,
    name: `Pessoa da ${name}`,
    passwordHash: 'hash-de-teste',
    companyName: name,
  });
  if (pro)
    d.changeSubscription(companyId, {
      plan: 'pro',
      status: 'ativa',
      trialEndsAt: null,
      paidUntil: new Date(NOW.getTime() + 30 * DAY_MS),
    });
  return { companyId, userId };
}

async function scenario() {
  const d = createMemoryData();
  const a = await createCompany(d, 'Empresa A', true);
  const b = await createCompany(d, 'Empresa B', true);
  const project = await d.forCompany(a, (r) =>
    r.projects.create({ name: 'Casa Teste', startDate: '2026-11-02' }),
  );
  const ana = await d.forCompany(a, (r) => r.crew.create({ name: 'Ana Teste', jobTitle: 'Pedreira' }));
  const bia = await d.forCompany(a, (r) => r.crew.create({ name: 'Bia Teste', jobTitle: 'Pedreira' }));
  // 7 days recorded from 09/12 to 15/12, with 20 photos in total; one day outside the period.
  const photosPerDay = [6, 3, 3, 3, 2, 2, 1];
  for (const [i, n] of photosPerDay.entries()) {
    const data = `2026-12-${String(9 + i).padStart(2, '0')}`;
    const r = await d.forCompany(a, (repos) =>
      repos.diary.create({
        projectId: project.id,
        date: data,
        weather: 'sol',
        crewSize: 3,
        services: `Serviço do dia ${data}`,
      }),
    );
    if (r?.status !== 'salvo') throw new Error('dia não registrado');
    if (i === 0) await d.forCompany(a, (repos) => repos.crew.saveAttendance(r.entry.id, [ana.id, bia.id]));
    for (let f = 0; f < n; f++)
      await d.forCompany(a, (repos) =>
        repos.photos.create({
          projectId: project.id,
          key: `f/${randomUUID()}`,
          thumbnailKey: `m/${randomUUID()}`,
          type: 'image/jpeg',
          thumbnailType: 'image/jpeg',
          size: JPEG.length,
          thumbnailSize: JPEG.length,
          width: 24,
          height: 16,
          diaryDate: data,
        }),
      );
  }
  await d.forCompany(a, (repos) =>
    repos.diary.create({
      projectId: project.id,
      date: '2026-11-20',
      weather: 'chuva',
      crewSize: 1,
      services: 'Fora',
    }),
  );
  return { d, a, b, project };
}

const NO_NAMES = { photos: true, names: false };

describe('building the diary PDF', () => {
  it('only the days of the period, with up to 4 photos per day and the crew by role', async () => {
    const { d, a, project } = await scenario();
    const r = await d.forCompany(a, (repos) =>
      buildPdfDiary(repos, project.id, period('2026-12-01', '2026-12-31'), NO_NAMES, NOW),
    );
    if (r.status !== 'pronto') throw new Error(r.status);
    expect(r.diary.days.map((x) => x.date)).toEqual([
      '2026-12-15',
      '2026-12-14',
      '2026-12-13',
      '2026-12-12',
      '2026-12-11',
      '2026-12-10',
      '2026-12-09',
    ]);
    expect(r.diary.days.at(-1)?.photos).toHaveLength(PHOTOS_PER_DAY_IN_PDF);
    expect(r.diary.totalPhotos).toBe(18);
    expect(r.diary.days.at(-1)?.crewLine).toBe('2 pedreiras e 1 ajudante');
    expect(r.diary.days[0]?.crewLine).toBe('');
    expect(r.diary.generatedAt).toBe('16/12/2026, 18h10');
    expect(JSON.stringify(r.diary)).not.toContain('Ana Teste');
  });

  it('crew names only when marked; no photos when unmarked', async () => {
    const { d, a, project } = await scenario();
    const r = await d.forCompany(a, (repos) =>
      buildPdfDiary(
        repos,
        project.id,
        period('2026-12-09', '2026-12-09'),
        { photos: false, names: true },
        NOW,
      ),
    );
    if (r.status !== 'pronto') throw new Error(r.status);
    expect(r.diary.days[0]?.crewLine).toBe('Ana Teste (pedreira), Bia Teste (pedreira) e 1 ajudante');
    expect(r.diary.totalPhotos).toBe(0);
  });

  it('on Free the rule refuses, even when called directly', async () => {
    const d = createMemoryData();
    const free = await createCompany(d, 'Empresa Grátis', false);
    const project = await d.forCompany(free, (r) => r.projects.create({ name: 'Casa Grátis' }));
    const r = await d.forCompany(free, (repos) =>
      buildPdfDiary(repos, project.id, period('2026-12-01', '2026-12-31'), NO_NAMES, NOW),
    );
    expect(r).toEqual({ status: 'so_pro' });
  });

  it('an expired Pro trial is also Free', async () => {
    const { d, a, project } = await scenario();
    d.changeSubscription(a.companyId, {
      plan: 'pro',
      status: 'teste',
      trialEndsAt: new Date(NOW.getTime() - DAY_MS),
      paidUntil: null,
    });
    const r = await d.forCompany(a, (repos) =>
      buildPdfDiary(repos, project.id, period('2026-12-01', '2026-12-31'), NO_NAMES, NOW),
    );
    expect(r).toEqual({ status: 'so_pro' });
  });

  it("only data of the asking company comes out: A's project, asked by B, does not exist", async () => {
    const { d, b, project } = await scenario();
    const r = await d.forCompany(b, (repos) =>
      buildPdfDiary(repos, project.id, period('2026-12-01', '2026-12-31'), NO_NAMES, NOW),
    );
    expect(r).toEqual({ status: 'sem_obra' });
  });

  it('an archived project does not generate a PDF', async () => {
    const { d, a, project } = await scenario();
    await d.forCompany(a, (r) => r.projects.archive(project.id));
    const r = await d.forCompany(a, (repos) =>
      buildPdfDiary(repos, project.id, period('2026-12-01', '2026-12-31'), NO_NAMES, NOW),
    );
    expect(r).toEqual({ status: 'sem_obra' });
  });
});

function file(id: string, thumbnailType: Photo['thumbnailType'] = 'image/jpeg'): Photo {
  return {
    id,
    companyId: 'empresa-de-teste',
    projectId: 'obra-de-teste',
    key: `f/${id}`,
    thumbnailKey: `m/${id}`,
    type: 'image/jpeg',
    thumbnailType: thumbnailType,
    size: JPEG.length,
    thumbnailSize: JPEG.length,
    width: 24,
    height: 16,
    createdBy: null,
    createdByName: null,
    createdAt: NOW,
    diaryDate: '2026-12-15',
  };
}

describe('PDF photos', () => {
  it('reads the thumbnails; one that is missing or WebP is left out', async () => {
    const store = createMemoryStorage();
    await store.write('m/a', JPEG, 'image/jpeg');
    await store.write('m/c', JPEG, 'image/webp');
    const readOnes = await readPdfPhotos(store, [file('a'), file('b'), file('c', 'image/webp')]);
    expect([...readOnes.keys()]).toEqual(['a']);
    expect(readOnes.get('a')?.bytes).toEqual(JPEG);
  });
});

function testDiary(days: number, photosPerDay: number): PdfDiary {
  return {
    project: 'Casa Rua das Acácias',
    period: period('2026-12-09', '2026-12-15'),
    generatedAt: '16/12/2026, 18h10',
    totalPhotos: days * photosPerDay,
    days: Array.from({ length: days }, (_, i) => ({
      date: `2026-12-${String(15 - i).padStart(2, '0')}`,
      weather: 'sol' as const,
      crewSize: 6,
      crewLine: '1 mestre de obras, 2 pedreiros e 3 ajudantes',
      services: 'Concretagem da laje do 2º andar. Chegaram 40 sacos de cimento. 🧱',
      photos: Array.from({ length: photosPerDay }, (_, f) => file(`d${i}-f${f}`)),
    })),
  };
}

describe('diary PDF', () => {
  it('7 days with 20 photos: opens as a PDF, with the photos embedded and the footer on every page', async () => {
    const d = testDiary(7, 3);
    d.days[0]!.photos = d.days[0]!.photos.slice(0, 2);
    const photos = new Map(d.days.flatMap((x) => x.photos).map((f) => [f.id, { bytes: JPEG }]));
    expect(photos.size).toBe(20);
    const pdf = await generateDiaryPdf(d, photos, { compress: false });
    const raw = new TextDecoder('latin1').decode(pdf.bytes);
    expect(raw.startsWith('%PDF-')).toBe(true);
    // The same image goes in once per photo.
    expect(raw.match(/\/Subtype \/Image/g)).toHaveLength(20);
    const text = pdfText(pdf.bytes);
    expect(text).toContain('Diário de obra');
    expect(text).toContain('Casa Rua das Acácias');
    expect(text).toContain('SEG · 14/12');
    expect(text).toContain('SOL · 6 NA OBRA');
    expect(text).toContain('1 mestre de obras, 2 pedreiros e 3 ajudantes');
    expect(text).toContain('7 dias registrados');
    expect(text).toContain('Não tem valores nem lançamentos.');
    expect(text).toContain(`Página ${pdf.pages} de ${pdf.pages} · OBRAMED`);
    expect(text).not.toContain('R$');
    // Light enough to send on WhatsApp.
    expect(pdf.bytes.length).toBeLessThan(2 * 1024 * 1024);
  });

  it('31 days with 4 photos fit, on several pages', async () => {
    const d = testDiary(31, 4);
    d.days.forEach((x, i) => (x.date = `2026-12-${String(31 - i).padStart(2, '0')}`));
    const photos = new Map(d.days.flatMap((x) => x.photos).map((f) => [f.id, { bytes: JPEG }]));
    const pdf = await generateDiaryPdf(d, photos);
    expect(pdf.pages).toBeGreaterThan(5);
  });

  it('a photo that did not come becomes a "Foto indisponível" box; with no days, it warns', async () => {
    const d = testDiary(1, 2);
    const com = await generateDiaryPdf(d, new Map([['d0-f0', { bytes: new Uint8Array([1, 2, 3]) }]]), {
      compress: false,
    });
    expect(pdfText(com.bytes).match(/Foto indisponível/g)).toHaveLength(2);
    const empty = await generateDiaryPdf({ ...d, days: [], totalPhotos: 0 }, new Map(), {
      compress: false,
    });
    expect(pdfText(empty.bytes)).toContain('Nenhum dia registrado neste período.');
  });
});
