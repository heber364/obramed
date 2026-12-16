import { randomUUID } from 'node:crypto';
import type { Obra, Sessao, Usuario } from '@/dominio/entidades';
import type { Dados } from '@/dominio/repositorios';

/**
 * Adaptador em memória das mesmas portas. Serve para testes rápidos e como
 * prova de que as interfaces não dependem do Postgres: ele passa nos mesmos
 * testes de contrato. Não tem RLS, então o isolamento vem só do filtro por
 * empresaId, como teria de ser em qualquer banco sem RLS.
 */
export function criarDadosEmMemoria(): Dados {
  const usuarios = new Map<string, Usuario>();
  const sessoes = new Map<string, Sessao>();
  const tentativas: { chave: string; em: Date }[] = [];
  const membros: { empresaId: string; usuarioId: string; em: number }[] = [];
  const empresas = new Set<string>();
  const obras: Obra[] = [];
  let relogio = 0;

  return {
    usuarios: {
      async buscarPorEmail(email) {
        return [...usuarios.values()].find((u) => u.email === email);
      },
    },
    sessoes: {
      async criar(s) {
        sessoes.set(s.idHash, { ...s });
      },
      async buscar(idHash) {
        const s = sessoes.get(idHash);
        return s && { ...s };
      },
      async remover(idHash) {
        sessoes.delete(idHash);
      },
    },
    tentativasLogin: {
      async contarDesde(chaves, desde) {
        return Object.fromEntries(
          chaves.map((c) => [c, tentativas.filter((t) => t.chave === c && t.em > desde).length]),
        );
      },
      async registrar(chaves) {
        for (const chave of chaves) tentativas.push({ chave, em: new Date() });
      },
      async limpar(chave) {
        for (let i = tentativas.length - 1; i >= 0; i--)
          if (tentativas[i]?.chave === chave) tentativas.splice(i, 1);
      },
    },
    async criarConta(c) {
      if ([...usuarios.values()].some((u) => u.email === c.email)) return 'email_em_uso';
      usuarios.set(c.usuarioId, { id: c.usuarioId, email: c.email, nome: c.nome, senhaHash: c.senhaHash });
      empresas.add(c.empresaId);
      membros.push({ empresaId: c.empresaId, usuarioId: c.usuarioId, em: relogio++ });
      return 'criada';
    },
    async empresasDoUsuario(usuarioId) {
      return membros
        .filter((m) => m.usuarioId === usuarioId)
        .sort((a, b) => a.em - b.em)
        .map((m) => m.empresaId);
    },
    async naEmpresa(ctx, fn) {
      const { empresaId, usuarioId } = ctx;
      const daEmpresa = (id: string) => obras.find((o) => o.id === id && o.empresaId === empresaId);
      const nomeDe = (id: string | null) => (id ? (usuarios.get(id)?.nome ?? null) : null);
      const copia = (o: Obra): Obra => ({ ...o, criadaPorNome: nomeDe(o.criadaPor) });
      const maisNovaPrimeiro = (a: Obra, b: Obra) => b.criadoEm.getTime() - a.criadoEm.getTime();
      return fn({
        obras: {
          async listar() {
            return obras
              .filter((o) => o.empresaId === empresaId)
              .sort(maisNovaPrimeiro)
              .map(copia);
          },
          async listarAtivas() {
            return obras
              .filter((o) => o.empresaId === empresaId && o.arquivadaEm === null)
              .sort(maisNovaPrimeiro)
              .map(copia);
          },
          async contarAtivas() {
            return obras.filter((o) => o.empresaId === empresaId && o.arquivadaEm === null).length;
          },
          async buscar(id) {
            const o = daEmpresa(id);
            return o && copia(o);
          },
          async criar(d) {
            const obra: Obra = {
              id: randomUUID(),
              empresaId,
              nome: d.nome,
              endereco: d.endereco ?? null,
              inicio: d.inicio ?? null,
              valorPrevistoCentavos: d.valorPrevistoCentavos ?? null,
              criadaPor: usuarioId,
              criadaPorNome: null,
              // Relógio que só anda para frente: duas obras criadas no mesmo
              // milissegundo ainda ficam em ordem.
              criadoEm: new Date(Date.now() + relogio++),
              arquivadaEm: null,
            };
            obras.push(obra);
            return copia(obra);
          },
          async alterar(id, d) {
            const o = daEmpresa(id);
            if (!o) return undefined;
            if (d.nome !== undefined) o.nome = d.nome;
            if (d.endereco !== undefined) o.endereco = d.endereco;
            if (d.inicio !== undefined) o.inicio = d.inicio;
            if (d.valorPrevistoCentavos !== undefined) o.valorPrevistoCentavos = d.valorPrevistoCentavos;
            return copia(o);
          },
          async arquivar(id) {
            const o = daEmpresa(id);
            if (!o || o.arquivadaEm !== null) return false;
            o.arquivadaEm = new Date();
            return true;
          },
        },
      });
    },
  };
}
