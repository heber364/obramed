import type {
  Assinatura,
  CicloDoPro,
  DadosDaCobranca,
  EventoDeCobranca,
  ResultadoDoEvento,
  AlteracaoDeLancamento,
  AlteracaoDoRegistro,
  Arquivo,
  AlteracaoDeObra,
  ContextoEmpresa,
  Etapa,
  EtapaNaLista,
  FiltroDeLancamentos,
  FotoDoLink,
  LinkDoDono,
  Lancamento,
  MudancaDeAndamento,
  NovaObra,
  NovaPessoaDaEquipe,
  NovoArquivo,
  NovoLancamento,
  NovoRegistroDoDiario,
  Obra,
  ObraDoLink,
  PaginaDoDiario,
  Papel,
  PessoaDaEquipe,
  PresencaDoDia,
  RegistroDoDiario,
  ResultadoDoAndamento,
  ResultadoDoRegistro,
  Sessao,
  TotalPorCategoria,
  TotalPorEtapa,
  Usuario,
} from './entidades';

/**
 * Portas de acesso a dados. As features dependem SÓ destas interfaces. Quem
 * fala com o banco são os adaptadores em src/infra (hoje, Postgres).
 *
 * Por quê: trocar de banco ou de biblioteca de acesso vira escrever um
 * adaptador novo que passe nos mesmos testes de contrato
 * (tests/contrato/dados.contrato.ts), sem mexer em login, obras ou telas.
 *
 * Contrato de isolamento: tudo que é acessado por `naEmpresa` só enxerga e só
 * grava dados da empresa do contexto. No Postgres isso é garantido duas vezes:
 * pelo RLS do banco e pelo filtro explícito no adaptador. Um adaptador para um
 * banco sem RLS precisa garantir com o filtro, e os testes de contrato cobram.
 */

export interface UsuariosRepositorio {
  buscarPorEmail(email: string): Promise<Usuario | undefined>;
}

export interface SessoesRepositorio {
  criar(sessao: Sessao): Promise<void>;
  buscar(idHash: string): Promise<Sessao | undefined>;
  remover(idHash: string): Promise<void>;
}

export interface TentativasLoginRepositorio {
  /** Quantas tentativas cada chave teve desde `desde`. Chave sem tentativa vem com 0. */
  contarDesde(chaves: string[], desde: Date): Promise<Record<string, number>>;
  registrar(chaves: string[]): Promise<void>;
  limpar(chave: string): Promise<void>;
  /**
   * Grava uma tentativa da chave, apaga as dela de antes de `desde` e devolve
   * quantas houve desde `desde`, contando esta. Tudo junto, para a tabela não
   * crescer com quem só visita (link do dono).
   */
  registrarEContar(chave: string, desde: Date): Promise<number>;
}

export interface ObrasRepositorio {
  /** Todas as obras da empresa, arquivadas inclusive, da mais nova para a mais antiga. */
  listar(): Promise<Obra[]>;
  /** Só as obras não arquivadas, da mais nova para a mais antiga. */
  listarAtivas(): Promise<Obra[]>;
  contarAtivas(): Promise<number>;
  /** Obra de outra empresa volta como undefined, igual a uma que não existe. */
  buscar(id: string): Promise<Obra | undefined>;
  criar(dados: NovaObra): Promise<Obra>;
  /** Devolve undefined se a obra não existe ou é de outra empresa. */
  alterar(id: string, dados: AlteracaoDeObra): Promise<Obra | undefined>;
  /** true se arquivou agora; false se não existe, é de outra empresa ou já estava arquivada. */
  arquivar(id: string): Promise<boolean>;
}

/**
 * Receitas e despesas. Lançamento excluído não aparece em nenhuma leitura, mas
 * continua guardado com quem excluiu e quando.
 */
export interface LancamentosRepositorio {
  /** Do mais novo para o mais antigo (data, depois hora em que foi lançado). */
  listar(filtro: FiltroDeLancamentos): Promise<Lancamento[]>;
  /** Lançamento de outra empresa ou excluído volta como undefined. */
  buscar(id: string): Promise<Lancamento | undefined>;
  /**
   * undefined se a obra não existe ou é de outra empresa, ou se etapaId não é
   * etapa dessa obra. Ativa ou não, quem confere é a regra.
   */
  criar(dados: NovoLancamento): Promise<Lancamento | undefined>;
  /**
   * Guarda quem alterou e quando. undefined se não existe, é de outra empresa,
   * foi excluído, ou se etapaId não é etapa da obra do lançamento.
   */
  alterar(id: string, dados: AlteracaoDeLancamento): Promise<Lancamento | undefined>;
  /** Marca como excluído, com quem e quando. false se não existe, é de outra empresa ou já foi excluído. */
  excluir(id: string): Promise<boolean>;
  /** Quantidade e soma por tipo e categoria; só aparecem categorias com lançamento. */
  totaisPorCategoria(filtro: FiltroDeLancamentos): Promise<TotalPorCategoria[]>;
  /**
   * Quantidade e soma das despesas por etapa (issue 105), receitas fora. Só
   * aparecem etapas com despesa, arquivadas também, e "Sem etapa" (etapaId null).
   */
  totaisPorEtapa(filtro: FiltroDeLancamentos): Promise<TotalPorEtapa[]>;
  /**
   * A etapa da última despesa lançada na obra (pela hora em que foi lançada),
   * se ela ainda está ativa. null se não há despesa, se a última não tem etapa
   * ou se a etapa dela foi arquivada.
   */
  etapaDaUltimaDespesa(obraId: string): Promise<string | null>;
}

/** Etapas da obra e o histórico do andamento de cada uma. */
export interface EtapasRepositorio {
  /** Etapas ativas da obra, na ordem. Obra de outra empresa volta vazia. */
  listar(obraId: string): Promise<Etapa[]>;
  /** Etapa ativa; de outra empresa ou tirada volta como undefined. */
  buscar(id: string): Promise<Etapa | undefined>;
  /**
   * Grava a lista inteira, na ordem dada: atualiza nome, peso e ordem das que
   * têm id, cria as sem id com 0% e tira (arquiva) as que ficaram de fora.
   * undefined se a obra não é da empresa ou se algum id não é etapa ativa
   * dessa obra; nesse caso nada muda. A soma dos pesos é conferida na regra.
   */
  salvarLista(obraId: string, lista: EtapaNaLista[]): Promise<Etapa[] | undefined>;
  /**
   * Muda o percentual e grava no histórico, com quem e quando. Com
   * `esperado`, só grava se a etapa ainda estiver nesse valor.
   * undefined se a etapa não existe, é de outra empresa ou foi tirada.
   */
  atualizarAndamento(
    id: string,
    percentual: number,
    esperado?: number,
  ): Promise<ResultadoDoAndamento | undefined>;
  /** Do mais novo para o mais antigo. Vale também para etapa tirada. */
  historico(etapaId: string): Promise<MudancaDeAndamento[]>;
}

/** Diário de obra: um registro por obra por dia. */
export interface DiarioRepositorio {
  /** Do dia mais novo para o mais antigo. Obra de outra empresa volta vazia. */
  listar(obraId: string, pagina?: PaginaDoDiario): Promise<RegistroDoDiario[]>;
  /** O registro da obra nesse dia; de outra empresa volta como undefined. */
  buscarPorData(obraId: string, data: string): Promise<RegistroDoDiario | undefined>;
  /**
   * undefined se a obra não existe ou é de outra empresa. Se a obra já tem
   * registro nessa data, volta dia_ja_registrado e nada é gravado, mesmo
   * quando duas pessoas salvam o mesmo dia ao mesmo tempo.
   */
  criar(dados: NovoRegistroDoDiario): Promise<ResultadoDoRegistro | undefined>;
  /**
   * Guarda quem alterou e quando. undefined se não existe ou é de outra
   * empresa. Trocar para uma data que já tem registro volta
   * dia_ja_registrado e nada muda.
   */
  alterar(id: string, dados: AlteracaoDoRegistro): Promise<ResultadoDoRegistro | undefined>;
}

/**
 * Equipe da conta (#73) e quem veio em cada dia do diário. A pessoa nunca é
 * apagada: tirar da equipe arquiva.
 */
export interface EquipeRepositorio {
  /** Por nome. Sem `comArquivadas`, só quem está na equipe. */
  listar(opcoes?: { comArquivadas?: boolean }): Promise<PessoaDaEquipe[]>;
  /** De outra empresa volta como undefined. Arquivada volta, com arquivadaEm. */
  buscar(id: string): Promise<PessoaDaEquipe | undefined>;
  criar(dados: NovaPessoaDaEquipe): Promise<PessoaDaEquipe>;
  /** Troca nome ou função. undefined se não existe, é de outra empresa ou foi tirada da equipe. */
  alterar(id: string, dados: Partial<NovaPessoaDaEquipe>): Promise<PessoaDaEquipe | undefined>;
  /** Tira da equipe. false se não existe, é de outra empresa ou já foi tirada. */
  arquivar(id: string): Promise<boolean>;
  /** Põe de volta quem foi tirada. false se não existe, é de outra empresa ou já está na equipe. */
  porDeVolta(id: string): Promise<boolean>;
  /** Quem veio no dia, por nome. Registro de outra empresa volta vazio. */
  presencasDoRegistro(registroId: string): Promise<PresencaDoDia[]>;
  /**
   * Troca a lista de quem veio no dia. Quem continua guarda a função do dia;
   * quem entra leva a função que tem hoje no cadastro. Não mexe no número
   * `equipe` do registro: isso é da regra. false, e nada muda, se o registro
   * ou alguma pessoa não é da empresa.
   */
  salvarPresencas(registroId: string, pessoaIds: readonly string[]): Promise<boolean>;
  /**
   * Quem veio no último dia antes de `data` que tem alguém marcado, para
   * "repetir a equipe de ontem". Vazio se nenhum dia anterior tem.
   */
  presencasAnteriores(obraId: string, data: string): Promise<string[]>;
}

/**
 * Fotos da obra. Foto excluída não aparece em nenhuma leitura, mas a linha
 * continua guardada com quem excluiu e quando.
 */
export interface ArquivosRepositorio {
  /**
   * Fotos da obra, do dia do diário mais novo para o mais antigo e, no mesmo
   * dia, da enviada por último para a primeira. Obra de outra empresa volta vazia.
   */
  listar(obraId: string): Promise<Arquivo[]>;
  /** Fotos de um dia do diário (AAAA-MM-DD), na mesma ordem de `listar`. */
  listarDoDia(obraId: string, data: string): Promise<Arquivo[]>;
  /** Foto de outra empresa ou excluída volta como undefined. */
  buscar(id: string): Promise<Arquivo | undefined>;
  /** undefined se a obra não existe ou é de outra empresa. */
  criar(dados: NovoArquivo): Promise<Arquivo | undefined>;
  /** Marca como excluída, com quem e quando. false se não existe, é de outra empresa ou já foi excluída. */
  excluir(id: string): Promise<boolean>;
  /** Liga a foto a outro dia do diário. false se não existe, é de outra empresa ou foi excluída. */
  moverParaODia(id: string, data: string): Promise<boolean>;
  /** Bytes das fotos não excluídas da empresa (foto e miniatura), para a cota. */
  espacoUsado(): Promise<number>;
}

/** Link do dono da obra (#15): um link ativo por obra. */
export interface LinksDoDonoRepositorio {
  /** O link não revogado da obra, vencido ou não. Obra de outra empresa volta como undefined. */
  atual(obraId: string): Promise<LinkDoDono | undefined>;
  /**
   * Revoga o link atual (se houver) e grava o novo, juntos. undefined se a
   * obra não existe, é de outra empresa ou está arquivada; aí nada muda.
   */
  gerar(obraId: string, tokenHash: Uint8Array, valeAte: Date): Promise<LinkDoDono | undefined>;
  /** true se revogou agora; false se não havia link ativo ou a obra é de outra empresa. */
  revogar(obraId: string): Promise<boolean>;
}

/**
 * A única leitura sem sessão: a página do dono. Recebe só o hash do token.
 * Todo link que não vale (errado, vencido, revogado, obra arquivada) dá a
 * mesma resposta: undefined.
 */
export interface LeituraPublica {
  /** `diasAntes` (AAAA-MM-DD): a próxima página do diário, dias antes desta data. */
  obraDoLink(tokenHash: Uint8Array, diasAntes?: string): Promise<ObraDoLink | undefined>;
  /** Só foto não excluída da obra do link. */
  fotoDoLink(tokenHash: Uint8Array, arquivoId: string): Promise<FotoDoLink | undefined>;
}

/** Quem é da empresa (#76). Hoje só se lê o papel de quem está na sessão. */
export interface MembrosRepositorio {
  /**
   * Papel de quem está na sessão nesta empresa: só o dono muda o plano.
   * undefined se essa pessoa não é da empresa.
   */
  meuPapel(): Promise<Papel | undefined>;
}

/**
 * A assinatura da empresa do contexto. A app nunca grava direto: os métodos
 * que mudam passam por funções do banco que conferem se quem está na sessão é
 * o dono da conta (#76, #79). O plano só vira Pro pelo teste com Pix ou pelo
 * webhook do gateway.
 */
export interface AssinaturasRepositorio {
  /** A da empresa do contexto. Sem linha (não deveria acontecer): Grátis. */
  daEmpresa(): Promise<Assinatura>;
  /** Ciclo, forma de pagamento, final do cartão e cobrança em aberto (#79). */
  cobranca(): Promise<DadosDaCobranca>;
  /**
   * O dono foi para a página de pagamento do gateway: guarda o checkout para
   * o webhook achar a empresa. Não muda o plano. `comTeste` com o teste já
   * usado dá TesteJaUsado; quem não é dono, SoODonoMudaOPlano.
   */
  iniciarCheckout(gateway: string, checkoutId: string, comTeste: boolean): Promise<void>;
  /** Começa os 14 dias do Pro sem cartão. Devolve o fim do teste. */
  iniciarTesteComPix(ciclo: CicloDoPro): Promise<Date>;
  /**
   * Cancela: o Pro vale até o fim do teste ou do período pago. Chamar depois
   * que o gateway confirmou o cancelamento. Devolve até quando o Pro vale.
   */
  cancelar(): Promise<Date>;
}

/**
 * Entrada do webhook do gateway (#79), fora de qualquer sessão. Descarta o
 * evento repetido e aplica a mudança na empresa da assinatura ou do checkout.
 */
export interface CobrancaRepositorio {
  aplicarEvento(evento: EventoDeCobranca): Promise<ResultadoDoEvento>;
}

/** Repositórios que só existem dentro de uma empresa. */
export interface RepositoriosDaEmpresa {
  obras: ObrasRepositorio;
  lancamentos: LancamentosRepositorio;
  etapas: EtapasRepositorio;
  diario: DiarioRepositorio;
  equipe: EquipeRepositorio;
  arquivos: ArquivosRepositorio;
  linksDoDono: LinksDoDonoRepositorio;
  assinatura: AssinaturasRepositorio;
  membros: MembrosRepositorio;
}

export interface NovaConta {
  usuarioId: string;
  email: string;
  nome: string;
  senhaHash: string;
  empresaId: string;
  nomeEmpresa: string;
}

export interface Dados {
  usuarios: UsuariosRepositorio;
  sessoes: SessoesRepositorio;
  tentativasLogin: TentativasLoginRepositorio;
  publico: LeituraPublica;
  /** Só para o webhook do gateway de cobrança (#79). */
  cobranca: CobrancaRepositorio;

  /** Cria usuário, empresa e filiação como dono, tudo ou nada. */
  criarConta(conta: NovaConta): Promise<'criada' | 'email_em_uso'>;

  /** Empresas de que o usuário participa, da mais antiga para a mais nova. */
  empresasDoUsuario(usuarioId: string): Promise<string[]>;

  /**
   * Única porta para dados de uma empresa. Tudo que `fn` fizer acontece numa
   * unidade de trabalho (transação, no Postgres) presa à empresa do contexto.
   */
  naEmpresa<T>(ctx: ContextoEmpresa, fn: (repos: RepositoriosDaEmpresa) => Promise<T>): Promise<T>;
}
