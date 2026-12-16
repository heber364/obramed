import { randomUUID } from 'node:crypto';
import type {
  Arquivo,
  Etapa,
  FiltroDeLancamentos,
  Lancamento,
  MudancaDeAndamento,
  Obra,
  RegistroDoDiario,
  Sessao,
  TotalPorCategoria,
  Usuario,
} from '@/dominio/entidades';
import type {
  ArquivosRepositorio,
  Dados,
  DiarioRepositorio,
  EtapasRepositorio,
} from '@/dominio/repositorios';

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
  const lancamentos: (Lancamento & { excluidoEm: Date | null; excluidoPor: string | null })[] = [];
  const etapas: (Etapa & { arquivadaEm: Date | null; criadoEm: Date })[] = [];
  const historico: (MudancaDeAndamento & { empresaId: string })[] = [];
  const diario: RegistroDoDiario[] = [];
  const arquivos: (Arquivo & { excluidoEm: Date | null; excluidoPor: string | null })[] = [];
  let relogio = 0;
  // Relógio que só anda para frente: duas coisas criadas no mesmo
  // milissegundo ainda ficam em ordem.
  const agora = () => new Date(Date.now() + relogio++);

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

      const lancamentoAtivo = (id: string) =>
        lancamentos.find((l) => l.id === id && l.empresaId === empresaId && l.excluidoEm === null);
      const copiaLancamento = (l: Lancamento): Lancamento => ({
        id: l.id,
        empresaId: l.empresaId,
        obraId: l.obraId,
        tipo: l.tipo,
        categoria: l.categoria,
        valorCentavos: l.valorCentavos,
        data: l.data,
        descricao: l.descricao,
        criadoPor: l.criadoPor,
        criadoPorNome: nomeDe(l.criadoPor),
        criadoEm: l.criadoEm,
        alteradoPor: l.alteradoPor,
        alteradoPorNome: nomeDe(l.alteradoPor),
        alteradoEm: l.alteradoEm,
      });
      const filtrados = (f: FiltroDeLancamentos) =>
        lancamentos.filter(
          (l) =>
            l.empresaId === empresaId &&
            l.excluidoEm === null &&
            l.obraId === f.obraId &&
            (f.de === undefined || l.data >= f.de) &&
            (f.ate === undefined || l.data <= f.ate) &&
            (f.tipo === undefined || l.tipo === f.tipo) &&
            (f.categoria === undefined || l.categoria === f.categoria),
        );

      const etapaAtiva = (id: string) =>
        etapas.find((e) => e.id === id && e.empresaId === empresaId && e.arquivadaEm === null);
      const copiaEtapa = (e: Etapa): Etapa => ({
        id: e.id,
        empresaId: e.empresaId,
        obraId: e.obraId,
        nome: e.nome,
        ordem: e.ordem,
        peso: e.peso,
        percentualConcluido: e.percentualConcluido,
        alteradoPor: e.alteradoPor,
        alteradoPorNome: nomeDe(e.alteradoPor),
        alteradoEm: e.alteradoEm,
      });
      const listarEtapas = (obraId: string) =>
        etapas
          .filter((e) => e.empresaId === empresaId && e.obraId === obraId && e.arquivadaEm === null)
          .sort((a, b) => a.ordem - b.ordem || a.criadoEm.getTime() - b.criadoEm.getTime())
          .map(copiaEtapa);

      const repoDeEtapas: EtapasRepositorio = {
        async listar(obraId) {
          return listarEtapas(obraId);
        },
        async buscar(id) {
          const e = etapaAtiva(id);
          return e && copiaEtapa(e);
        },
        async salvarLista(obraId, lista) {
          if (!daEmpresa(obraId)) return undefined;
          const atuais = etapas.filter(
            (e) => e.empresaId === empresaId && e.obraId === obraId && e.arquivadaEm === null,
          );
          // Confere tudo antes de mudar qualquer coisa.
          const mantidas = lista.flatMap((e) => (e.id === undefined ? [] : [e.id]));
          if (new Set(mantidas).size !== mantidas.length) return undefined;
          if (mantidas.some((id) => !atuais.some((e) => e.id === id))) return undefined;

          for (const e of atuais) if (!mantidas.includes(e.id)) e.arquivadaEm = new Date();
          for (const [ordem, item] of lista.entries()) {
            const atual = atuais.find((e) => e.id === item.id);
            if (!atual) {
              etapas.push({
                id: randomUUID(),
                empresaId,
                obraId,
                nome: item.nome,
                ordem,
                peso: item.peso,
                percentualConcluido: 0,
                alteradoPor: null,
                alteradoPorNome: null,
                alteradoEm: null,
                arquivadaEm: null,
                criadoEm: agora(),
              });
            } else if (atual.nome !== item.nome || atual.peso !== item.peso || atual.ordem !== ordem) {
              atual.nome = item.nome;
              atual.peso = item.peso;
              atual.ordem = ordem;
              atual.alteradoPor = usuarioId;
              atual.alteradoEm = new Date();
            }
          }
          return listarEtapas(obraId);
        },
        async atualizarAndamento(id, percentual, esperado) {
          const e = etapaAtiva(id);
          if (!e) return undefined;
          const de = e.percentualConcluido;
          if (esperado !== undefined && esperado !== de)
            return { situacao: 'mudou_antes', etapa: copiaEtapa(e) };
          if (de === percentual) return { situacao: 'sem_mudanca', etapa: copiaEtapa(e) };
          e.percentualConcluido = percentual;
          e.alteradoPor = usuarioId;
          e.alteradoEm = new Date();
          historico.push({
            id: randomUUID(),
            empresaId,
            etapaId: id,
            de,
            para: percentual,
            criadoPor: usuarioId,
            criadoPorNome: null,
            criadoEm: agora(),
          });
          return { situacao: 'salvo', etapa: copiaEtapa(e) };
        },
        async historico(etapaId) {
          return historico
            .filter((h) => h.empresaId === empresaId && h.etapaId === etapaId)
            .sort((a, b) => b.criadoEm.getTime() - a.criadoEm.getTime())
            .map((h) => ({
              id: h.id,
              etapaId: h.etapaId,
              de: h.de,
              para: h.para,
              criadoPor: h.criadoPor,
              criadoPorNome: nomeDe(h.criadoPor),
              criadoEm: h.criadoEm,
            }));
        },
      };

      const copiaRegistro = (r: RegistroDoDiario): RegistroDoDiario => ({
        ...r,
        criadoPorNome: nomeDe(r.criadoPor),
        alteradoPorNome: nomeDe(r.alteradoPor),
      });
      const registroDoDia = (obraId: string, data: string) =>
        diario.find((r) => r.empresaId === empresaId && r.obraId === obraId && r.data === data);

      const repoDoDiario: DiarioRepositorio = {
        async listar(obraId, pagina = {}) {
          if (pagina.antesDe !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(pagina.antesDe)) return [];
          const limite = Math.min(Math.max(Math.trunc(pagina.limite ?? 20), 1), 100);
          return diario
            .filter(
              (r) =>
                r.empresaId === empresaId &&
                r.obraId === obraId &&
                (pagina.antesDe === undefined || r.data < pagina.antesDe),
            )
            .sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0))
            .slice(0, limite)
            .map(copiaRegistro);
        },
        async buscarPorData(obraId, data) {
          const r = registroDoDia(obraId, data);
          return r && copiaRegistro(r);
        },
        async criar(d) {
          if (!daEmpresa(d.obraId)) return undefined;
          if (registroDoDia(d.obraId, d.data)) return { situacao: 'dia_ja_registrado' };
          const r: RegistroDoDiario = {
            id: randomUUID(),
            empresaId,
            obraId: d.obraId,
            data: d.data,
            clima: d.clima,
            equipe: d.equipe,
            servicos: d.servicos,
            criadoPor: usuarioId,
            criadoPorNome: null,
            criadoEm: agora(),
            alteradoPor: null,
            alteradoPorNome: null,
            alteradoEm: null,
          };
          diario.push(r);
          return { situacao: 'salvo', registro: copiaRegistro(r) };
        },
        async alterar(id, d) {
          const r = diario.find((x) => x.id === id && x.empresaId === empresaId);
          if (!r) return undefined;
          const mudancas = Object.entries(d).filter(([, v]) => v !== undefined);
          if (mudancas.length === 0) return { situacao: 'salvo', registro: copiaRegistro(r) };
          if (d.data !== undefined && d.data !== r.data && registroDoDia(r.obraId, d.data))
            return { situacao: 'dia_ja_registrado' };
          if (d.data !== undefined) r.data = d.data;
          if (d.clima !== undefined) r.clima = d.clima;
          if (d.equipe !== undefined) r.equipe = d.equipe;
          if (d.servicos !== undefined) r.servicos = d.servicos;
          r.alteradoPor = usuarioId;
          r.alteradoEm = agora();
          return { situacao: 'salvo', registro: copiaRegistro(r) };
        },
      };

      const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const arquivoVisivel = (a: (typeof arquivos)[number]) =>
        a.empresaId === empresaId && a.excluidoEm === null;
      const copiaArquivo = (a: (typeof arquivos)[number]): Arquivo => {
        const copia: Arquivo & { excluidoEm?: Date | null; excluidoPor?: string | null } = {
          ...a,
          criadoPorNome: nomeDe(a.criadoPor),
        };
        delete copia.excluidoEm;
        delete copia.excluidoPor;
        return copia;
      };
      const repoDeArquivos: ArquivosRepositorio = {
        async listar(obraId) {
          return arquivos
            .filter((a) => arquivoVisivel(a) && a.obraId === obraId)
            .sort((a, b) => b.criadoEm.getTime() - a.criadoEm.getTime())
            .map(copiaArquivo);
        },
        async buscar(id) {
          const a = arquivos.find((x) => x.id === id && arquivoVisivel(x));
          return a && copiaArquivo(a);
        },
        async criar(d) {
          if (!UUID.test(d.obraId) || !daEmpresa(d.obraId)) return undefined;
          // Como a restrição única do banco: chave repetida é erro, não resultado.
          if (arquivos.some((a) => a.chave === d.chave || a.chaveMiniatura === d.chaveMiniatura))
            throw new Error('chave de arquivo repetida');
          const a = {
            id: randomUUID(),
            empresaId,
            ...d,
            criadoPor: usuarioId,
            criadoPorNome: null,
            criadoEm: agora(),
            excluidoEm: null,
            excluidoPor: null,
          };
          arquivos.push(a);
          return copiaArquivo(a);
        },
        async excluir(id) {
          const a = arquivos.find((x) => x.id === id && arquivoVisivel(x));
          if (!a) return false;
          a.excluidoEm = agora();
          a.excluidoPor = usuarioId;
          return true;
        },
        async espacoUsado() {
          return arquivos
            .filter(arquivoVisivel)
            .reduce((soma, a) => soma + a.tamanho + a.tamanhoMiniatura, 0);
        },
      };

      return fn({
        etapas: repoDeEtapas,
        diario: repoDoDiario,
        arquivos: repoDeArquivos,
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
              criadoEm: agora(),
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
        lancamentos: {
          async listar(filtro) {
            return filtrados(filtro)
              .sort((a, b) =>
                a.data === b.data ? b.criadoEm.getTime() - a.criadoEm.getTime() : a.data < b.data ? 1 : -1,
              )
              .map(copiaLancamento);
          },
          async buscar(id) {
            const l = lancamentoAtivo(id);
            return l && copiaLancamento(l);
          },
          async criar(d) {
            if (!daEmpresa(d.obraId)) return undefined;
            const l: (typeof lancamentos)[number] = {
              id: randomUUID(),
              empresaId,
              obraId: d.obraId,
              tipo: d.tipo,
              categoria: d.categoria,
              valorCentavos: d.valorCentavos,
              data: d.data,
              descricao: d.descricao ?? null,
              criadoPor: usuarioId,
              criadoPorNome: null,
              criadoEm: agora(),
              alteradoPor: null,
              alteradoPorNome: null,
              alteradoEm: null,
              excluidoEm: null,
              excluidoPor: null,
            };
            lancamentos.push(l);
            return copiaLancamento(l);
          },
          async alterar(id, d) {
            const l = lancamentoAtivo(id);
            if (!l) return undefined;
            if (d.tipo !== undefined) l.tipo = d.tipo;
            if (d.categoria !== undefined) l.categoria = d.categoria;
            if (d.valorCentavos !== undefined) l.valorCentavos = d.valorCentavos;
            if (d.data !== undefined) l.data = d.data;
            if (d.descricao !== undefined) l.descricao = d.descricao;
            if (Object.values(d).some((v) => v !== undefined)) {
              l.alteradoPor = usuarioId;
              l.alteradoEm = new Date();
            }
            return copiaLancamento(l);
          },
          async excluir(id) {
            const l = lancamentoAtivo(id);
            if (!l) return false;
            l.excluidoEm = new Date();
            l.excluidoPor = usuarioId;
            return true;
          },
          async totaisPorCategoria(filtro) {
            const totais = new Map<string, TotalPorCategoria>();
            for (const l of filtrados(filtro)) {
              const chave = `${l.tipo}:${l.categoria}`;
              const t = totais.get(chave) ?? {
                tipo: l.tipo,
                categoria: l.categoria,
                quantidade: 0,
                totalCentavos: 0,
              };
              t.quantidade += 1;
              t.totalCentavos += l.valorCentavos;
              totais.set(chave, t);
            }
            return [...totais.values()].sort((a, b) =>
              a.tipo === b.tipo ? a.categoria.localeCompare(b.categoria) : a.tipo.localeCompare(b.tipo),
            );
          },
        },
      });
    },
  };
}
