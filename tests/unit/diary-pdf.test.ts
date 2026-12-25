import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  diasRegistrados,
  gerarPdfDoDiario,
  nomeDoArquivo,
  resumoDoDia,
} from '@/app/(app)/obras/[id]/diario/pdf/diary-pdf';
import { pedidoDoPdfDoDiario } from '@/app/(app)/obras/[id]/diario/pdf/validation';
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
import { criarArmazenamentoEmMemoria } from '@/infra/memory/memory-storage';
import { criarDadosEmMemoria } from '@/infra/memory/memory-data';
import { JPEG_COM_EXIF } from './images.fixtures';

const AGORA = new Date('2026-12-16T21:10:00Z');
const DIA_MS = 86_400_000;
const JPEG = Uint8Array.from(Buffer.from(JPEG_COM_EXIF, 'base64'));

// Lê o texto de um PDF sem compressão, como em financial-pdf.test.ts.
function textoDoPdf(bytes: Uint8Array): string {
  const pdf = new TextDecoder('latin1').decode(bytes);
  const win1252 = new TextDecoder('windows-1252');
  return [...pdf.matchAll(/\[([^\]]*)\]\s*TJ/g)]
    .map((m) => {
      const hex = [...(m[1] ?? '').matchAll(/<([0-9a-f]*)>/gi)].map((h) => h[1]).join('');
      return win1252.decode(Uint8Array.from(hex.match(/../g) ?? [], (b) => parseInt(b, 16)));
    })
    .join(' ');
}

function periodo(de: string, ate: string): PdfPeriod {
  return { from: de, to: ate, label: labelForTwoDates(de, ate), fileSuffix: `${de}-a-${ate}` };
}

describe('período do PDF do diário', () => {
  it('dia, semana de domingo a sábado e mês do dia aberto', () => {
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

  it('escolher datas vai até 31 dias; mais que isso dá erro claro', () => {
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

  it('a URL é conferida com zod', () => {
    expect(pedidoDoPdfDoDiario.safeParse({ periodo: 'mes', dia: '2026-12-15', fotos: '1' }).success).toBe(
      true,
    );
    expect(pedidoDoPdfDoDiario.safeParse({ periodo: 'ano', dia: '2026-12-15' }).success).toBe(false);
    expect(pedidoDoPdfDoDiario.safeParse({ periodo: 'dia', dia: "'; drop table" }).success).toBe(false);
    expect(pedidoDoPdfDoDiario.safeParse({ periodo: 'dia', dia: '2026-12-15', nomes: 'sim' }).success).toBe(
      false,
    );
  });
});

describe('equipe no PDF', () => {
  const presencas = [
    { memberId: 'p1', jobTitle: 'Pedreiro' },
    { memberId: 'p2', jobTitle: 'Servente' },
    { memberId: 'p3', jobTitle: 'pedreiro' },
  ];

  it('sem nomes, só a função, a mais numerosa primeiro', () => {
    expect(jobTitlesOfDay(presencas)).toEqual([
      { jobTitle: 'Pedreiro', count: 2 },
      { jobTitle: 'Servente', count: 1 },
    ]);
  });

  it('com nomes só quando pedem, e quem veio sem cadastro vira ajudante', () => {
    const nomes = new Map([
      ['p1', 'Ana'],
      ['p2', 'Bruno'],
    ]);
    expect(lineWithNames(presencas, nomes, 5)).toBe(
      'Ana (pedreiro), Bruno (servente), pedreiro e 2 ajudantes',
    );
    expect(lineWithNames([], nomes, 3)).toBe('');
  });

  it('textos do bloco do dia e nome do arquivo', () => {
    expect(resumoDoDia({ weather: 'sol', crewSize: 6 })).toBe('Sol · 6 na obra');
    expect(resumoDoDia({ weather: 'chuva_forte', crewSize: 0 })).toBe('Chuva forte · ninguém na obra');
    expect(diasRegistrados(1)).toBe('1 dia registrado');
    expect(diasRegistrados(12)).toBe('12 dias registrados');
    expect(nomeDoArquivo('Casa Rua das Acácias / Bloco 2', '2026-12')).toBe(
      'diario-casa-rua-das-acacias-bloco-2-2026-12.pdf',
    );
    expect(nomeDoArquivo('🏠', '2026-12-15')).toBe('diario-obra-2026-12-15.pdf');
  });
});

async function criarEmpresa(d: ReturnType<typeof criarDadosEmMemoria>, nome: string, pro: boolean) {
  const userId = randomUUID();
  const companyId = randomUUID();
  await d.createAccount({
    userId: userId,
    companyId: companyId,
    email: `${userId}@teste.invalid`,
    name: `Pessoa da ${nome}`,
    passwordHash: 'hash-de-teste',
    companyName: nome,
  });
  if (pro)
    d.mudarAssinatura(companyId, {
      plan: 'pro',
      status: 'ativa',
      trialEndsAt: null,
      paidUntil: new Date(AGORA.getTime() + 30 * DIA_MS),
    });
  return { companyId, userId };
}

async function cenario() {
  const d = criarDadosEmMemoria();
  const a = await criarEmpresa(d, 'Empresa A', true);
  const b = await criarEmpresa(d, 'Empresa B', true);
  const obra = await d.forCompany(a, (r) =>
    r.projects.create({ name: 'Casa Teste', startDate: '2026-11-02' }),
  );
  const ana = await d.forCompany(a, (r) => r.crew.create({ name: 'Ana Teste', jobTitle: 'Pedreira' }));
  const bia = await d.forCompany(a, (r) => r.crew.create({ name: 'Bia Teste', jobTitle: 'Pedreira' }));
  // 7 dias registrados de 09/12 a 15/12, com 20 fotos no total; um dia fora do período.
  const fotosPorDia = [6, 3, 3, 3, 2, 2, 1];
  for (const [i, n] of fotosPorDia.entries()) {
    const data = `2026-12-${String(9 + i).padStart(2, '0')}`;
    const r = await d.forCompany(a, (repos) =>
      repos.diary.create({
        projectId: obra.id,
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
          projectId: obra.id,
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
      projectId: obra.id,
      date: '2026-11-20',
      weather: 'chuva',
      crewSize: 1,
      services: 'Fora',
    }),
  );
  return { d, a, b, obra };
}

const SEM_NOMES = { photos: true, names: false };

describe('montar o diário do PDF', () => {
  it('só os dias do período, com até 4 fotos por dia e a equipe por função', async () => {
    const { d, a, obra } = await cenario();
    const r = await d.forCompany(a, (repos) =>
      buildPdfDiary(repos, obra.id, periodo('2026-12-01', '2026-12-31'), SEM_NOMES, AGORA),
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

  it('nomes da equipe só quando marcados; sem fotos quando desmarcadas', async () => {
    const { d, a, obra } = await cenario();
    const r = await d.forCompany(a, (repos) =>
      buildPdfDiary(
        repos,
        obra.id,
        periodo('2026-12-09', '2026-12-09'),
        { photos: false, names: true },
        AGORA,
      ),
    );
    if (r.status !== 'pronto') throw new Error(r.status);
    expect(r.diary.days[0]?.crewLine).toBe('Ana Teste (pedreira), Bia Teste (pedreira) e 1 ajudante');
    expect(r.diary.totalPhotos).toBe(0);
  });

  it('no Grátis a regra recusa, mesmo chamando direto', async () => {
    const d = criarDadosEmMemoria();
    const gratis = await criarEmpresa(d, 'Empresa Grátis', false);
    const obra = await d.forCompany(gratis, (r) => r.projects.create({ name: 'Casa Grátis' }));
    const r = await d.forCompany(gratis, (repos) =>
      buildPdfDiary(repos, obra.id, periodo('2026-12-01', '2026-12-31'), SEM_NOMES, AGORA),
    );
    expect(r).toEqual({ status: 'so_pro' });
  });

  it('teste do Pro vencido também é Grátis', async () => {
    const { d, a, obra } = await cenario();
    d.mudarAssinatura(a.companyId, {
      plan: 'pro',
      status: 'teste',
      trialEndsAt: new Date(AGORA.getTime() - DIA_MS),
      paidUntil: null,
    });
    const r = await d.forCompany(a, (repos) =>
      buildPdfDiary(repos, obra.id, periodo('2026-12-01', '2026-12-31'), SEM_NOMES, AGORA),
    );
    expect(r).toEqual({ status: 'so_pro' });
  });

  it('só sai dado da empresa de quem pediu: a obra da A, pedida pela B, não existe', async () => {
    const { d, b, obra } = await cenario();
    const r = await d.forCompany(b, (repos) =>
      buildPdfDiary(repos, obra.id, periodo('2026-12-01', '2026-12-31'), SEM_NOMES, AGORA),
    );
    expect(r).toEqual({ status: 'sem_obra' });
  });

  it('obra arquivada não gera PDF', async () => {
    const { d, a, obra } = await cenario();
    await d.forCompany(a, (r) => r.projects.archive(obra.id));
    const r = await d.forCompany(a, (repos) =>
      buildPdfDiary(repos, obra.id, periodo('2026-12-01', '2026-12-31'), SEM_NOMES, AGORA),
    );
    expect(r).toEqual({ status: 'sem_obra' });
  });
});

function arquivo(id: string, tipoMiniatura: Photo['thumbnailType'] = 'image/jpeg'): Photo {
  return {
    id,
    companyId: 'empresa-de-teste',
    projectId: 'obra-de-teste',
    key: `f/${id}`,
    thumbnailKey: `m/${id}`,
    type: 'image/jpeg',
    thumbnailType: tipoMiniatura,
    size: JPEG.length,
    thumbnailSize: JPEG.length,
    width: 24,
    height: 16,
    createdBy: null,
    createdByName: null,
    createdAt: AGORA,
    diaryDate: '2026-12-15',
  };
}

describe('fotos do PDF', () => {
  it('lê as miniaturas; a que falta ou é WebP fica de fora', async () => {
    const loja = criarArmazenamentoEmMemoria();
    await loja.write('m/a', JPEG, 'image/jpeg');
    await loja.write('m/c', JPEG, 'image/webp');
    const lidas = await readPdfPhotos(loja, [arquivo('a'), arquivo('b'), arquivo('c', 'image/webp')]);
    expect([...lidas.keys()]).toEqual(['a']);
    expect(lidas.get('a')?.bytes).toEqual(JPEG);
  });
});

function diarioDeTeste(dias: number, fotosPorDia: number): PdfDiary {
  return {
    project: 'Casa Rua das Acácias',
    period: periodo('2026-12-09', '2026-12-15'),
    generatedAt: '16/12/2026, 18h10',
    totalPhotos: dias * fotosPorDia,
    days: Array.from({ length: dias }, (_, i) => ({
      date: `2026-12-${String(15 - i).padStart(2, '0')}`,
      weather: 'sol' as const,
      crewSize: 6,
      crewLine: '1 mestre de obras, 2 pedreiros e 3 ajudantes',
      services: 'Concretagem da laje do 2º andar. Chegaram 40 sacos de cimento. 🧱',
      photos: Array.from({ length: fotosPorDia }, (_, f) => arquivo(`d${i}-f${f}`)),
    })),
  };
}

describe('PDF do diário', () => {
  it('7 dias com 20 fotos: abre como PDF, com as fotos embutidas e o rodapé em todas as páginas', async () => {
    const d = diarioDeTeste(7, 3);
    d.days[0]!.photos = d.days[0]!.photos.slice(0, 2);
    const fotos = new Map(d.days.flatMap((x) => x.photos).map((f) => [f.id, { bytes: JPEG }]));
    expect(fotos.size).toBe(20);
    const pdf = await gerarPdfDoDiario(d, fotos, { comprimir: false });
    const bruto = new TextDecoder('latin1').decode(pdf.bytes);
    expect(bruto.startsWith('%PDF-')).toBe(true);
    // A mesma imagem entra uma vez por foto.
    expect(bruto.match(/\/Subtype \/Image/g)).toHaveLength(20);
    const texto = textoDoPdf(pdf.bytes);
    expect(texto).toContain('Diário de obra');
    expect(texto).toContain('Casa Rua das Acácias');
    expect(texto).toContain('SEG · 14/12');
    expect(texto).toContain('SOL · 6 NA OBRA');
    expect(texto).toContain('1 mestre de obras, 2 pedreiros e 3 ajudantes');
    expect(texto).toContain('7 dias registrados');
    expect(texto).toContain('Não tem valores nem lançamentos.');
    expect(texto).toContain(`Página ${pdf.paginas} de ${pdf.paginas} · OBRAMED`);
    expect(texto).not.toContain('R$');
    // Leve o bastante para mandar no WhatsApp.
    expect(pdf.bytes.length).toBeLessThan(2 * 1024 * 1024);
  });

  it('31 dias com 4 fotos cabem, em várias páginas', async () => {
    const d = diarioDeTeste(31, 4);
    d.days.forEach((x, i) => (x.date = `2026-12-${String(31 - i).padStart(2, '0')}`));
    const fotos = new Map(d.days.flatMap((x) => x.photos).map((f) => [f.id, { bytes: JPEG }]));
    const pdf = await gerarPdfDoDiario(d, fotos);
    expect(pdf.paginas).toBeGreaterThan(5);
  });

  it('foto que não veio vira quadro "Foto indisponível"; sem dias, avisa', async () => {
    const d = diarioDeTeste(1, 2);
    const com = await gerarPdfDoDiario(d, new Map([['d0-f0', { bytes: new Uint8Array([1, 2, 3]) }]]), {
      comprimir: false,
    });
    expect(textoDoPdf(com.bytes).match(/Foto indisponível/g)).toHaveLength(2);
    const vazio = await gerarPdfDoDiario({ ...d, days: [], totalPhotos: 0 }, new Map(), {
      comprimir: false,
    });
    expect(textoDoPdf(vazio.bytes)).toContain('Nenhum dia registrado neste período.');
  });
});
