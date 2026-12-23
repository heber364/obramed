// "Quem veio hoje" no formulário do dia (#73): o que a tela manda no envio.
import { createElement, createRef } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { QuemVeioHoje } from '@/app/(app)/obras/[id]/diario/who-came-today';
import { semCadastro, totalDoDia, totalNaObra } from '@/app/(app)/obras/[id]/diario/diary-helpers';

const OBRA = '11111111-1111-4111-8111-111111111111';
const ZE = '22222222-2222-4222-8222-222222222222';
const ANA = '33333333-3333-4333-8333-333333333333';

function tela(equipe: Parameters<typeof QuemVeioHoje>[0]['equipe']) {
  return renderToStaticMarkup(
    createElement(QuemVeioHoje, {
      obraId: OBRA,
      origem: 'hoje',
      equipe,
      avulsosRef: createRef<HTMLInputElement>(),
    }),
  );
}

describe('textos do "Quem veio hoje" (#73)', () => {
  it('soma marcados e avulsos, sem passar de 999', () => {
    expect(totalDoDia(5, '1')).toBe(6);
    expect(totalDoDia(2, '')).toBe(2);
    expect(totalDoDia(998, '5')).toBe(999);
    expect(totalNaObra(6)).toBe('6 na obra');
    expect(semCadastro(1)).toBe('1 sem cadastro');
  });
});

describe('"Quem veio hoje" (#73)', () => {
  it('sem equipe: convida a cadastrar e deixa contar só quantos vieram', () => {
    const html = tela({ pessoas: [], marcados: [], avulsos: 4, ontem: [] });
    expect(html).toContain('Cadastre a equipe uma vez');
    expect(html).toContain(`/obras/${OBRA}/equipe/nova?de=hoje`);
    expect(html).toContain('Outros sem cadastro');
    expect(html).toContain('4 na obra');
    expect(html).toContain('name="equipe" value="4"');
    expect(html).not.toContain('Mesma equipe de ontem');
  });

  it('com equipe: lista com marcados, total e o atalho de ontem', () => {
    const html = tela({
      pessoas: [
        { id: ANA, nome: 'Ana', funcao: 'Servente' },
        { id: ZE, nome: 'Zé Carlos', funcao: 'Mestre de obras' },
      ],
      marcados: [ZE],
      avulsos: 1,
      ontem: [ZE, ANA],
    });
    expect(html).toContain('Zé Carlos');
    expect(html).toContain('Mestre de obras');
    expect(html).toContain(`name="veio" value="${ZE}"`);
    expect(html).not.toContain(`name="veio" value="${ANA}"`);
    expect(html).toContain('2 na obra');
    expect(html).toContain('name="equipe" value="2"');
    expect(html).toContain('name="quem_veio" value="1"');
    expect(html).toContain('Mesma equipe de ontem · 2');
    expect(html).toContain('Cadastrar ou editar a equipe');
    expect(html).toContain(`/obras/${OBRA}/equipe?de=hoje`);
  });

  it('o atalho de ontem não conta quem saiu da equipe', () => {
    const html = tela({
      pessoas: [{ id: ZE, nome: 'Zé', funcao: 'Pedreiro' }],
      marcados: [],
      avulsos: 0,
      ontem: [ZE, ANA],
    });
    expect(html).toContain('Mesma equipe de ontem · 1');
  });
});
