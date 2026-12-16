import type {
  AlteracaoDeLancamento,
  AlteracaoDeObra,
  ContextoEmpresa,
  FiltroDeLancamentos,
  Lancamento,
  NovaObra,
  NovoLancamento,
  Obra,
  Sessao,
  TotalPorCategoria,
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
  /** undefined se a obra não existe ou é de outra empresa. */
  criar(dados: NovoLancamento): Promise<Lancamento | undefined>;
  /** Guarda quem alterou e quando. undefined se não existe, é de outra empresa ou foi excluído. */
  alterar(id: string, dados: AlteracaoDeLancamento): Promise<Lancamento | undefined>;
  /** Marca como excluído, com quem e quando. false se não existe, é de outra empresa ou já foi excluído. */
  excluir(id: string): Promise<boolean>;
  /** Quantidade e soma por tipo e categoria; só aparecem categorias com lançamento. */
  totaisPorCategoria(filtro: FiltroDeLancamentos): Promise<TotalPorCategoria[]>;
}

/** Repositórios que só existem dentro de uma empresa. */
export interface RepositoriosDaEmpresa {
  obras: ObrasRepositorio;
  lancamentos: LancamentosRepositorio;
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
