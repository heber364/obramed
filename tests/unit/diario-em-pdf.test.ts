import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  diasRegistrados,
  gerarPdfDoDiario,
  nomeDoArquivo,
  resumoDoDia,
} from '@/app/(app)/obras/[id]/diario/pdf/pdf-do-diario';
import { pedidoDoPdfDoDiario } from '@/app/(app)/obras/[id]/diario/pdf/validacao';
import type { Arquivo } from '@/dominio/entidades';
import {
  DIAS_NO_PDF_MAXIMO,
  FOTOS_POR_DIA_NO_PDF,
  funcoesDoDia,
  lerFotosDoPdf,
  linhaComNomes,
  montarDiarioEmPdf,
  resolverPeriodoDoPdf,
  rotuloDeDuasDatas,
  semanaDe,
  type DiarioEmPdf,
  type PeriodoDoPdf,
} from '@/dominio/regras/diario-em-pdf';
import { criarArmazenamentoEmMemoria } from '@/infra/memoria/armazenamento-em-memoria';
import { criarDadosEmMemoria } from '@/infra/memoria/dados-em-memoria';
import { JPEG_COM_EXIF } from './imagens.fixtures';

const AGORA = new Date('2026-12-16T21:10:00Z');
const DIA_MS = 86_400_000;
const JPEG = Uint8Array.from(Buffer.from(JPEG_COM_EXIF, 'base64'));

// Lê o texto de um PDF sem compressão, como em pdf-financeiro.test.ts.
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

function periodo(de: string, ate: string): PeriodoDoPdf {
  return { de, ate, rotulo: rotuloDeDuasDatas(de, ate), sufixoDoArquivo: `${de}-a-${ate}` };
}

describe('período do PDF do diário', () => {
  it('dia, semana de domingo a sábado e mês do dia aberto', () => {
    expect(resolverPeriodoDoPdf({ escolha: 'dia', dia: '2026-12-15' })).toEqual({
      de: '2026-12-15',
      ate: '2026-12-15',
      rotulo: '15/12/2026',
      sufixoDoArquivo: '2026-12-15',
    });
    expect(semanaDe('2026-12-15')).toEqual({ de: '2026-12-13', ate: '2026-12-19' });
    expect(semanaDe('2026-12-13')).toEqual({ de: '2026-12-13', ate: '2026-12-19' });
    expect(resolverPeriodoDoPdf({ escolha: 'semana', dia: '2026-12-31' })).toMatchObject({
      de: '2026-12-27',
      ate: '2027-01-02',
      rotulo: '27/12/2026 a 02/01/2027',
    });
    expect(resolverPeriodoDoPdf({ escolha: 'mes', dia: '2026-02-10' })).toEqual({
      de: '2026-02-01',
      ate: '2026-02-28',
      rotulo: 'Fevereiro 2026',
      sufixoDoArquivo: '2026-02',
    });
  });

  it('escolher datas vai até 31 dias; mais que isso dá erro claro', () => {
    expect(
      resolverPeriodoDoPdf({ escolha: 'datas', dia: '2026-12-15', de: '2026-12-01', ate: '2026-12-31' }),
    ).toMatchObject({ de: '2026-12-01', ate: '2026-12-31', rotulo: '01/12 a 31/12/2026' });
    expect(DIAS_NO_PDF_MAXIMO).toBe(31);
    expect(
      resolverPeriodoDoPdf({ escolha: 'datas', dia: '2026-12-15', de: '2026-11-30', ate: '2026-12-31' }),
    ).toEqual({ erro: 'periodo-longo' });
    expect(
      resolverPeriodoDoPdf({ escolha: 'datas', dia: '2026-12-15', de: '2026-12-10', ate: '2026-12-01' }),
    ).toEqual({ erro: 'datas-invertidas' });
    expect(
      resolverPeriodoDoPdf({ escolha: 'datas', dia: '2026-12-15', de: '2026-02-30', ate: '2026-03-01' }),
    ).toEqual({ erro: 'datas-invalidas' });
    expect(resolverPeriodoDoPdf({ escolha: 'datas', dia: '2026-12-15' })).toEqual({
      erro: 'datas-invalidas',
    });
    expect(resolverPeriodoDoPdf({ escolha: 'dia', dia: '2026-13-01' })).toEqual({ erro: 'datas-invalidas' });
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
    { pessoaId: 'p1', funcao: 'Pedreiro' },
    { pessoaId: 'p2', funcao: 'Servente' },
    { pessoaId: 'p3', funcao: 'pedreiro' },
  ];

  it('sem nomes, só a função, a mais numerosa primeiro', () => {
    expect(funcoesDoDia(presencas)).toEqual([
      { funcao: 'Pedreiro', quantidade: 2 },
      { funcao: 'Servente', quantidade: 1 },
    ]);
  });

  it('com nomes só quando pedem, e quem veio sem cadastro vira ajudante', () => {
    const nomes = new Map([
      ['p1', 'Ana'],
      ['p2', 'Bruno'],
    ]);
    expect(linhaComNomes(presencas, nomes, 5)).toBe(
      'Ana (pedreiro), Bruno (servente), pedreiro e 2 ajudantes',
    );
    expect(linhaComNomes([], nomes, 3)).toBe('');
  });

  it('textos do bloco do dia e nome do arquivo', () => {
    expect(resumoDoDia({ clima: 'sol', equipe: 6 })).toBe('Sol · 6 na obra');
    expect(resumoDoDia({ clima: 'chuva_forte', equipe: 0 })).toBe('Chuva forte · ninguém na obra');
    expect(diasRegistrados(1)).toBe('1 dia registrado');
    expect(diasRegistrados(12)).toBe('12 dias registrados');
    expect(nomeDoArquivo('Casa Rua das Acácias / Bloco 2', '2026-12')).toBe(
      'diario-casa-rua-das-acacias-bloco-2-2026-12.pdf',
    );
    expect(nomeDoArquivo('🏠', '2026-12-15')).toBe('diario-obra-2026-12-15.pdf');
  });
});

async function criarEmpresa(d: ReturnType<typeof criarDadosEmMemoria>, nome: string, pro: boolean) {
  const usuarioId = randomUUID();
  const empresaId = randomUUID();
  await d.criarConta({
    usuarioId,
    empresaId,
    email: `${usuarioId}@teste.invalid`,
    nome: `Pessoa da ${nome}`,
    senhaHash: 'hash-de-teste',
    nomeEmpresa: nome,
  });
  if (pro)
    d.mudarAssinatura(empresaId, {
      plano: 'pro',
      situacao: 'ativa',
      testeAte: null,
      pagoAte: new Date(AGORA.getTime() + 30 * DIA_MS),
    });
  return { empresaId, usuarioId };
}

async function cenario() {
  const d = criarDadosEmMemoria();
  const a = await criarEmpresa(d, 'Empresa A', true);
  const b = await criarEmpresa(d, 'Empresa B', true);
  const obra = await d.naEmpresa(a, (r) => r.obras.criar({ nome: 'Casa Teste', inicio: '2026-11-02' }));
  const ana = await d.naEmpresa(a, (r) => r.equipe.criar({ nome: 'Ana Teste', funcao: 'Pedreira' }));
  const bia = await d.naEmpresa(a, (r) => r.equipe.criar({ nome: 'Bia Teste', funcao: 'Pedreira' }));
  // 7 dias registrados de 09/12 a 15/12, com 20 fotos no total; um dia fora do período.
  const fotosPorDia = [6, 3, 3, 3, 2, 2, 1];
  for (const [i, n] of fotosPorDia.entries()) {
    const data = `2026-12-${String(9 + i).padStart(2, '0')}`;
    const r = await d.naEmpresa(a, (repos) =>
      repos.diario.criar({
        obraId: obra.id,
        data,
        clima: 'sol',
        equipe: 3,
        servicos: `Serviço do dia ${data}`,
      }),
    );
    if (r?.situacao !== 'salvo') throw new Error('dia não registrado');
    if (i === 0)
      await d.naEmpresa(a, (repos) => repos.equipe.salvarPresencas(r.registro.id, [ana.id, bia.id]));
    for (let f = 0; f < n; f++)
      await d.naEmpresa(a, (repos) =>
        repos.arquivos.criar({
          obraId: obra.id,
          chave: `f/${randomUUID()}`,
          chaveMiniatura: `m/${randomUUID()}`,
          tipo: 'image/jpeg',
          tipoMiniatura: 'image/jpeg',
          tamanho: JPEG.length,
          tamanhoMiniatura: JPEG.length,
          largura: 24,
          altura: 16,
          dataDoDiario: data,
        }),
      );
  }
  await d.naEmpresa(a, (repos) =>
    repos.diario.criar({ obraId: obra.id, data: '2026-11-20', clima: 'chuva', equipe: 1, servicos: 'Fora' }),
  );
  return { d, a, b, obra };
}

const SEM_NOMES = { fotos: true, nomes: false };

describe('montar o diário do PDF', () => {
  it('só os dias do período, com até 4 fotos por dia e a equipe por função', async () => {
    const { d, a, obra } = await cenario();
    const r = await d.naEmpresa(a, (repos) =>
      montarDiarioEmPdf(repos, obra.id, periodo('2026-12-01', '2026-12-31'), SEM_NOMES, AGORA),
    );
    if (r.situacao !== 'pronto') throw new Error(r.situacao);
    expect(r.diario.dias.map((x) => x.data)).toEqual([
      '2026-12-15',
      '2026-12-14',
      '2026-12-13',
      '2026-12-12',
      '2026-12-11',
      '2026-12-10',
      '2026-12-09',
    ]);
    expect(r.diario.dias.at(-1)?.fotos).toHaveLength(FOTOS_POR_DIA_NO_PDF);
    expect(r.diario.totalDeFotos).toBe(18);
    expect(r.diario.dias.at(-1)?.linhaDaEquipe).toBe('2 pedreiras e 1 ajudante');
    expect(r.diario.dias[0]?.linhaDaEquipe).toBe('');
    expect(r.diario.geradoEm).toBe('16/12/2026, 18h10');
    expect(JSON.stringify(r.diario)).not.toContain('Ana Teste');
  });

  it('nomes da equipe só quando marcados; sem fotos quando desmarcadas', async () => {
    const { d, a, obra } = await cenario();
    const r = await d.naEmpresa(a, (repos) =>
      montarDiarioEmPdf(
        repos,
        obra.id,
        periodo('2026-12-09', '2026-12-09'),
        { fotos: false, nomes: true },
        AGORA,
      ),
    );
    if (r.situacao !== 'pronto') throw new Error(r.situacao);
    expect(r.diario.dias[0]?.linhaDaEquipe).toBe('Ana Teste (pedreira), Bia Teste (pedreira) e 1 ajudante');
    expect(r.diario.totalDeFotos).toBe(0);
  });

  it('no Grátis a regra recusa, mesmo chamando direto', async () => {
    const d = criarDadosEmMemoria();
    const gratis = await criarEmpresa(d, 'Empresa Grátis', false);
    const obra = await d.naEmpresa(gratis, (r) => r.obras.criar({ nome: 'Casa Grátis' }));
    const r = await d.naEmpresa(gratis, (repos) =>
      montarDiarioEmPdf(repos, obra.id, periodo('2026-12-01', '2026-12-31'), SEM_NOMES, AGORA),
    );
    expect(r).toEqual({ situacao: 'so_pro' });
  });

  it('teste do Pro vencido também é Grátis', async () => {
    const { d, a, obra } = await cenario();
    d.mudarAssinatura(a.empresaId, {
      plano: 'pro',
      situacao: 'teste',
      testeAte: new Date(AGORA.getTime() - DIA_MS),
      pagoAte: null,
    });
    const r = await d.naEmpresa(a, (repos) =>
      montarDiarioEmPdf(repos, obra.id, periodo('2026-12-01', '2026-12-31'), SEM_NOMES, AGORA),
    );
    expect(r).toEqual({ situacao: 'so_pro' });
  });

  it('só sai dado da empresa de quem pediu: a obra da A, pedida pela B, não existe', async () => {
    const { d, b, obra } = await cenario();
    const r = await d.naEmpresa(b, (repos) =>
      montarDiarioEmPdf(repos, obra.id, periodo('2026-12-01', '2026-12-31'), SEM_NOMES, AGORA),
    );
    expect(r).toEqual({ situacao: 'sem_obra' });
  });

  it('obra arquivada não gera PDF', async () => {
    const { d, a, obra } = await cenario();
    await d.naEmpresa(a, (r) => r.obras.arquivar(obra.id));
    const r = await d.naEmpresa(a, (repos) =>
      montarDiarioEmPdf(repos, obra.id, periodo('2026-12-01', '2026-12-31'), SEM_NOMES, AGORA),
    );
    expect(r).toEqual({ situacao: 'sem_obra' });
  });
});

function arquivo(id: string, tipoMiniatura: Arquivo['tipoMiniatura'] = 'image/jpeg'): Arquivo {
  return {
    id,
    empresaId: 'empresa-de-teste',
    obraId: 'obra-de-teste',
    chave: `f/${id}`,
    chaveMiniatura: `m/${id}`,
    tipo: 'image/jpeg',
    tipoMiniatura,
    tamanho: JPEG.length,
    tamanhoMiniatura: JPEG.length,
    largura: 24,
    altura: 16,
    criadoPor: null,
    criadoPorNome: null,
    criadoEm: AGORA,
    dataDoDiario: '2026-12-15',
  };
}

describe('fotos do PDF', () => {
  it('lê as miniaturas; a que falta ou é WebP fica de fora', async () => {
    const loja = criarArmazenamentoEmMemoria();
    await loja.gravar('m/a', JPEG, 'image/jpeg');
    await loja.gravar('m/c', JPEG, 'image/webp');
    const lidas = await lerFotosDoPdf(loja, [arquivo('a'), arquivo('b'), arquivo('c', 'image/webp')]);
    expect([...lidas.keys()]).toEqual(['a']);
    expect(lidas.get('a')?.bytes).toEqual(JPEG);
  });
});

function diarioDeTeste(dias: number, fotosPorDia: number): DiarioEmPdf {
  return {
    obra: 'Casa Rua das Acácias',
    periodo: periodo('2026-12-09', '2026-12-15'),
    geradoEm: '16/12/2026, 18h10',
    totalDeFotos: dias * fotosPorDia,
    dias: Array.from({ length: dias }, (_, i) => ({
      data: `2026-12-${String(15 - i).padStart(2, '0')}`,
      clima: 'sol' as const,
      equipe: 6,
      linhaDaEquipe: '1 mestre de obras, 2 pedreiros e 3 ajudantes',
      servicos: 'Concretagem da laje do 2º andar. Chegaram 40 sacos de cimento. 🧱',
      fotos: Array.from({ length: fotosPorDia }, (_, f) => arquivo(`d${i}-f${f}`)),
    })),
  };
}

describe('PDF do diário', () => {
  it('7 dias com 20 fotos: abre como PDF, com as fotos embutidas e o rodapé em todas as páginas', async () => {
    const d = diarioDeTeste(7, 3);
    d.dias[0]!.fotos = d.dias[0]!.fotos.slice(0, 2);
    const fotos = new Map(d.dias.flatMap((x) => x.fotos).map((f) => [f.id, { bytes: JPEG }]));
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
    d.dias.forEach((x, i) => (x.data = `2026-12-${String(31 - i).padStart(2, '0')}`));
    const fotos = new Map(d.dias.flatMap((x) => x.fotos).map((f) => [f.id, { bytes: JPEG }]));
    const pdf = await gerarPdfDoDiario(d, fotos);
    expect(pdf.paginas).toBeGreaterThan(5);
  });

  it('foto que não veio vira quadro "Foto indisponível"; sem dias, avisa', async () => {
    const d = diarioDeTeste(1, 2);
    const com = await gerarPdfDoDiario(d, new Map([['d0-f0', { bytes: new Uint8Array([1, 2, 3]) }]]), {
      comprimir: false,
    });
    expect(textoDoPdf(com.bytes).match(/Foto indisponível/g)).toHaveLength(2);
    const vazio = await gerarPdfDoDiario({ ...d, dias: [], totalDeFotos: 0 }, new Map(), {
      comprimir: false,
    });
    expect(textoDoPdf(vazio.bytes)).toContain('Nenhum dia registrado neste período.');
  });
});
