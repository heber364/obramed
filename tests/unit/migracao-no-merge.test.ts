// Migração de produção sozinha no merge: o workflow "Migrar banco de produção"
// dispara com push na main que muda db/migracoes/. Isso só funciona porque PR
// com migração nunca entra pelo merge automático (que usa o GITHUB_TOKEN e não
// dispara push): ele ganha o rótulo precisa-heber e o Héber faz o merge. Se uma
// das duas regras mudar sem a outra, a migração deixa de rodar sozinha.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const RAIZ = path.resolve(import.meta.dirname, '..', '..');
const ler = (arquivo: string) => readFileSync(path.join(RAIZ, '.github', 'workflows', arquivo), 'utf8');

/** O bloco `on:` do workflow, até a próxima chave de primeiro nível. */
function gatilhos(workflow: string): string {
  const inicio = workflow.search(/^on:\s*$/m);
  expect(inicio).toBeGreaterThanOrEqual(0);
  const resto = workflow.slice(inicio + 'on:'.length);
  const fim = resto.search(/^\S/m);
  return fim === -1 ? resto : resto.slice(0, fim);
}

describe('migração de produção no merge', () => {
  const migrar = ler('migrar-producao.yml');
  const on = gatilhos(migrar);

  it('dispara com push na main que muda db/migracoes/', () => {
    expect(on).toMatch(/^ {2}push:\n {4}branches: \[main\]\n {4}paths: \['db\/migracoes\/\*\*'\]$/m);
  });

  it('continua com o disparo à mão', () => {
    expect(on).toMatch(/^ {2}workflow_dispatch:/m);
  });

  it('o job aceita o evento push da main', () => {
    expect(migrar).toContain("(github.event_name == 'push' && github.ref == 'refs/heads/main')");
  });

  it('PR com migração fica para o Héber, e não para o merge automático', () => {
    const padrao = /PADRAO: '([^']+)'/.exec(ler('merge-automatico.yml'))?.[1];
    expect(padrao).toBeDefined();
    expect(new RegExp(padrao ?? '$^').test('db/migracoes/0013_nova.sql')).toBe(true);
  });
});
