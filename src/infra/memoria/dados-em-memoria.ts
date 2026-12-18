import { randomUUID } from 'node:crypto';
import { ordemDosTotaisPorEtapa } from '@/dominio/regras/despesa-por-etapa';
import { percentualDaObra } from '@/dominio/regras/etapas';
import { hojeEmSaoPaulo } from '@/lib/datas';
import {
  AssinaturaEmOutraSituacao,
  DIAS_DE_TESTE,
  LimiteDoPlano,
  ObraSoConsulta,
  SoODonoMudaOPlano,
  TesteJaUsado,
  limiteDeObras,
  obrasSoConsulta,
  planoVigente,
} from '@/dominio/regras/planos';
import type {
  Arquivo,
  Assinatura,
  DadosDaCobranca,
  DiaDoLink,
  Etapa,
  FiltroDeLancamentos,
  FuncaoDoDia,
  Lancamento,
  MudancaDeAndamento,
  Obra,
  Papel,
  PessoaDaEquipe,
  PresencaDoDia,
  RegistroDoDiario,
  Sessao,
  TotalPorCategoria,
  TotalPorEtapa,
  Usuario,
} from '@/dominio/entidades';
import type {
  ArquivosRepositorio,
  Dados,
  DiarioRepositorio,
  EquipeRepositorio,
  EtapasRepositorio,
} from '@/dominio/repositorios';

/** O adaptador em memória, com o que só os testes usam. */
export interface DadosEmMemoria extends Dados {
  /** Faz o papel da cobrança (#79): muda a assinatura de uma empresa. */
  mudarAssinatura(empresaId: string, assinatura: Assinatura): void;
}

/**
 * Adaptador em memória das mesmas portas. Serve para testes rápidos e como
 * prova de que as interfaces não dependem do Postgres: ele passa nos mesmos
 * testes de contrato. Não tem RLS, então o isolamento vem só do filtro por
 * empresaId, como teria de ser em qualquer banco sem RLS.
 */
export function criarDadosEmMemoria(): DadosEmMemoria {
  const usuarios = new Map<string, Usuario>();
  const sessoes = new Map<string, Sessao>();
  const tentativas: { chave: string; em: Date }[] = [];
  const membros: { empresaId: string; usuarioId: string; papel: Papel; em: number }[] = [];
  const empresas = new Map<string, string>();
  const assinaturas = new Map<string, Assinatura>();
  // Espelho das colunas da cobrança (migração 0011) e dos eventos processados.
  const cobrancas = new Map<
    string,
    DadosDaCobranca & { checkoutId: string | null; clienteId: string | null }
  >();
  const eventosProcessados = new Set<string>();
  const cobrancaVazia = () => ({
    ciclo: null,
    formaDePagamento: null,
    finalDoCartao: null,
    proximaCobranca: null,
    cobrancaPendenteId: null,
    gateway: null,
    gatewayAssinaturaId: null,
    checkoutId: null,
    clienteId: null,
  });
  const cobrancaDa = (empresaId: string) => {
    let c = cobrancas.get(empresaId);
    if (!c) {
      c = cobrancaVazia();
      cobrancas.set(empresaId, c);
    }
    return c;
  };
  const obras: Obra[] = [];
  const lancamentos: (Lancamento & { excluidoEm: Date | null; excluidoPor: string | null })[] = [];
  const etapas: (Etapa & { arquivadaEm: Date | null; criadoEm: Date })[] = [];
  const historico: (MudancaDeAndamento & { empresaId: string })[] = [];
  const diario: RegistroDoDiario[] = [];
  const pessoas: (PessoaDaEquipe & { empresaId: string })[] = [];
  const presencas: (PresencaDoDia & { empresaId: string; registroId: string })[] = [];
  const arquivos: (Arquivo & { excluidoEm: Date | null; excluidoPor: string | null })[] = [];
  const links: {
    id: string;
    empresaId: string;
    obraId: string;
    tokenHash: string;
    valeAte: Date;
    criadoPor: string | null;
    criadoEm: Date;
    revogadoEm: Date | null;
  }[] = [];
  let relogio = 0;
  // Relógio que só anda para frente: duas coisas criadas no mesmo
  // milissegundo ainda ficam em ordem.
  const agora = () => new Date(Date.now() + relogio++);
  const hex = (hash: Uint8Array) => Buffer.from(hash).toString('hex');
  const linkQueVale = (hash: Uint8Array) =>
    hash.length === 32
      ? links.find((l) => l.tokenHash === hex(hash) && l.revogadoEm === null && l.valeAte > new Date())
      : undefined;

  return {
    cobranca: {
      // Espelho de aplicar_evento_de_cobranca (migração 0011).
      async aplicarEvento(e) {
        const chave = `${e.gateway}\u0000${e.eventoId}`;
        const achar = (campo: 'gatewayAssinaturaId' | 'checkoutId', valor: string | null) =>
          valor === null
            ? undefined
            : [...cobrancas.entries()].find(([, c]) => c.gateway === e.gateway && c[campo] === valor)?.[0];
        const empresaId = achar('gatewayAssinaturaId', e.assinaturaId) ?? achar('checkoutId', e.checkoutId);
        if (eventosProcessados.has(chave)) return 'repetido';
        eventosProcessados.add(chave);
        if (empresaId === undefined) return 'sem_empresa';

        const m = e.mudanca;
        const a = assinaturas.get(empresaId)!;
        const c = cobrancaDa(empresaId);
        if (e.assinaturaId !== null) c.gatewayAssinaturaId = e.assinaturaId;
        if (e.clienteId !== null) c.clienteId = e.clienteId;
        if (m.plano !== undefined) a.plano = m.plano;
        if (m.situacao !== undefined) a.situacao = m.situacao;
        if (m.testeAte !== undefined) a.testeAte = m.testeAte;
        if (m.pagoAte !== undefined) a.pagoAte = m.pagoAte;
        if (m.proximaCobranca !== undefined) c.proximaCobranca = m.proximaCobranca;
        if (m.ciclo !== undefined) c.ciclo = m.ciclo;
        if (m.formaDePagamento !== undefined) c.formaDePagamento = m.formaDePagamento;
        if (m.finalDoCartao !== undefined) c.finalDoCartao = m.finalDoCartao;
        if (m.cobrancaPendenteId !== undefined) c.cobrancaPendenteId = m.cobrancaPendenteId;
        return 'aplicado';
      },
    },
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
      async registrarEContar(chave, desde) {
        for (let i = tentativas.length - 1; i >= 0; i--) {
          const t = tentativas[i];
          if (t?.chave === chave && t.em <= desde) tentativas.splice(i, 1);
        }
        tentativas.push({ chave, em: new Date() });
        return tentativas.filter((t) => t.chave === chave && t.em > desde).length;
      },
    },
    publico: {
      // A mesma regra das funções obra_do_link e foto_do_link (migração 0007).
      async obraDoLink(tokenHash, diasAntes) {
        const link = linkQueVale(tokenHash);
        if (!link || (diasAntes !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(diasAntes))) return undefined;
        const obra = obras.find((o) => o.id === link.obraId && o.empresaId === link.empresaId);
        if (!obra || obra.arquivadaEm !== null) return undefined;
        const daObra = <T extends { empresaId: string; obraId: string }>(x: T) =>
          x.empresaId === link.empresaId && x.obraId === link.obraId;

        const lancamentosAtivos = lancamentos.filter((l) => daObra(l) && l.excluidoEm === null);
        const etapasAtivas = etapas.filter((e) => daObra(e) && e.arquivadaEm === null);
        const registros = diario.filter(daObra);
        const fotos = arquivos.filter((a) => daObra(a) && a.excluidoEm === null);
        const momentos = [
          ...lancamentosAtivos.map((l) => l.alteradoEm ?? l.criadoEm),
          ...registros.map((d) => d.alteradoEm ?? d.criadoEm),
          ...etapasAtivas.map((e) => e.alteradoEm ?? e.criadoEm),
          ...fotos.map((a) => a.criadoEm),
        ].map((d) => d.getTime());

        const hoje = hojeEmSaoPaulo();
        const amanha = new Date(Date.parse(`${hoje}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
        const antes = diasAntes === undefined || diasAntes > amanha ? amanha : diasAntes;
        const pagina =
          antes <= '2000-01-01'
            ? []
            : registros
                .filter((d) => d.data < antes)
                .sort((a, b) => (a.data < b.data ? 1 : -1))
                .slice(0, 11);
        const dias: DiaDoLink[] = pagina.slice(0, 10).map((d) => ({
          data: d.data,
          clima: d.clima,
          equipe: d.equipe,
          servicos: d.servicos,
          funcoes: funcoesDoDia(presencas.filter((p) => p.registroId === d.id)),
          fotos: fotos
            .filter((a) => a.dataDoDiario === d.data)
            .sort((a, b) => a.criadoEm.getTime() - b.criadoEm.getTime())
            .map((a) => a.id),
        }));
        return {
          obra: obra.nome,
          empresa: empresas.get(link.empresaId) ?? '',
          inicio: obra.inicio,
          percentual: percentualDaObra(etapasAtivas),
          totalGastoCentavos: lancamentosAtivos
            .filter((l) => l.tipo === 'despesa')
            .reduce((s, l) => s + l.valorCentavos, 0),
          atualizadoEm: momentos.length > 0 ? new Date(Math.max(...momentos)) : null,
          dias,
          maisDias: pagina.length > 10,
        };
      },
      async fotoDoLink(tokenHash, arquivoId) {
        const link = linkQueVale(tokenHash);
        if (!link) return undefined;
        const obra = obras.find((o) => o.id === link.obraId && o.empresaId === link.empresaId);
        const a = arquivos.find(
          (x) =>
            x.id === arquivoId &&
            x.empresaId === link.empresaId &&
            x.obraId === link.obraId &&
            x.excluidoEm === null,
        );
        if (!obra || obra.arquivadaEm !== null || !a) return undefined;
        return {
          chave: a.chave,
          tipo: a.tipo,
          chaveMiniatura: a.chaveMiniatura,
          tipoMiniatura: a.tipoMiniatura,
        };
      },
    },
    async criarConta(c) {
      if ([...usuarios.values()].some((u) => u.email === c.email)) return 'email_em_uso';
      usuarios.set(c.usuarioId, { id: c.usuarioId, email: c.email, nome: c.nome, senhaHash: c.senhaHash });
      empresas.set(c.empresaId, c.nomeEmpresa);
      assinaturas.set(c.empresaId, { plano: 'free', situacao: null, testeAte: null, pagoAte: null });
      membros.push({ empresaId: c.empresaId, usuarioId: c.usuarioId, papel: 'dono', em: relogio++ });
      return 'criada';
    },
    mudarAssinatura(empresaId, assinatura) {
      if (!empresas.has(empresaId)) throw new Error('empresa não existe');
      assinaturas.set(empresaId, { ...assinatura });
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

      // Espelho dos gatilhos do plano (migração 0010): criar além do limite dá
      // LimiteDoPlano (OB001); mudar obra só consulta, ou algo dela, dá
      // ObraSoConsulta (OB002). Arquivar e ler continuam livres.
      const assinaturaDaEmpresa = (): Assinatura =>
        assinaturas.get(empresaId) ?? { plano: 'free', situacao: null, testeAte: null, pagoAte: null };
      const limiteAgora = () => limiteDeObras(planoVigente(assinaturaDaEmpresa(), new Date()));
      const exigirDono = () => {
        const m = membros.find((x) => x.empresaId === empresaId && x.usuarioId === usuarioId);
        if (m?.papel !== 'dono') throw new SoODonoMudaOPlano();
      };
      const ativasDaEmpresa = () => obras.filter((o) => o.empresaId === empresaId && o.arquivadaEm === null);
      const exigirEditavel = (obraId: string) => {
        if (obrasSoConsulta(ativasDaEmpresa(), limiteAgora()).has(obraId)) throw new ObraSoConsulta();
      };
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
        etapaId: l.etapaId,
        // Nome atual, mesmo de etapa arquivada (issue 105).
        etapaNome:
          l.etapaId === null
            ? null
            : (etapas.find((e) => e.id === l.etapaId && e.empresaId === empresaId)?.nome ?? null),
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
      // A chave composta da 0012: etapa da mesma empresa e da mesma obra, ativa ou não.
      const etapaEhDaObra = (etapaId: string, obraId: string) =>
        etapas.some((e) => e.id === etapaId && e.empresaId === empresaId && e.obraId === obraId);
      // O check lancamentos_etapa_so_em_despesa da 0012.
      const exigirEtapaSoEmDespesa = (tipo: string, etapaId: string | null) => {
        if (etapaId !== null && tipo !== 'despesa')
          throw new Error('violates check constraint "lancamentos_etapa_so_em_despesa"');
      };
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
          exigirEditavel(obraId);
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
          exigirEditavel(e.obraId);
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
          exigirEditavel(d.obraId);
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
          exigirEditavel(r.obraId);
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

      const pessoaDaEmpresa = (id: string) => pessoas.find((p) => p.id === id && p.empresaId === empresaId);
      const copiaPessoa = (p: (typeof pessoas)[number]): PessoaDaEquipe => ({
        id: p.id,
        nome: p.nome,
        funcao: p.funcao,
        criadoEm: p.criadoEm,
        arquivadaEm: p.arquivadaEm,
      });
      const porNome = (a: { nome: string; id: string }, b: { nome: string; id: string }) => {
        const x = a.nome.toLowerCase();
        const y = b.nome.toLowerCase();
        return x < y ? -1 : x > y ? 1 : a.id < b.id ? -1 : 1;
      };
      const presencasDe = (registroId: string): PresencaDoDia[] =>
        presencas
          .filter((p) => p.empresaId === empresaId && p.registroId === registroId)
          .map((p) => ({ p, pessoa: pessoaDaEmpresa(p.pessoaId)! }))
          .sort((a, b) => porNome(a.pessoa, b.pessoa))
          .map(({ p }) => ({ pessoaId: p.pessoaId, funcao: p.funcao }));
      const repoDaEquipe: EquipeRepositorio = {
        async listar(opcoes = {}) {
          return pessoas
            .filter((p) => p.empresaId === empresaId && (opcoes.comArquivadas || p.arquivadaEm === null))
            .sort(porNome)
            .map(copiaPessoa);
        },
        async buscar(id) {
          const p = pessoaDaEmpresa(id);
          return p && copiaPessoa(p);
        },
        async criar(dados) {
          const p = {
            id: randomUUID(),
            empresaId,
            nome: dados.nome,
            funcao: dados.funcao,
            criadoEm: agora(),
            arquivadaEm: null,
          };
          pessoas.push(p);
          return copiaPessoa(p);
        },
        async alterar(id, dados) {
          const p = pessoaDaEmpresa(id);
          if (!p || p.arquivadaEm !== null) return undefined;
          if (dados.nome !== undefined) p.nome = dados.nome;
          if (dados.funcao !== undefined) p.funcao = dados.funcao;
          return copiaPessoa(p);
        },
        async arquivar(id) {
          const p = pessoaDaEmpresa(id);
          if (!p || p.arquivadaEm !== null) return false;
          p.arquivadaEm = agora();
          return true;
        },
        async porDeVolta(id) {
          const p = pessoaDaEmpresa(id);
          if (!p || p.arquivadaEm === null) return false;
          p.arquivadaEm = null;
          return true;
        },
        async presencasDoRegistro(registroId) {
          return presencasDe(registroId);
        },
        async salvarPresencas(registroId, pessoaIds) {
          const registro = diario.find((d) => d.id === registroId && d.empresaId === empresaId);
          const ids = [...new Set(pessoaIds)];
          if (!registro || !ids.every((id) => pessoaDaEmpresa(id))) return false;
          for (let i = presencas.length - 1; i >= 0; i--) {
            const p = presencas[i]!;
            if (p.empresaId === empresaId && p.registroId === registroId && !ids.includes(p.pessoaId))
              presencas.splice(i, 1);
          }
          for (const id of ids) {
            const ja = presencas.some(
              (p) => p.empresaId === empresaId && p.registroId === registroId && p.pessoaId === id,
            );
            if (!ja)
              presencas.push({ empresaId, registroId, pessoaId: id, funcao: pessoaDaEmpresa(id)!.funcao });
          }
          return true;
        },
        async presencasAnteriores(obraId, data) {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return [];
          const anterior = diario
            .filter(
              (d) =>
                d.empresaId === empresaId &&
                d.obraId === obraId &&
                d.data < data &&
                presencas.some((p) => p.empresaId === empresaId && p.registroId === d.id),
            )
            .sort((a, b) => (a.data < b.data ? 1 : -1))[0];
          return anterior ? presencasDe(anterior.id).map((p) => p.pessoaId) : [];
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
            .sort(
              (a, b) =>
                b.dataDoDiario.localeCompare(a.dataDoDiario) || b.criadoEm.getTime() - a.criadoEm.getTime(),
            )
            .map(copiaArquivo);
        },
        async listarDoDia(obraId, data) {
          return arquivos
            .filter((a) => arquivoVisivel(a) && a.obraId === obraId && a.dataDoDiario === data)
            .sort((a, b) => b.criadoEm.getTime() - a.criadoEm.getTime())
            .map(copiaArquivo);
        },
        async buscar(id) {
          const a = arquivos.find((x) => x.id === id && arquivoVisivel(x));
          return a && copiaArquivo(a);
        },
        async criar(d) {
          if (!UUID.test(d.obraId) || !daEmpresa(d.obraId)) return undefined;
          exigirEditavel(d.obraId);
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
          exigirEditavel(a.obraId);
          a.excluidoEm = agora();
          a.excluidoPor = usuarioId;
          return true;
        },
        async moverParaODia(id, data) {
          const a = arquivos.find((x) => x.id === id && arquivoVisivel(x));
          if (!a || !/^\d{4}-\d{2}-\d{2}$/.test(data)) return false;
          exigirEditavel(a.obraId);
          a.dataDoDiario = data;
          return true;
        },
        async espacoUsado() {
          return arquivos
            .filter(arquivoVisivel)
            .reduce((soma, a) => soma + a.tamanho + a.tamanhoMiniatura, 0);
        },
      };

      const linkAtual = (obraId: string) =>
        links.find((l) => l.empresaId === empresaId && l.obraId === obraId && l.revogadoEm === null);
      const revogarLink = (obraId: string) => {
        const l = linkAtual(obraId);
        if (l) l.revogadoEm = new Date();
        return l !== undefined;
      };
      const copiaDoLink = (l: (typeof links)[number]) => ({
        id: l.id,
        obraId: l.obraId,
        valeAte: l.valeAte,
        criadoEm: l.criadoEm,
        criadoPorNome: nomeDe(l.criadoPor),
      });

      return fn({
        linksDoDono: {
          async atual(obraId) {
            const l = linkAtual(obraId);
            return l && copiaDoLink(l);
          },
          async gerar(obraId, tokenHash, valeAte) {
            const o = daEmpresa(obraId);
            if (!o || o.arquivadaEm !== null || tokenHash.length !== 32) return undefined;
            const criadoEm = agora();
            if (valeAte <= criadoEm || valeAte.getTime() > criadoEm.getTime() + 366 * 86_400_000)
              throw new Error('validade fora da regra');
            if (links.some((l) => l.tokenHash === hex(tokenHash))) throw new Error('token repetido');
            revogarLink(obraId);
            const l = {
              id: randomUUID(),
              empresaId,
              obraId,
              tokenHash: hex(tokenHash),
              valeAte,
              criadoPor: usuarioId ?? null,
              criadoEm,
              revogadoEm: null,
            };
            links.push(l);
            return copiaDoLink(l);
          },
          async revogar(obraId) {
            return revogarLink(obraId);
          },
        },
        assinatura: {
          async daEmpresa() {
            return { ...assinaturaDaEmpresa() };
          },
          async cobranca() {
            const { checkoutId: _c, clienteId: _cl, ...dados } = cobrancaDa(empresaId);
            void _c;
            void _cl;
            return { ...dados };
          },
          // Espelhos das funções da migração 0011.
          async iniciarCheckout(gateway, checkoutId, comTeste) {
            exigirDono();
            if (comTeste && assinaturaDaEmpresa().testeAte !== null) throw new TesteJaUsado();
            const c = cobrancaDa(empresaId);
            c.gateway = gateway;
            c.checkoutId = checkoutId;
          },
          async iniciarTesteComPix(ciclo) {
            exigirDono();
            const a = assinaturaDaEmpresa();
            if (a.testeAte !== null) throw new TesteJaUsado();
            if (planoVigente(a, new Date()) === 'pro') throw new AssinaturaEmOutraSituacao();
            const fim = new Date(Date.now() + DIAS_DE_TESTE * 24 * 60 * 60 * 1000);
            assinaturas.set(empresaId, { plano: 'pro', situacao: 'teste', testeAte: fim, pagoAte: fim });
            Object.assign(cobrancaDa(empresaId), {
              proximaCobranca: fim,
              ciclo,
              formaDePagamento: 'pix',
              finalDoCartao: null,
              cobrancaPendenteId: null,
            });
            return fim;
          },
          async cancelar() {
            exigirDono();
            const a = assinaturaDaEmpresa();
            if (a.plano !== 'pro' || a.situacao === null || a.situacao === 'cancelada') {
              throw new AssinaturaEmOutraSituacao();
            }
            const ate = (a.situacao === 'teste' ? a.testeAte : a.pagoAte) as Date;
            assinaturas.set(empresaId, { ...a, situacao: 'cancelada', pagoAte: ate });
            Object.assign(cobrancaDa(empresaId), {
              proximaCobranca: null,
              cobrancaPendenteId: null,
              checkoutId: null,
            });
            return ate;
          },
        },
        membros: {
          async meuPapel() {
            return membros.find((m) => m.empresaId === empresaId && m.usuarioId === usuarioId)?.papel;
          },
        },
        etapas: repoDeEtapas,
        diario: repoDoDiario,
        equipe: repoDaEquipe,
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
            const limite = limiteAgora();
            if (limite !== null && ativasDaEmpresa().length >= limite) throw new LimiteDoPlano();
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
            if (o.arquivadaEm === null) exigirEditavel(o.id);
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
            exigirEditavel(d.obraId);
            const etapaId = d.etapaId ?? null;
            if (etapaId !== null && !etapaEhDaObra(etapaId, d.obraId)) return undefined;
            exigirEtapaSoEmDespesa(d.tipo, etapaId);
            const l: (typeof lancamentos)[number] = {
              id: randomUUID(),
              empresaId,
              obraId: d.obraId,
              tipo: d.tipo,
              categoria: d.categoria,
              valorCentavos: d.valorCentavos,
              data: d.data,
              descricao: d.descricao ?? null,
              etapaId,
              etapaNome: null,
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
            exigirEditavel(l.obraId);
            if (d.etapaId !== undefined && d.etapaId !== null && !etapaEhDaObra(d.etapaId, l.obraId))
              return undefined;
            exigirEtapaSoEmDespesa(d.tipo ?? l.tipo, d.etapaId === undefined ? l.etapaId : d.etapaId);
            if (d.tipo !== undefined) l.tipo = d.tipo;
            if (d.categoria !== undefined) l.categoria = d.categoria;
            if (d.valorCentavos !== undefined) l.valorCentavos = d.valorCentavos;
            if (d.data !== undefined) l.data = d.data;
            if (d.descricao !== undefined) l.descricao = d.descricao;
            if (d.etapaId !== undefined) l.etapaId = d.etapaId;
            if (Object.values(d).some((v) => v !== undefined)) {
              l.alteradoPor = usuarioId;
              l.alteradoEm = new Date();
            }
            return copiaLancamento(l);
          },
          async excluir(id) {
            const l = lancamentoAtivo(id);
            if (!l) return false;
            exigirEditavel(l.obraId);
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
          async totaisPorEtapa(filtro) {
            const totais = new Map<string | null, TotalPorEtapa>();
            for (const l of filtrados({ ...filtro, tipo: 'despesa' })) {
              const etapa =
                l.etapaId === null
                  ? undefined
                  : etapas.find((e) => e.id === l.etapaId && e.empresaId === empresaId);
              const t = totais.get(l.etapaId) ?? {
                etapaId: l.etapaId,
                nome: etapa?.nome ?? null,
                ordem: etapa?.ordem ?? null,
                arquivada: etapa ? etapa.arquivadaEm !== null : false,
                quantidade: 0,
                totalCentavos: 0,
              };
              t.quantidade += 1;
              t.totalCentavos += l.valorCentavos;
              totais.set(l.etapaId, t);
            }
            return [...totais.values()].sort(ordemDosTotaisPorEtapa);
          },
          async etapaDaUltimaDespesa(obraId) {
            const ultima = lancamentos
              .filter(
                (l) =>
                  l.empresaId === empresaId &&
                  l.obraId === obraId &&
                  l.tipo === 'despesa' &&
                  l.excluidoEm === null,
              )
              .sort((a, b) => b.criadoEm.getTime() - a.criadoEm.getTime())[0];
            if (!ultima || ultima.etapaId === null) return null;
            return etapaAtiva(ultima.etapaId) ? ultima.etapaId : null;
          },
        },
      });
    },
  };
}

/** O mesmo agrupamento da função obra_do_link (migração 0009): mais numerosa primeiro, empate por nome. */
function funcoesDoDia(presencas: readonly PresencaDoDia[]): FuncaoDoDia[] {
  const contagem = new Map<string, number>();
  for (const p of presencas) contagem.set(p.funcao, (contagem.get(p.funcao) ?? 0) + 1);
  return [...contagem]
    .map(([funcao, quantidade]) => ({ funcao, quantidade }))
    .sort((a, b) => b.quantidade - a.quantidade || (a.funcao < b.funcao ? -1 : 1));
}
