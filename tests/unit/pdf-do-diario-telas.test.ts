// Telas do PDF do diário (#74): folha "Compartilhar o diário", contagem das
// opções do período e o formulário de gerar.
import { randomUUID } from 'node:crypto';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  FolhaDeCompartilhar,
  type PropsDoCompartilhar,
} from '@/app/(app)/obras/[id]/diario/compartilhar-o-diario';
import {
  enderecoDoPdf,
  FormularioDoPdf,
  nomeDaResposta,
  type OpcaoPronta,
} from '@/app/(app)/obras/[id]/diario/pdf/formulario-do-pdf';
import {
  detalheDaOpcao,
  detalheDasFotos,
  resumoDoArquivo,
  rotuloDaSemana,
  tamanhoDoArquivo,
} from '@/app/(app)/obras/[id]/diario/pdf/textos';
import { CONVITES } from '@/app/planos/textos';
import { resolverPeriodoDoPdf, type PeriodoDoPdf } from '@/dominio/regras/diario-em-pdf';
import { contarOpcoesDoPdf } from '@/dominio/regras/opcoes-do-pdf';
import { criarDadosEmMemoria } from '@/infra/memoria/dados-em-memoria';

const OBRA = '11111111-1111-4111-8111-111111111111';

function periodo(escolha: 'dia' | 'semana' | 'mes', dia: string): PeriodoDoPdf {
  const p = resolverPeriodoDoPdf({ escolha, dia });
  if ('erro' in p) throw new Error(p.erro);
  return p;
}

describe('textos do PDF do diário', () => {
  it('semana no mesmo mês e passando de um mês para outro', () => {
    expect(rotuloDaSemana('2026-12-13', '2026-12-19')).toBe('13 a 19/12');
    expect(rotuloDaSemana('2026-11-29', '2026-12-05')).toBe('29/11 a 05/12');
  });

  it('linha de baixo de cada opção pronta', () => {
    expect(detalheDaOpcao('dia', periodo('dia', '2026-12-15'), 1)).toBe('Terça, 15/12 · 1 dia registrado');
    expect(detalheDaOpcao('semana', periodo('semana', '2026-12-15'), 3)).toBe(
      '13 a 19/12 · 3 dias registrados',
    );
    expect(detalheDaOpcao('mes', periodo('mes', '2026-12-15'), 12)).toBe('dezembro · 12 dias registrados');
  });

  it('fotos, tamanho e resumo do arquivo', () => {
    expect(detalheDasFotos(4, 31)).toBe('Até 4 por dia · 31 fotos');
    expect(detalheDasFotos(4, 1)).toBe('Até 4 por dia · 1 foto');
    expect(detalheDasFotos(4, null)).toBe('Até 4 por dia');
    expect(tamanhoDoArquivo(4.1 * 1024 * 1024)).toBe('4,1 MB');
    expect(tamanhoDoArquivo(820 * 1024)).toBe('820 KB');
    expect(resumoDoArquivo(12, 31, 4.1 * 1024 * 1024)).toBe('12 dias · 31 fotos · 4,1 MB');
    expect(resumoDoArquivo(1, 0, 3000)).toBe('1 dia · 3 KB');
  });

  it('convite do PDF no Grátis', () => {
    expect(CONVITES.pdf.titulo).toContain('PDF');
    expect(CONVITES.pdf.texto).toContain('link');
  });
});

describe('contar as opções do período', () => {
  async function cenario() {
    const d = criarDadosEmMemoria();
    const usuarioId = randomUUID();
    const empresaId = randomUUID();
    await d.criarConta({
      usuarioId,
      empresaId,
      email: `${usuarioId}@teste.invalid`,
      nome: 'Pessoa de Teste',
      senhaHash: 'hash-de-teste',
      nomeEmpresa: 'Empresa Teste',
    });
    const a = { usuarioId, empresaId };
    const obra = await d.naEmpresa(a, (r) => r.obras.criar({ nome: 'Casa Teste', inicio: '2026-11-02' }));
    // 09/12 a 15/12 com 6, 3, 3, 3, 2, 2 e 1 fotos; 20/11 fora do mês.
    const fotosPorDia = [6, 3, 3, 3, 2, 2, 1];
    for (const [i, n] of fotosPorDia.entries()) {
      const data = `2026-12-${String(9 + i).padStart(2, '0')}`;
      await d.naEmpresa(a, (repos) =>
        repos.diario.criar({ obraId: obra.id, data, clima: 'sol', equipe: 2, servicos: 'Serviço' }),
      );
      for (let f = 0; f < n; f++)
        await d.naEmpresa(a, (repos) =>
          repos.arquivos.criar({
            obraId: obra.id,
            chave: `f/${randomUUID()}`,
            chaveMiniatura: `m/${randomUUID()}`,
            tipo: 'image/jpeg',
            tipoMiniatura: 'image/jpeg',
            tamanho: 100,
            tamanhoMiniatura: 50,
            largura: 24,
            altura: 16,
            dataDoDiario: data,
          }),
        );
    }
    await d.naEmpresa(a, (repos) =>
      repos.diario.criar({
        obraId: obra.id,
        data: '2026-11-20',
        clima: 'chuva',
        equipe: 1,
        servicos: 'Fora',
      }),
    );
    return { d, a, obra };
  }

  it('dia, semana (domingo a sábado) e mês, com até 4 fotos por dia', async () => {
    const { d, a, obra } = await cenario();
    const c = await d.naEmpresa(a, (repos) => contarOpcoesDoPdf(repos, obra.id, '2026-12-15'));
    expect(c.dia).toMatchObject({ dias: 1, fotos: 1 });
    expect(c.semana).toMatchObject({ dias: 3, fotos: 5 });
    expect(c.semana.periodo).toMatchObject({ de: '2026-12-13', ate: '2026-12-19' });
    expect(c.mes).toMatchObject({ dias: 7, fotos: 4 + 3 + 3 + 3 + 2 + 2 + 1 });
  });

  it('obra de outra empresa não conta nada', async () => {
    const { d, obra } = await cenario();
    const outroUsuario = randomUUID();
    const outraEmpresa = randomUUID();
    await d.criarConta({
      usuarioId: outroUsuario,
      empresaId: outraEmpresa,
      email: `${outroUsuario}@teste.invalid`,
      nome: 'Outra Pessoa',
      senhaHash: 'hash-de-teste',
      nomeEmpresa: 'Empresa B',
    });
    const c = await d.naEmpresa({ usuarioId: outroUsuario, empresaId: outraEmpresa }, (repos) =>
      contarOpcoesDoPdf(repos, obra.id, '2026-12-15'),
    );
    expect([c.dia.dias, c.semana.dias, c.mes.dias, c.mes.fotos]).toEqual([0, 0, 0, 0]);
  });
});

const BASE: PropsDoCompartilhar = {
  obraId: OBRA,
  data: '2026-12-15',
  diaCurto: '15/12',
  linkValeAte: '16/03/2027',
  pro: true,
  testeUsado: false,
  podeAssinar: true,
};

function folha(props: Partial<PropsDoCompartilhar>): string {
  return renderToStaticMarkup(
    createElement(FolhaDeCompartilhar, { ...BASE, ...props, onFechar: () => {}, onConvite: () => {} }),
  );
}

describe('folha Compartilhar o diário', () => {
  it('Pro com link ativo: link do dono e PDF do dia', () => {
    const html = folha({});
    expect(html).toContain('Compartilhar o diário');
    expect(html).toContain('Abre direto no dia 15/12.');
    expect(html).toContain('É o link do dono, ativo até 16/03/2027.');
    expect(html).toContain(`href="/obras/${OBRA}/link-do-dono"`);
    expect(html).toContain(`href="/obras/${OBRA}/diario/pdf?dia=2026-12-15"`);
    expect(html).toContain('O link e o PDF não mostram valores, lançamentos nem endereço.');
    expect(html).not.toContain('PRO');
  });

  it('Grátis: o PDF fica tracejado com o selo e não leva à tela do PDF', () => {
    const html = folha({ pro: false });
    expect(html).toContain('opcao-de-compartilhar--do-pro');
    expect(html).toContain('PRO');
    expect(html).not.toContain('/diario/pdf');
    expect(html).not.toContain('Um arquivo para guardar');
    expect(html).toContain('O link não mostra valores, lançamentos nem endereço.');
  });

  it('sem link do dono: convite para gerar', () => {
    const html = folha({ linkValeAte: null });
    expect(html).toContain('Ainda não tem link do dono.');
    expect(html).toContain('Gerar link do dono');
    expect(html).not.toContain('ativo até');
  });
});

describe('formulário do PDF', () => {
  const opcoes: OpcaoPronta[] = [
    { escolha: 'dia', detalhe: 'Terça, 15/12 · 1 dia registrado', fotos: 1 },
    { escolha: 'semana', detalhe: '13 a 19/12 · 3 dias registrados', fotos: 5 },
    { escolha: 'mes', detalhe: 'dezembro · 7 dias registrados', fotos: 18 },
  ];

  it('abre com o mês marcado, fotos sim e nomes não', () => {
    const html = renderToStaticMarkup(
      createElement(FormularioDoPdf, { obraId: OBRA, dia: '2026-12-15', opcoes, fotosPorDia: 4 }),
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

  it('endereço da rota do arquivo', () => {
    expect(
      enderecoDoPdf(OBRA, {
        escolha: 'mes',
        dia: '2026-12-15',
        de: 'x',
        ate: 'y',
        fotos: true,
        nomes: false,
      }),
    ).toBe(`/obras/${OBRA}/diario/pdf/arquivo?periodo=mes&dia=2026-12-15&fotos=1&nomes=0`);
    expect(
      enderecoDoPdf(OBRA, {
        escolha: 'datas',
        dia: '2026-12-15',
        de: '2026-12-01',
        ate: '2026-12-10',
        fotos: false,
        nomes: true,
      }),
    ).toBe(
      `/obras/${OBRA}/diario/pdf/arquivo?periodo=datas&dia=2026-12-15&de=2026-12-01&ate=2026-12-10&fotos=0&nomes=1`,
    );
  });

  it('nome do arquivo vem do servidor', () => {
    expect(nomeDaResposta('attachment; filename="diario-casa-teste-2026-12.pdf"', 'diario.pdf')).toBe(
      'diario-casa-teste-2026-12.pdf',
    );
    expect(nomeDaResposta(null, 'diario.pdf')).toBe('diario.pdf');
  });
});
