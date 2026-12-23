// Telas da equipe (#73): textos, caminhos e o formulário "Nova pessoa".
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  avisoDaEquipe,
  iniciais,
  lerOrigem,
  naEquipe,
  voltarDaEquipe,
} from '@/app/(app)/obras/[id]/equipe/crew-helpers';
import { team } from '@/i18n/pt-BR/team';

vi.mock('@/app/(app)/obras/[id]/equipe/actions', () => ({
  salvarPessoa: async () => ({}),
  tirarPessoa: async () => ({}),
  porDeVolta: async () => ({}),
}));

const { FormularioDaPessoa } = await import('@/app/(app)/obras/[id]/equipe/person-form');

const OBRA = '11111111-1111-4111-8111-111111111111';

describe('textos da equipe (#73)', () => {
  it('iniciais: primeira e última palavra, só letras', () => {
    expect(iniciais('Zé Carlos')).toBe('ZC');
    expect(iniciais('Antônio de Souza')).toBe('AS');
    expect(iniciais('Ana')).toBe('A');
    expect(iniciais('  "Tião"  ')).toBe('T');
    expect(iniciais('123')).toBe('');
  });

  it('conta pessoas no singular e no plural', () => {
    expect(team.peopleCount(1)).toBe('1 pessoa');
    expect(team.peopleCount(7)).toBe('7 pessoas');
  });

  it('volta para o formulário de onde veio, ou para o diário', () => {
    expect(voltarDaEquipe(OBRA, lerOrigem('hoje'))).toBe(`/obras/${OBRA}/diario/hoje`);
    expect(voltarDaEquipe(OBRA, lerOrigem('2026-12-15'))).toBe(`/obras/${OBRA}/diario/2026-12-15/editar`);
    expect(voltarDaEquipe(OBRA, lerOrigem('https://outro.site'))).toBe(`/obras/${OBRA}/diario`);
    expect(voltarDaEquipe(OBRA, lerOrigem(['hoje']))).toBe(`/obras/${OBRA}/diario`);
    expect(voltarDaEquipe(OBRA, lerOrigem('2026-02-31'))).toBe(`/obras/${OBRA}/diario`);
  });

  it('o endereço guarda só a origem e o aviso, nunca o nome', () => {
    expect(naEquipe(OBRA, '', undefined)).toBe(`/obras/${OBRA}/equipe`);
    expect(naEquipe(OBRA, '/nova', 'hoje', 'outra')).toBe(`/obras/${OBRA}/equipe/nova?de=hoje&outra=1`);
    expect(avisoDaEquipe({ salva: '1' })).toBe(team.notices.salva);
    expect(avisoDaEquipe({ salva: 'Zé' })).toBeUndefined();
    expect(avisoDaEquipe({})).toBeUndefined();
  });
});

describe('formulário da pessoa (#73)', () => {
  it('nova pessoa: nome, chips de função e os dois botões de salvar', () => {
    const html = renderToStaticMarkup(
      createElement(FormularioDaPessoa, { obraId: OBRA, obraNome: 'Casa', de: 'hoje' }),
    );
    expect(html).toContain('Nova pessoa');
    expect(html).toContain('Pode ser o apelido. Ex.: Zé Carlos.');
    expect(html).toContain('role="radiogroup"');
    for (const funcao of ['Mestre de obras', 'Pedreiro', 'Servente', 'Pintor', 'Outra'])
      expect(html).toContain(`>${funcao}</button>`);
    expect(html).toContain('Salvar pessoa');
    expect(html).toContain('Salvar e adicionar outra');
    expect(html).not.toContain('Tirar da equipe');
    expect(html).not.toContain('Qual função?');
    expect(html).toContain('name="de" value="hoje"');
  });

  it('editar: função fora dos chips abre "Qual função?", e tem "Tirar da equipe"', () => {
    const html = renderToStaticMarkup(
      createElement(FormularioDaPessoa, {
        obraId: OBRA,
        obraNome: 'Casa',
        de: undefined,
        pessoa: { id: '22222222-2222-4222-8222-222222222222', nome: 'Tião', funcao: 'Gesseiro' },
      }),
    );
    expect(html).toContain('Editar pessoa');
    expect(html).toContain('Qual função?');
    expect(html).toContain('value="Gesseiro"');
    expect(html).toMatch(/aria-checked="true"[^>]*>Outra</);
    expect(html).toContain('Tirar da equipe');
    expect(html).not.toContain('Salvar e adicionar outra');
  });
});
