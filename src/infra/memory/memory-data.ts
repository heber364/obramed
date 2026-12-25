import { randomUUID } from 'node:crypto';
import { orderOfTotalsByStage } from '@/domain/rules/expense-by-stage';
import { projectPercent } from '@/domain/rules/stages';
import { todayInSaoPaulo } from '@/lib/dates';
import {
  SubscriptionInOtherStatus,
  TRIAL_DAYS,
  PlanLimit,
  ReadOnlyProject,
  OnlyOwnerChangesPlan,
  TrialAlreadyUsed,
  projectLimit,
  readOnlyProjects,
  currentPlan,
} from '@/domain/rules/plans';
import type {
  Photo,
  Subscription,
  BillingData,
  OwnerLinkDay,
  Stage,
  EntryFilter,
  JobTitleCount,
  Entry,
  ProgressChange,
  Project,
  Role,
  CrewMember,
  DayAttendance,
  DiaryEntry,
  Session,
  TotalByCategory,
  TotalByStage,
  User,
} from '@/domain/entities';
import type {
  PhotosRepository,
  Data,
  DiaryRepository,
  CrewRepository,
  StagesRepository,
} from '@/domain/repositories';

/** O adaptador em memória, com o que só os testes usam. */
export interface DadosEmMemoria extends Data {
  /** Faz o papel da cobrança (#79): muda a assinatura de uma empresa. */
  mudarAssinatura(companyId: string, assinatura: Subscription): void;
}

/**
 * Adaptador em memória das mesmas portas. Serve para testes rápidos e como
 * prova de que as interfaces não dependem do Postgres: ele passa nos mesmos
 * testes de contrato. Não tem RLS, então o isolamento vem só do filtro por
 * companyId, como teria de ser em qualquer banco sem RLS.
 */
export function criarDadosEmMemoria(): DadosEmMemoria {
  const usuarios = new Map<string, User>();
  const sessoes = new Map<string, Session>();
  const tentativas: { chave: string; em: Date }[] = [];
  const membros: { companyId: string; userId: string; papel: Role; em: number }[] = [];
  const empresas = new Map<string, string>();
  const assinaturas = new Map<string, Subscription>();
  // Espelho das colunas da cobrança (migração 0011) e dos eventos processados.
  const cobrancas = new Map<string, BillingData & { checkoutId: string | null; customerId: string | null }>();
  const eventosProcessados = new Set<string>();
  const cobrancaVazia = () => ({
    cycle: null,
    paymentMethod: null,
    cardLast4: null,
    nextChargeAt: null,
    pendingChargeId: null,
    gateway: null,
    gatewaySubscriptionId: null,
    checkoutId: null,
    customerId: null,
  });
  const cobrancaDa = (companyId: string) => {
    let c = cobrancas.get(companyId);
    if (!c) {
      c = cobrancaVazia();
      cobrancas.set(companyId, c);
    }
    return c;
  };
  const obras: Project[] = [];
  const lancamentos: (Entry & { deletedAt: Date | null; deletedBy: string | null })[] = [];
  const etapas: (Stage & { archivedAt: Date | null; createdAt: Date })[] = [];
  const historico: (ProgressChange & { companyId: string })[] = [];
  const diario: DiaryEntry[] = [];
  const pessoas: (CrewMember & { companyId: string })[] = [];
  const presencas: (DayAttendance & { companyId: string; entryId: string })[] = [];
  const arquivos: (Photo & { deletedAt: Date | null; deletedBy: string | null })[] = [];
  const links: {
    id: string;
    companyId: string;
    projectId: string;
    tokenHash: string;
    validUntil: Date;
    createdBy: string | null;
    createdAt: Date;
    revokedAt: Date | null;
  }[] = [];
  let relogio = 0;
  // Relógio que só anda para frente: duas coisas criadas no mesmo
  // milissegundo ainda ficam em ordem.
  const agora = () => new Date(Date.now() + relogio++);
  const hex = (hash: Uint8Array) => Buffer.from(hash).toString('hex');
  const linkQueVale = (hash: Uint8Array) =>
    hash.length === 32
      ? links.find((l) => l.tokenHash === hex(hash) && l.revokedAt === null && l.validUntil > new Date())
      : undefined;

  return {
    billing: {
      // Espelho de aplicar_evento_de_cobranca (migração 0011).
      async applyEvent(e) {
        const chave = `${e.gateway}\u0000${e.eventId}`;
        const achar = (campo: 'gatewaySubscriptionId' | 'checkoutId', valor: string | null) =>
          valor === null
            ? undefined
            : [...cobrancas.entries()].find(([, c]) => c.gateway === e.gateway && c[campo] === valor)?.[0];
        const companyId =
          achar('gatewaySubscriptionId', e.subscriptionId) ?? achar('checkoutId', e.checkoutId);
        if (eventosProcessados.has(chave)) return 'repetido';
        eventosProcessados.add(chave);
        if (companyId === undefined) return 'sem_empresa';

        const m = e.change;
        const a = assinaturas.get(companyId)!;
        const c = cobrancaDa(companyId);
        if (e.subscriptionId !== null) c.gatewaySubscriptionId = e.subscriptionId;
        if (e.customerId !== null) c.customerId = e.customerId;
        if (m.plan !== undefined) a.plan = m.plan;
        if (m.status !== undefined) a.status = m.status;
        if (m.trialEndsAt !== undefined) a.trialEndsAt = m.trialEndsAt;
        if (m.paidUntil !== undefined) a.paidUntil = m.paidUntil;
        if (m.nextChargeAt !== undefined) c.nextChargeAt = m.nextChargeAt;
        if (m.cycle !== undefined) c.cycle = m.cycle;
        if (m.paymentMethod !== undefined) c.paymentMethod = m.paymentMethod;
        if (m.cardLast4 !== undefined) c.cardLast4 = m.cardLast4;
        if (m.pendingChargeId !== undefined) c.pendingChargeId = m.pendingChargeId;
        return 'aplicado';
      },
    },
    users: {
      async findByEmail(email) {
        return [...usuarios.values()].find((u) => u.email === email);
      },
    },
    sessions: {
      async create(s) {
        sessoes.set(s.idHash, { ...s });
      },
      async find(idHash) {
        const s = sessoes.get(idHash);
        return s && { ...s };
      },
      async remove(idHash) {
        sessoes.delete(idHash);
      },
    },
    loginAttempts: {
      async countSince(chaves, desde) {
        return Object.fromEntries(
          chaves.map((c) => [c, tentativas.filter((t) => t.chave === c && t.em > desde).length]),
        );
      },
      async record(chaves) {
        for (const chave of chaves) tentativas.push({ chave, em: new Date() });
      },
      async clear(chave) {
        for (let i = tentativas.length - 1; i >= 0; i--)
          if (tentativas[i]?.chave === chave) tentativas.splice(i, 1);
      },
      async recordAndCount(chave, desde) {
        for (let i = tentativas.length - 1; i >= 0; i--) {
          const t = tentativas[i];
          if (t?.chave === chave && t.em <= desde) tentativas.splice(i, 1);
        }
        tentativas.push({ chave, em: new Date() });
        return tentativas.filter((t) => t.chave === chave && t.em > desde).length;
      },
    },
    publicReader: {
      // A mesma regra das funções obra_do_link e foto_do_link (migração 0007).
      async projectForLink(tokenHash, diasAntes) {
        const link = linkQueVale(tokenHash);
        if (!link || (diasAntes !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(diasAntes))) return undefined;
        const obra = obras.find((o) => o.id === link.projectId && o.companyId === link.companyId);
        if (!obra || obra.archivedAt !== null) return undefined;
        const daObra = <T extends { companyId: string; projectId: string }>(x: T) =>
          x.companyId === link.companyId && x.projectId === link.projectId;

        const lancamentosAtivos = lancamentos.filter((l) => daObra(l) && l.deletedAt === null);
        const etapasAtivas = etapas.filter((e) => daObra(e) && e.archivedAt === null);
        const registros = diario.filter(daObra);
        const fotos = arquivos.filter((a) => daObra(a) && a.deletedAt === null);
        const momentos = [
          ...lancamentosAtivos.map((l) => l.updatedAt ?? l.createdAt),
          ...registros.map((d) => d.updatedAt ?? d.createdAt),
          ...etapasAtivas.map((e) => e.updatedAt ?? e.createdAt),
          ...fotos.map((a) => a.createdAt),
        ].map((d) => d.getTime());

        const hoje = todayInSaoPaulo();
        const amanha = new Date(Date.parse(`${hoje}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
        const antes = diasAntes === undefined || diasAntes > amanha ? amanha : diasAntes;
        const pagina =
          antes <= '2000-01-01'
            ? []
            : registros
                .filter((d) => d.date < antes)
                .sort((a, b) => (a.date < b.date ? 1 : -1))
                .slice(0, 11);
        const dias: OwnerLinkDay[] = pagina.slice(0, 10).map((d) => ({
          date: d.date,
          weather: d.weather,
          crewSize: d.crewSize,
          services: d.services,
          jobTitles: funcoesDoDia(presencas.filter((p) => p.entryId === d.id)),
          photos: fotos
            .filter((a) => a.diaryDate === d.date)
            .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
            .map((a) => a.id),
        }));
        return {
          project: obra.name,
          company: empresas.get(link.companyId) ?? '',
          startDate: obra.startDate,
          percent: projectPercent(etapasAtivas),
          totalSpentCents: lancamentosAtivos
            .filter((l) => l.type === 'despesa')
            .reduce((s, l) => s + l.amountCents, 0),
          updatedAt: momentos.length > 0 ? new Date(Math.max(...momentos)) : null,
          days: dias,
          hasMoreDays: pagina.length > 10,
        };
      },
      async photoForLink(tokenHash, photoId) {
        const link = linkQueVale(tokenHash);
        if (!link) return undefined;
        const obra = obras.find((o) => o.id === link.projectId && o.companyId === link.companyId);
        const a = arquivos.find(
          (x) =>
            x.id === photoId &&
            x.companyId === link.companyId &&
            x.projectId === link.projectId &&
            x.deletedAt === null,
        );
        if (!obra || obra.archivedAt !== null || !a) return undefined;
        return {
          key: a.key,
          type: a.type,
          thumbnailKey: a.thumbnailKey,
          thumbnailType: a.thumbnailType,
        };
      },
    },
    async createAccount(c) {
      if ([...usuarios.values()].some((u) => u.email === c.email)) return 'email_em_uso';
      usuarios.set(c.userId, { id: c.userId, email: c.email, name: c.name, passwordHash: c.passwordHash });
      empresas.set(c.companyId, c.companyName);
      assinaturas.set(c.companyId, { plan: 'free', status: null, trialEndsAt: null, paidUntil: null });
      membros.push({ companyId: c.companyId, userId: c.userId, papel: 'dono', em: relogio++ });
      return 'criada';
    },
    mudarAssinatura(companyId, assinatura) {
      if (!empresas.has(companyId)) throw new Error('empresa não existe');
      assinaturas.set(companyId, { ...assinatura });
    },
    async companiesOfUser(userId) {
      return membros
        .filter((m) => m.userId === userId)
        .sort((a, b) => a.em - b.em)
        .map((m) => m.companyId);
    },
    async forCompany(ctx, fn) {
      const { companyId, userId } = ctx;
      const daEmpresa = (id: string) => obras.find((o) => o.id === id && o.companyId === companyId);

      // Espelho dos gatilhos do plano (migração 0010): criar além do limite dá
      // LimiteDoPlano (OB001); mudar obra só consulta, ou algo dela, dá
      // ObraSoConsulta (OB002). Arquivar e ler continuam livres.
      const assinaturaDaEmpresa = (): Subscription =>
        assinaturas.get(companyId) ?? { plan: 'free', status: null, trialEndsAt: null, paidUntil: null };
      const limiteAgora = () => projectLimit(currentPlan(assinaturaDaEmpresa(), new Date()));
      const exigirDono = () => {
        const m = membros.find((x) => x.companyId === companyId && x.userId === userId);
        if (m?.papel !== 'dono') throw new OnlyOwnerChangesPlan();
      };
      const ativasDaEmpresa = () => obras.filter((o) => o.companyId === companyId && o.archivedAt === null);
      const exigirEditavel = (projectId: string) => {
        if (readOnlyProjects(ativasDaEmpresa(), limiteAgora()).has(projectId)) throw new ReadOnlyProject();
      };
      const nomeDe = (id: string | null) => (id ? (usuarios.get(id)?.name ?? null) : null);
      const copia = (o: Project): Project => ({ ...o, createdByName: nomeDe(o.createdBy) });
      const maisNovaPrimeiro = (a: Project, b: Project) => b.createdAt.getTime() - a.createdAt.getTime();

      const lancamentoAtivo = (id: string) =>
        lancamentos.find((l) => l.id === id && l.companyId === companyId && l.deletedAt === null);
      const copiaLancamento = (l: Entry): Entry => ({
        id: l.id,
        companyId: l.companyId,
        projectId: l.projectId,
        type: l.type,
        category: l.category,
        amountCents: l.amountCents,
        date: l.date,
        description: l.description,
        stageId: l.stageId,
        // Nome atual, mesmo de etapa arquivada (issue 105).
        stageName:
          l.stageId === null
            ? null
            : (etapas.find((e) => e.id === l.stageId && e.companyId === companyId)?.name ?? null),
        createdBy: l.createdBy,
        createdByName: nomeDe(l.createdBy),
        createdAt: l.createdAt,
        updatedBy: l.updatedBy,
        updatedByName: nomeDe(l.updatedBy),
        updatedAt: l.updatedAt,
      });
      const filtrados = (f: EntryFilter) =>
        lancamentos.filter(
          (l) =>
            l.companyId === companyId &&
            l.deletedAt === null &&
            l.projectId === f.projectId &&
            (f.from === undefined || l.date >= f.from) &&
            (f.to === undefined || l.date <= f.to) &&
            (f.type === undefined || l.type === f.type) &&
            (f.category === undefined || l.category === f.category),
        );

      const etapaAtiva = (id: string) =>
        etapas.find((e) => e.id === id && e.companyId === companyId && e.archivedAt === null);
      // A chave composta da 0012: etapa da mesma empresa e da mesma obra, ativa ou não.
      const etapaEhDaObra = (stageId: string, projectId: string) =>
        etapas.some((e) => e.id === stageId && e.companyId === companyId && e.projectId === projectId);
      // O check lancamentos_etapa_so_em_despesa da 0012.
      const exigirEtapaSoEmDespesa = (tipo: string, stageId: string | null) => {
        if (stageId !== null && tipo !== 'despesa')
          throw new Error('violates check constraint "lancamentos_etapa_so_em_despesa"');
      };
      const copiaEtapa = (e: Stage): Stage => ({
        id: e.id,
        companyId: e.companyId,
        projectId: e.projectId,
        name: e.name,
        position: e.position,
        weight: e.weight,
        percentComplete: e.percentComplete,
        updatedBy: e.updatedBy,
        updatedByName: nomeDe(e.updatedBy),
        updatedAt: e.updatedAt,
      });
      const listarEtapas = (projectId: string) =>
        etapas
          .filter((e) => e.companyId === companyId && e.projectId === projectId && e.archivedAt === null)
          .sort((a, b) => a.position - b.position || a.createdAt.getTime() - b.createdAt.getTime())
          .map(copiaEtapa);

      const repoDeEtapas: StagesRepository = {
        async list(projectId) {
          return listarEtapas(projectId);
        },
        async find(id) {
          const e = etapaAtiva(id);
          return e && copiaEtapa(e);
        },
        async saveList(projectId, lista) {
          if (!daEmpresa(projectId)) return undefined;
          exigirEditavel(projectId);
          const atuais = etapas.filter(
            (e) => e.companyId === companyId && e.projectId === projectId && e.archivedAt === null,
          );
          // Confere tudo antes de mudar qualquer coisa.
          const mantidas = lista.flatMap((e) => (e.id === undefined ? [] : [e.id]));
          if (new Set(mantidas).size !== mantidas.length) return undefined;
          if (mantidas.some((id) => !atuais.some((e) => e.id === id))) return undefined;

          for (const e of atuais) if (!mantidas.includes(e.id)) e.archivedAt = new Date();
          for (const [ordem, item] of lista.entries()) {
            const atual = atuais.find((e) => e.id === item.id);
            if (!atual) {
              etapas.push({
                id: randomUUID(),
                companyId: companyId,
                projectId: projectId,
                name: item.name,
                position: ordem,
                weight: item.weight,
                percentComplete: 0,
                updatedBy: null,
                updatedByName: null,
                updatedAt: null,
                archivedAt: null,
                createdAt: agora(),
              });
            } else if (atual.name !== item.name || atual.weight !== item.weight || atual.position !== ordem) {
              atual.name = item.name;
              atual.weight = item.weight;
              atual.position = ordem;
              atual.updatedBy = userId;
              atual.updatedAt = new Date();
            }
          }
          return listarEtapas(projectId);
        },
        async updateProgress(id, percentual, esperado) {
          const e = etapaAtiva(id);
          if (!e) return undefined;
          exigirEditavel(e.projectId);
          const de = e.percentComplete;
          if (esperado !== undefined && esperado !== de)
            return { status: 'mudou_antes', stage: copiaEtapa(e) };
          if (de === percentual) return { status: 'sem_mudanca', stage: copiaEtapa(e) };
          e.percentComplete = percentual;
          e.updatedBy = userId;
          e.updatedAt = new Date();
          historico.push({
            id: randomUUID(),
            companyId,
            stageId: id,
            from: de,
            to: percentual,
            createdBy: userId,
            createdByName: null,
            createdAt: agora(),
          });
          return { status: 'salvo', stage: copiaEtapa(e) };
        },
        async history(stageId) {
          return historico
            .filter((h) => h.companyId === companyId && h.stageId === stageId)
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
            .map((h) => ({
              id: h.id,
              stageId: h.stageId,
              from: h.from,
              to: h.to,
              createdBy: h.createdBy,
              createdByName: nomeDe(h.createdBy),
              createdAt: h.createdAt,
            }));
        },
      };

      const copiaRegistro = (r: DiaryEntry): DiaryEntry => ({
        ...r,
        createdByName: nomeDe(r.createdBy),
        updatedByName: nomeDe(r.updatedBy),
      });
      const registroDoDia = (projectId: string, data: string) =>
        diario.find((r) => r.companyId === companyId && r.projectId === projectId && r.date === data);

      const repoDoDiario: DiaryRepository = {
        async list(projectId, pagina = {}) {
          if (pagina.before !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(pagina.before)) return [];
          const limite = Math.min(Math.max(Math.trunc(pagina.limit ?? 20), 1), 100);
          return diario
            .filter(
              (r) =>
                r.companyId === companyId &&
                r.projectId === projectId &&
                (pagina.before === undefined || r.date < pagina.before),
            )
            .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
            .slice(0, limite)
            .map(copiaRegistro);
        },
        async findByDate(projectId, data) {
          const r = registroDoDia(projectId, data);
          return r && copiaRegistro(r);
        },
        async create(d) {
          if (!daEmpresa(d.projectId)) return undefined;
          exigirEditavel(d.projectId);
          if (registroDoDia(d.projectId, d.date)) return { status: 'dia_ja_registrado' };
          const r: DiaryEntry = {
            id: randomUUID(),
            companyId: companyId,
            projectId: d.projectId,
            date: d.date,
            weather: d.weather,
            crewSize: d.crewSize,
            services: d.services,
            createdBy: userId,
            createdByName: null,
            createdAt: agora(),
            updatedBy: null,
            updatedByName: null,
            updatedAt: null,
          };
          diario.push(r);
          return { status: 'salvo', entry: copiaRegistro(r) };
        },
        async update(id, d) {
          const r = diario.find((x) => x.id === id && x.companyId === companyId);
          if (!r) return undefined;
          const mudancas = Object.entries(d).filter(([, v]) => v !== undefined);
          if (mudancas.length === 0) return { status: 'salvo', entry: copiaRegistro(r) };
          exigirEditavel(r.projectId);
          if (d.date !== undefined && d.date !== r.date && registroDoDia(r.projectId, d.date))
            return { status: 'dia_ja_registrado' };
          if (d.date !== undefined) r.date = d.date;
          if (d.weather !== undefined) r.weather = d.weather;
          if (d.crewSize !== undefined) r.crewSize = d.crewSize;
          if (d.services !== undefined) r.services = d.services;
          r.updatedBy = userId;
          r.updatedAt = agora();
          return { status: 'salvo', entry: copiaRegistro(r) };
        },
      };

      const pessoaDaEmpresa = (id: string) => pessoas.find((p) => p.id === id && p.companyId === companyId);
      const copiaPessoa = (p: (typeof pessoas)[number]): CrewMember => ({
        id: p.id,
        name: p.name,
        jobTitle: p.jobTitle,
        createdAt: p.createdAt,
        archivedAt: p.archivedAt,
      });
      const porNome = (a: { name: string; id: string }, b: { name: string; id: string }) => {
        const x = a.name.toLowerCase();
        const y = b.name.toLowerCase();
        return x < y ? -1 : x > y ? 1 : a.id < b.id ? -1 : 1;
      };
      const presencasDe = (entryId: string): DayAttendance[] =>
        presencas
          .filter((p) => p.companyId === companyId && p.entryId === entryId)
          .map((p) => ({ p, pessoa: pessoaDaEmpresa(p.memberId)! }))
          .sort((a, b) => porNome(a.pessoa, b.pessoa))
          .map(({ p }) => ({ memberId: p.memberId, jobTitle: p.jobTitle }));
      const repoDaEquipe: CrewRepository = {
        async list(opcoes = {}) {
          return pessoas
            .filter((p) => p.companyId === companyId && (opcoes.withArchived || p.archivedAt === null))
            .sort(porNome)
            .map(copiaPessoa);
        },
        async find(id) {
          const p = pessoaDaEmpresa(id);
          return p && copiaPessoa(p);
        },
        async create(dados) {
          const p = {
            id: randomUUID(),
            companyId,
            name: dados.name,
            jobTitle: dados.jobTitle,
            createdAt: agora(),
            archivedAt: null,
          };
          pessoas.push(p);
          return copiaPessoa(p);
        },
        async update(id, dados) {
          const p = pessoaDaEmpresa(id);
          if (!p || p.archivedAt !== null) return undefined;
          if (dados.name !== undefined) p.name = dados.name;
          if (dados.jobTitle !== undefined) p.jobTitle = dados.jobTitle;
          return copiaPessoa(p);
        },
        async archive(id) {
          const p = pessoaDaEmpresa(id);
          if (!p || p.archivedAt !== null) return false;
          p.archivedAt = agora();
          return true;
        },
        async restore(id) {
          const p = pessoaDaEmpresa(id);
          if (!p || p.archivedAt === null) return false;
          p.archivedAt = null;
          return true;
        },
        async attendanceForEntry(entryId) {
          return presencasDe(entryId);
        },
        async saveAttendance(entryId, pessoaIds) {
          const registro = diario.find((d) => d.id === entryId && d.companyId === companyId);
          const ids = [...new Set(pessoaIds)];
          if (!registro || !ids.every((id) => pessoaDaEmpresa(id))) return false;
          for (let i = presencas.length - 1; i >= 0; i--) {
            const p = presencas[i]!;
            if (p.companyId === companyId && p.entryId === entryId && !ids.includes(p.memberId))
              presencas.splice(i, 1);
          }
          for (const id of ids) {
            const ja = presencas.some(
              (p) => p.companyId === companyId && p.entryId === entryId && p.memberId === id,
            );
            if (!ja)
              presencas.push({ companyId, entryId, memberId: id, jobTitle: pessoaDaEmpresa(id)!.jobTitle });
          }
          return true;
        },
        async previousAttendance(projectId, data) {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return [];
          const anterior = diario
            .filter(
              (d) =>
                d.companyId === companyId &&
                d.projectId === projectId &&
                d.date < data &&
                presencas.some((p) => p.companyId === companyId && p.entryId === d.id),
            )
            .sort((a, b) => (a.date < b.date ? 1 : -1))[0];
          return anterior ? presencasDe(anterior.id).map((p) => p.memberId) : [];
        },
      };

      const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const arquivoVisivel = (a: (typeof arquivos)[number]) =>
        a.companyId === companyId && a.deletedAt === null;
      const copiaArquivo = (a: (typeof arquivos)[number]): Photo => {
        const copia: Photo & { deletedAt?: Date | null; deletedBy?: string | null } = {
          ...a,
          createdByName: nomeDe(a.createdBy),
        };
        delete copia.deletedAt;
        delete copia.deletedBy;
        return copia;
      };
      const repoDeArquivos: PhotosRepository = {
        async list(projectId) {
          return arquivos
            .filter((a) => arquivoVisivel(a) && a.projectId === projectId)
            .sort(
              (a, b) =>
                b.diaryDate.localeCompare(a.diaryDate) || b.createdAt.getTime() - a.createdAt.getTime(),
            )
            .map(copiaArquivo);
        },
        async listForDay(projectId, data) {
          return arquivos
            .filter((a) => arquivoVisivel(a) && a.projectId === projectId && a.diaryDate === data)
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
            .map(copiaArquivo);
        },
        async find(id) {
          const a = arquivos.find((x) => x.id === id && arquivoVisivel(x));
          return a && copiaArquivo(a);
        },
        async create(d) {
          if (!UUID.test(d.projectId) || !daEmpresa(d.projectId)) return undefined;
          exigirEditavel(d.projectId);
          // Como a restrição única do banco: chave repetida é erro, não resultado.
          if (arquivos.some((a) => a.key === d.key || a.thumbnailKey === d.thumbnailKey))
            throw new Error('chave de arquivo repetida');
          const a = {
            id: randomUUID(),
            companyId,
            ...d,
            createdBy: userId,
            createdByName: null,
            createdAt: agora(),
            deletedAt: null,
            deletedBy: null,
          };
          arquivos.push(a);
          return copiaArquivo(a);
        },
        async delete(id) {
          const a = arquivos.find((x) => x.id === id && arquivoVisivel(x));
          if (!a) return false;
          exigirEditavel(a.projectId);
          a.deletedAt = agora();
          a.deletedBy = userId;
          return true;
        },
        async moveToDay(id, data) {
          const a = arquivos.find((x) => x.id === id && arquivoVisivel(x));
          if (!a || !/^\d{4}-\d{2}-\d{2}$/.test(data)) return false;
          exigirEditavel(a.projectId);
          a.diaryDate = data;
          return true;
        },
        async usedSpace() {
          return arquivos.filter(arquivoVisivel).reduce((soma, a) => soma + a.size + a.thumbnailSize, 0);
        },
      };

      const linkAtual = (projectId: string) =>
        links.find((l) => l.companyId === companyId && l.projectId === projectId && l.revokedAt === null);
      const revogarLink = (projectId: string) => {
        const l = linkAtual(projectId);
        if (l) l.revokedAt = new Date();
        return l !== undefined;
      };
      const copiaDoLink = (l: (typeof links)[number]) => ({
        id: l.id,
        projectId: l.projectId,
        validUntil: l.validUntil,
        createdAt: l.createdAt,
        createdByName: nomeDe(l.createdBy),
      });

      return fn({
        ownerLinks: {
          async current(projectId) {
            const l = linkAtual(projectId);
            return l && copiaDoLink(l);
          },
          async generate(projectId, tokenHash, validUntil) {
            const o = daEmpresa(projectId);
            if (!o || o.archivedAt !== null || tokenHash.length !== 32) return undefined;
            const createdAt = agora();
            if (validUntil <= createdAt || validUntil.getTime() > createdAt.getTime() + 366 * 86_400_000)
              throw new Error('validade fora da regra');
            if (links.some((l) => l.tokenHash === hex(tokenHash))) throw new Error('token repetido');
            revogarLink(projectId);
            const l = {
              id: randomUUID(),
              companyId,
              projectId,
              tokenHash: hex(tokenHash),
              validUntil,
              createdBy: userId ?? null,
              createdAt,
              revokedAt: null,
            };
            links.push(l);
            return copiaDoLink(l);
          },
          async revoke(projectId) {
            return revogarLink(projectId);
          },
        },
        subscription: {
          async forCompany() {
            return { ...assinaturaDaEmpresa() };
          },
          async billing() {
            const { checkoutId: _c, customerId: _cl, ...dados } = cobrancaDa(companyId);
            void _c;
            void _cl;
            return { ...dados };
          },
          // Espelhos das funções da migração 0011.
          async startCheckout(gateway, checkoutId, comTeste) {
            exigirDono();
            if (comTeste && assinaturaDaEmpresa().trialEndsAt !== null) throw new TrialAlreadyUsed();
            const c = cobrancaDa(companyId);
            c.gateway = gateway;
            c.checkoutId = checkoutId;
          },
          async startPixTrial(cycle) {
            exigirDono();
            const a = assinaturaDaEmpresa();
            if (a.trialEndsAt !== null) throw new TrialAlreadyUsed();
            if (currentPlan(a, new Date()) === 'pro') throw new SubscriptionInOtherStatus();
            const fim = new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000);
            assinaturas.set(companyId, { plan: 'pro', status: 'teste', trialEndsAt: fim, paidUntil: fim });
            Object.assign(cobrancaDa(companyId), {
              nextChargeAt: fim,
              cycle,
              paymentMethod: 'pix',
              cardLast4: null,
              pendingChargeId: null,
            });
            return fim;
          },
          async cancel() {
            exigirDono();
            const a = assinaturaDaEmpresa();
            if (a.plan !== 'pro' || a.status === null || a.status === 'cancelada') {
              throw new SubscriptionInOtherStatus();
            }
            const ate = (a.status === 'teste' ? a.trialEndsAt : a.paidUntil) as Date;
            assinaturas.set(companyId, { ...a, status: 'cancelada', paidUntil: ate });
            Object.assign(cobrancaDa(companyId), {
              nextChargeAt: null,
              pendingChargeId: null,
              checkoutId: null,
            });
            return ate;
          },
        },
        members: {
          async myRole() {
            return membros.find((m) => m.companyId === companyId && m.userId === userId)?.papel;
          },
        },
        stages: repoDeEtapas,
        diary: repoDoDiario,
        crew: repoDaEquipe,
        photos: repoDeArquivos,
        projects: {
          async list() {
            return obras
              .filter((o) => o.companyId === companyId)
              .sort(maisNovaPrimeiro)
              .map(copia);
          },
          async listActive() {
            return obras
              .filter((o) => o.companyId === companyId && o.archivedAt === null)
              .sort(maisNovaPrimeiro)
              .map(copia);
          },
          async countActive() {
            return obras.filter((o) => o.companyId === companyId && o.archivedAt === null).length;
          },
          async find(id) {
            const o = daEmpresa(id);
            return o && copia(o);
          },
          async create(d) {
            const limite = limiteAgora();
            if (limite !== null && ativasDaEmpresa().length >= limite) throw new PlanLimit();
            const obra: Project = {
              id: randomUUID(),
              companyId: companyId,
              name: d.name,
              address: d.address ?? null,
              startDate: d.startDate ?? null,
              plannedValueCents: d.plannedValueCents ?? null,
              createdBy: userId,
              createdByName: null,
              createdAt: agora(),
              archivedAt: null,
            };
            obras.push(obra);
            return copia(obra);
          },
          async update(id, d) {
            const o = daEmpresa(id);
            if (!o) return undefined;
            if (o.archivedAt === null) exigirEditavel(o.id);
            if (d.name !== undefined) o.name = d.name;
            if (d.address !== undefined) o.address = d.address;
            if (d.startDate !== undefined) o.startDate = d.startDate;
            if (d.plannedValueCents !== undefined) o.plannedValueCents = d.plannedValueCents;
            return copia(o);
          },
          async archive(id) {
            const o = daEmpresa(id);
            if (!o || o.archivedAt !== null) return false;
            o.archivedAt = new Date();
            return true;
          },
        },
        entries: {
          async list(filtro) {
            return filtrados(filtro)
              .sort((a, b) =>
                a.date === b.date ? b.createdAt.getTime() - a.createdAt.getTime() : a.date < b.date ? 1 : -1,
              )
              .map(copiaLancamento);
          },
          async find(id) {
            const l = lancamentoAtivo(id);
            return l && copiaLancamento(l);
          },
          async create(d) {
            if (!daEmpresa(d.projectId)) return undefined;
            exigirEditavel(d.projectId);
            const stageId = d.stageId ?? null;
            if (stageId !== null && !etapaEhDaObra(stageId, d.projectId)) return undefined;
            exigirEtapaSoEmDespesa(d.type, stageId);
            const l: (typeof lancamentos)[number] = {
              id: randomUUID(),
              companyId: companyId,
              projectId: d.projectId,
              type: d.type,
              category: d.category,
              amountCents: d.amountCents,
              date: d.date,
              description: d.description ?? null,
              stageId: stageId,
              stageName: null,
              createdBy: userId,
              createdByName: null,
              createdAt: agora(),
              updatedBy: null,
              updatedByName: null,
              updatedAt: null,
              deletedAt: null,
              deletedBy: null,
            };
            lancamentos.push(l);
            return copiaLancamento(l);
          },
          async update(id, d) {
            const l = lancamentoAtivo(id);
            if (!l) return undefined;
            exigirEditavel(l.projectId);
            if (d.stageId !== undefined && d.stageId !== null && !etapaEhDaObra(d.stageId, l.projectId))
              return undefined;
            exigirEtapaSoEmDespesa(d.type ?? l.type, d.stageId === undefined ? l.stageId : d.stageId);
            if (d.type !== undefined) l.type = d.type;
            if (d.category !== undefined) l.category = d.category;
            if (d.amountCents !== undefined) l.amountCents = d.amountCents;
            if (d.date !== undefined) l.date = d.date;
            if (d.description !== undefined) l.description = d.description;
            if (d.stageId !== undefined) l.stageId = d.stageId;
            if (Object.values(d).some((v) => v !== undefined)) {
              l.updatedBy = userId;
              l.updatedAt = new Date();
            }
            return copiaLancamento(l);
          },
          async delete(id) {
            const l = lancamentoAtivo(id);
            if (!l) return false;
            exigirEditavel(l.projectId);
            l.deletedAt = new Date();
            l.deletedBy = userId;
            return true;
          },
          async totalsByCategory(filtro) {
            const totais = new Map<string, TotalByCategory>();
            for (const l of filtrados(filtro)) {
              const chave = `${l.type}:${l.category}`;
              const t = totais.get(chave) ?? {
                type: l.type,
                category: l.category,
                count: 0,
                totalCents: 0,
              };
              t.count += 1;
              t.totalCents += l.amountCents;
              totais.set(chave, t);
            }
            return [...totais.values()].sort((a, b) =>
              a.type === b.type ? a.category.localeCompare(b.category) : a.type.localeCompare(b.type),
            );
          },
          async totalsByStage(filtro) {
            const totais = new Map<string | null, TotalByStage>();
            for (const l of filtrados({ ...filtro, type: 'despesa' })) {
              const etapa =
                l.stageId === null
                  ? undefined
                  : etapas.find((e) => e.id === l.stageId && e.companyId === companyId);
              const t = totais.get(l.stageId) ?? {
                stageId: l.stageId,
                name: etapa?.name ?? null,
                position: etapa?.position ?? null,
                archived: etapa ? etapa.archivedAt !== null : false,
                count: 0,
                totalCents: 0,
              };
              t.count += 1;
              t.totalCents += l.amountCents;
              totais.set(l.stageId, t);
            }
            return [...totais.values()].sort(orderOfTotalsByStage);
          },
          async lastExpenseStage(projectId) {
            const ultima = lancamentos
              .filter(
                (l) =>
                  l.companyId === companyId &&
                  l.projectId === projectId &&
                  l.type === 'despesa' &&
                  l.deletedAt === null,
              )
              .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
            if (!ultima || ultima.stageId === null) return null;
            return etapaAtiva(ultima.stageId) ? ultima.stageId : null;
          },
        },
      });
    },
  };
}

/** O mesmo agrupamento da função obra_do_link (migração 0009): mais numerosa primeiro, empate por nome. */
function funcoesDoDia(presencas: readonly DayAttendance[]): JobTitleCount[] {
  const contagem = new Map<string, number>();
  for (const p of presencas) contagem.set(p.jobTitle, (contagem.get(p.jobTitle) ?? 0) + 1);
  return [...contagem]
    .map(([jobTitle, count]) => ({ jobTitle, count }))
    .sort((a, b) => b.count - a.count || (a.jobTitle < b.jobTitle ? -1 : 1));
}
