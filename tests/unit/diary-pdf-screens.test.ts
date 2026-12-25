// Diary PDF screens (issue 74): "Share the diary" sheet, the count of the
// period options and the generate form.
import { randomUUID } from 'node:crypto';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ShareSheet, type ShareProps } from '@/app/(app)/obras/[id]/diario/share-diary';
import {
  pdfAddress,
  PdfForm,
  responseName,
  type ReadyOption,
} from '@/app/(app)/obras/[id]/diario/pdf/pdf-form';
import {
  optionDetail,
  photosDetail,
  fileSummary,
  weekLabel,
  fileSize,
} from '@/app/(app)/obras/[id]/diario/pdf/pdf-helpers';
import { INVITATIONS } from '@/app/plans/helpers';
import { resolvePdfPeriod, type PdfPeriod } from '@/domain/rules/diary-pdf';
import { countPdfOptions } from '@/domain/rules/pdf-options';
import { createMemoryData } from '@/infra/memory/memory-data';

const PROJECT = '11111111-1111-4111-8111-111111111111';

function period(choice: 'dia' | 'semana' | 'mes', day: string): PdfPeriod {
  const p = resolvePdfPeriod({ choice: choice, day: day });
  if ('error' in p) throw new Error(p.error);
  return p;
}

describe('diary PDF texts', () => {
  it('week in the same month and going from one month to another', () => {
    expect(weekLabel('2026-12-13', '2026-12-19')).toBe('13 a 19/12');
    expect(weekLabel('2026-11-29', '2026-12-05')).toBe('29/11 a 05/12');
  });

  it('bottom line of each ready option', () => {
    expect(optionDetail('dia', period('dia', '2026-12-15'), 1)).toBe('Terça, 15/12 · 1 dia registrado');
    expect(optionDetail('semana', period('semana', '2026-12-15'), 3)).toBe('13 a 19/12 · 3 dias registrados');
    expect(optionDetail('mes', period('mes', '2026-12-15'), 12)).toBe('dezembro · 12 dias registrados');
  });

  it('photos, size and summary of the file', () => {
    expect(photosDetail(4, 31)).toBe('Até 4 por dia · 31 fotos');
    expect(photosDetail(4, 1)).toBe('Até 4 por dia · 1 foto');
    expect(photosDetail(4, null)).toBe('Até 4 por dia');
    expect(fileSize(4.1 * 1024 * 1024)).toBe('4,1 MB');
    expect(fileSize(820 * 1024)).toBe('820 KB');
    expect(fileSummary(12, 31, 4.1 * 1024 * 1024)).toBe('12 dias · 31 fotos · 4,1 MB');
    expect(fileSummary(1, 0, 3000)).toBe('1 dia · 3 KB');
  });

  it('PDF invite on Free', () => {
    expect(INVITATIONS.pdf.title).toContain('PDF');
    expect(INVITATIONS.pdf.text).toContain('link');
  });
});

describe('count the period options', () => {
  async function scenario() {
    const d = createMemoryData();
    const userId = randomUUID();
    const companyId = randomUUID();
    await d.createAccount({
      userId,
      companyId,
      email: `${userId}@teste.invalid`,
      name: 'Pessoa de Teste',
      passwordHash: 'hash-de-teste',
      companyName: 'Empresa Teste',
    });
    const a = { userId, companyId };
    const project = await d.forCompany(a, (r) =>
      r.projects.create({ name: 'Casa Teste', startDate: '2026-11-02' }),
    );
    // 09/12 to 15/12 with 6, 3, 3, 3, 2, 2 and 1 photos; 20/11 outside the month.
    const photosPerDay = [6, 3, 3, 3, 2, 2, 1];
    for (const [i, n] of photosPerDay.entries()) {
      const data = `2026-12-${String(9 + i).padStart(2, '0')}`;
      await d.forCompany(a, (repos) =>
        repos.diary.create({
          projectId: project.id,
          date: data,
          weather: 'sol',
          crewSize: 2,
          services: 'Serviço',
        }),
      );
      for (let f = 0; f < n; f++)
        await d.forCompany(a, (repos) =>
          repos.photos.create({
            projectId: project.id,
            key: `f/${randomUUID()}`,
            thumbnailKey: `m/${randomUUID()}`,
            type: 'image/jpeg',
            thumbnailType: 'image/jpeg',
            size: 100,
            thumbnailSize: 50,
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
    return { d, a, project };
  }

  it('day, week (Sunday to Saturday) and month, with up to 4 photos per day', async () => {
    const { d, a, project } = await scenario();
    const c = await d.forCompany(a, (repos) => countPdfOptions(repos, project.id, '2026-12-15'));
    expect(c.dia).toMatchObject({ days: 1, photos: 1 });
    expect(c.semana).toMatchObject({ days: 3, photos: 5 });
    expect(c.semana.period).toMatchObject({ from: '2026-12-13', to: '2026-12-19' });
    expect(c.mes).toMatchObject({ days: 7, photos: 4 + 3 + 3 + 3 + 2 + 2 + 1 });
  });

  it('a project of another company counts nothing', async () => {
    const { d, project } = await scenario();
    const otherUser = randomUUID();
    const otherCompany = randomUUID();
    await d.createAccount({
      userId: otherUser,
      companyId: otherCompany,
      email: `${otherUser}@teste.invalid`,
      name: 'Outra Pessoa',
      passwordHash: 'hash-de-teste',
      companyName: 'Empresa B',
    });
    const c = await d.forCompany({ userId: otherUser, companyId: otherCompany }, (repos) =>
      countPdfOptions(repos, project.id, '2026-12-15'),
    );
    expect([c.dia.days, c.semana.days, c.mes.days, c.mes.photos]).toEqual([0, 0, 0, 0]);
  });
});

const BASE: ShareProps = {
  projectId: PROJECT,
  date: '2026-12-15',
  shortDay: '15/12',
  linkValidUntil: '16/03/2027',
  pro: true,
  trialUsed: false,
  canSubscribe: true,
};

function sheet(props: Partial<ShareProps>): string {
  return renderToStaticMarkup(
    createElement(ShareSheet, { ...BASE, ...props, onClose: () => {}, onInvite: () => {} }),
  );
}

describe('Share the diary sheet', () => {
  it("Pro with an active link: owner link and the day's PDF", () => {
    const html = sheet({});
    expect(html).toContain('Compartilhar o diário');
    expect(html).toContain('Abre direto no dia 15/12.');
    expect(html).toContain('É o link do dono, ativo até 16/03/2027.');
    expect(html).toContain(`href="/obras/${PROJECT}/link-do-dono"`);
    expect(html).toContain(`href="/obras/${PROJECT}/diario/pdf?dia=2026-12-15"`);
    expect(html).toContain('O link e o PDF não mostram valores, lançamentos nem endereço.');
    expect(html).not.toContain('PRO');
  });

  it('Free: the PDF is dashed with the badge and does not lead to the PDF screen', () => {
    const html = sheet({ pro: false });
    expect(html).toContain('opcao-de-compartilhar--do-pro');
    expect(html).toContain('PRO');
    expect(html).not.toContain('/diario/pdf');
    expect(html).not.toContain('Um arquivo para guardar');
    expect(html).toContain('O link não mostra valores, lançamentos nem endereço.');
  });

  it('no owner link: invite to generate', () => {
    const html = sheet({ linkValidUntil: null });
    expect(html).toContain('Ainda não tem link do dono.');
    expect(html).toContain('Gerar link do dono');
    expect(html).not.toContain('ativo até');
  });
});

describe('PDF form', () => {
  const options: ReadyOption[] = [
    { choice: 'dia', detail: 'Terça, 15/12 · 1 dia registrado', photos: 1 },
    { choice: 'semana', detail: '13 a 19/12 · 3 dias registrados', photos: 5 },
    { choice: 'mes', detail: 'dezembro · 7 dias registrados', photos: 18 },
  ];

  it('opens with the month marked, photos yes and names no', () => {
    const html = renderToStaticMarkup(
      createElement(PdfForm, { projectId: PROJECT, day: '2026-12-15', options: options, photosByDay: 4 }),
    );
    expect(html).toContain('Só este dia');
    expect(html).toContain('13 a 19/12 · 3 dias registrados');
    expect(html).toMatch(/checked="" value="mes"/);
    expect(html).toMatch(/name="fotos" checked=""/);
    expect(html).not.toMatch(/name="nomes" checked=""/);
    expect(html).toContain('Até 4 por dia · 18 fotos');
    expect(html).toContain('Sem nomes: “2 pedreiros, 2 serventes”');
    expect(html).toContain('Gerar PDF');
  });

  it('address of the file route', () => {
    expect(
      pdfAddress(PROJECT, {
        choice: 'mes',
        day: '2026-12-15',
        from: 'x',
        to: 'y',
        photos: true,
        names: false,
      }),
    ).toBe(`/obras/${PROJECT}/diario/pdf/arquivo?periodo=mes&dia=2026-12-15&fotos=1&nomes=0`);
    expect(
      pdfAddress(PROJECT, {
        choice: 'datas',
        day: '2026-12-15',
        from: '2026-12-01',
        to: '2026-12-10',
        photos: false,
        names: true,
      }),
    ).toBe(
      `/obras/${PROJECT}/diario/pdf/arquivo?periodo=datas&dia=2026-12-15&de=2026-12-01&ate=2026-12-10&fotos=0&nomes=1`,
    );
  });

  it('file name comes from the server', () => {
    expect(responseName('attachment; filename="diario-casa-teste-2026-12.pdf"', 'diario.pdf')).toBe(
      'diario-casa-teste-2026-12.pdf',
    );
    expect(responseName(null, 'diario.pdf')).toBe('diario.pdf');
  });
});
