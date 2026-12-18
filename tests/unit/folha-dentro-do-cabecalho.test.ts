// Bug #100: na folha "Compartilhar o diário", o botão de fechar aparecia como
// um quadrado vazio. A folha é um <dialog> que fica dentro do <header
// class="cabecalho-tela"> da página do dia, e a regra dos botões do cabeçalho
// pintava o X com a cor do texto sobre tinta, que é a cor do fundo da folha.
// O que se via era só o contorno de foco. Estes testes conferem que um botão
// de ícone dentro de uma folha no cabeçalho volta à cor do texto da folha.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const APP = path.resolve(import.meta.dirname, '..', '..', 'src', 'app');
const TOKENS = readFileSync(path.join(APP, 'tokens.css'), 'utf8');
const COMPONENTES = readFileSync(path.join(APP, 'componentes.css'), 'utf8');

function regra(seletor: string): string {
  const inicio = COMPONENTES.indexOf(`\n${seletor} {\n`);
  if (inicio < 0) throw new Error(`regra ${seletor} não existe`);
  return COMPONENTES.slice(inicio, COMPONENTES.indexOf('}', inicio));
}

function cor(seletor: string): string {
  const valor = regra(seletor).match(/\n\s*color:\s*([^;]+);/)?.[1];
  if (!valor) throw new Error(`${seletor} não tem color`);
  return valor.trim();
}

function token(nome: string): string {
  const valor = TOKENS.match(new RegExp(`${nome}:\\s*([^;]+);`))?.[1];
  if (!valor) throw new Error(`token ${nome} não existe`);
  return valor.trim().toLowerCase();
}

function valorDe(expressao: string): string {
  const nome = expressao.match(/^var\((--[a-z0-9-]+)\)$/)?.[1];
  return nome ? token(nome) : expressao.toLowerCase();
}

describe('folha aberta de dentro do cabeçalho (bug #100)', () => {
  it('o X de uma folha no cabeçalho não fica da cor do fundo da folha', () => {
    const fundoDaFolha = valorDe(
      regra('.folha')
        .match(/\n\s*background:\s*([^;]+);/)?.[1]
        ?.trim() ?? '',
    );
    expect(valorDe(cor('.cabecalho-tela dialog .botao-icone'))).not.toBe(fundoDaFolha);
  });

  it('o X volta à cor do texto da folha', () => {
    expect(cor('.cabecalho-tela dialog .botao-icone')).toBe(cor('.folha'));
  });

  it('a regra da folha vem depois da regra do cabeçalho e pesa mais', () => {
    const cabecalho = COMPONENTES.indexOf('\n.cabecalho-tela .botao-icone {\n');
    const folha = COMPONENTES.indexOf('\n.cabecalho-tela dialog .botao-icone {\n');
    expect(cabecalho).toBeGreaterThan(-1);
    expect(folha).toBeGreaterThan(cabecalho);
  });

  it('o X pressionado continua legível sobre o amarelo', () => {
    expect(cor('.cabecalho-tela dialog .botao-icone:active')).toBe(cor('.botao-icone:active'));
  });

  it('o problema existia: sem a correção, o cabeçalho pintaria o X da cor do fundo da folha', () => {
    expect(valorDe(cor('.cabecalho-tela .botao-icone'))).toBe(valorDe('var(--cor-fundo)'));
  });
});
