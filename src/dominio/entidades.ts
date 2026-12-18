// Entidades do domínio: o formato dos dados como o app entende, sem nenhuma
// referência a banco, SQL ou biblioteca. É isto que as features usam.

export type Papel = 'dono' | 'admin' | 'membro';

export interface Usuario {
  id: string;
  email: string;
  nome: string;
  senhaHash: string;
}

export interface Sessao {
  idHash: string;
  usuarioId: string;
  empresaId: string;
  expiraEm: Date;
}

export interface Obra {
  id: string;
  empresaId: string;
  nome: string;
  endereco: string | null;
  /** Data civil de início, no formato AAAA-MM-DD (sem fuso). */
  inicio: string | null;
  /** Dinheiro sempre em centavos, inteiro. */
  valorPrevistoCentavos: number | null;
  criadaPor: string | null;
  /** Nome de quem criou, para a tela de dados da obra. */
  criadaPorNome: string | null;
  criadoEm: Date;
  /** Preenchida quando a obra é arquivada; obra arquivada sai da tela inicial. */
  arquivadaEm: Date | null;
}

export interface NovaObra {
  nome: string;
  endereco?: string | null;
  inicio?: string | null;
  valorPrevistoCentavos?: number | null;
}

export type AlteracaoDeObra = Partial<NovaObra>;

export type TipoDeLancamento = 'despesa' | 'receita';

export type CategoriaDeDespesa = 'material' | 'mao_de_obra' | 'projeto_e_taxas' | 'equipamento' | 'outros';
export type CategoriaDeReceita = 'parcela_caixa' | 'recurso_proprio' | 'outros';
export type Categoria = CategoriaDeDespesa | CategoriaDeReceita;

export interface Lancamento {
  id: string;
  empresaId: string;
  obraId: string;
  tipo: TipoDeLancamento;
  categoria: Categoria;
  /** Sempre maior que zero; o tipo diz se entrou ou saiu. */
  valorCentavos: number;
  /** Data civil, AAAA-MM-DD. */
  data: string;
  descricao: string | null;
  /** Etapa da despesa (issue 105, só no Pro). null é "Sem etapa"; receita é sempre null. */
  etapaId: string | null;
  /** Nome atual da etapa (renomear muda aqui também), mesmo se ela foi arquivada. */
  etapaNome: string | null;
  criadoPor: string | null;
  criadoPorNome: string | null;
  criadoEm: Date;
  alteradoPor: string | null;
  alteradoPorNome: string | null;
  alteradoEm: Date | null;
}

export interface NovoLancamento {
  obraId: string;
  tipo: TipoDeLancamento;
  categoria: Categoria;
  valorCentavos: number;
  data: string;
  descricao?: string | null;
  /** Etapa da mesma obra (issue 105). Ao alterar, undefined mantém a que está. */
  etapaId?: string | null;
}

export type AlteracaoDeLancamento = Partial<Omit<NovoLancamento, 'obraId'>>;

export interface FiltroDeLancamentos {
  obraId: string;
  /** Datas AAAA-MM-DD, as duas inclusivas. */
  de?: string;
  ate?: string;
  tipo?: TipoDeLancamento;
  /** "outros" existe nos dois tipos: use junto com tipo para não misturar. */
  categoria?: Categoria;
}

export interface TotalPorCategoria {
  tipo: TipoDeLancamento;
  categoria: Categoria;
  quantidade: number;
  totalCentavos: number;
}

/** Soma das despesas de uma etapa (issue 105). etapaId null é "Sem etapa". */
export interface TotalPorEtapa {
  etapaId: string | null;
  /** Nome atual; null só em "Sem etapa". */
  nome: string | null;
  /** Posição no Avanço; null só em "Sem etapa". */
  ordem: number | null;
  arquivada: boolean;
  quantidade: number;
  totalCentavos: number;
}

/** Etapa da obra (#16). Peso e percentual vão de 0 a 100. */
export interface Etapa {
  id: string;
  empresaId: string;
  obraId: string;
  nome: string;
  /** Posição na lista, de 0 em diante. */
  ordem: number;
  peso: number;
  percentualConcluido: number;
  alteradoPor: string | null;
  alteradoPorNome: string | null;
  alteradoEm: Date | null;
}

/** Uma linha da lista de etapas ao salvar. Sem id, é etapa nova (começa em 0%). */
export interface EtapaNaLista {
  id?: string;
  nome: string;
  peso: number;
}

/** Uma mudança no andamento de uma etapa. O histórico não se edita. */
export interface MudancaDeAndamento {
  id: string;
  etapaId: string;
  de: number;
  para: number;
  criadoPor: string | null;
  criadoPorNome: string | null;
  criadoEm: Date;
}

export interface ResultadoDoAndamento {
  /**
   * salvo: mudou e entrou no histórico. sem_mudanca: já estava nesse valor.
   * mudou_antes: alguém mudou a etapa depois que a pessoa abriu a tela; nada foi gravado.
   */
  situacao: 'salvo' | 'sem_mudanca' | 'mudou_antes';
  etapa: Etapa;
}

export type Clima = 'sol' | 'nublado' | 'chuva' | 'chuva_forte';

/** Um dia do diário de obra (#14). Um só por obra por dia. */
export interface RegistroDoDiario {
  id: string;
  empresaId: string;
  obraId: string;
  /** Data civil, AAAA-MM-DD. */
  data: string;
  clima: Clima;
  /** Pessoas na obra, de 0 a 999. */
  equipe: number;
  /** O que foi feito, até 500 letras. Texto puro: a tela mostra escapado. */
  servicos: string;
  criadoPor: string | null;
  criadoPorNome: string | null;
  criadoEm: Date;
  alteradoPor: string | null;
  alteradoPorNome: string | null;
  alteradoEm: Date | null;
}

export interface NovoRegistroDoDiario {
  obraId: string;
  data: string;
  clima: Clima;
  equipe: number;
  servicos: string;
}

export type AlteracaoDoRegistro = Partial<Omit<NovoRegistroDoDiario, 'obraId'>>;

/** dia_ja_registrado: a obra já tem registro nessa data; nada foi gravado. */
export type ResultadoDoRegistro =
  { situacao: 'salvo'; registro: RegistroDoDiario } | { situacao: 'dia_ja_registrado' };

export interface PaginaDoDiario {
  /** Só dias anteriores a esta data (AAAA-MM-DD), para carregar mais ao rolar. */
  antesDe?: string;
  /** Quantos dias, de 1 a 100. Padrão 20. */
  limite?: number;
}

/**
 * Uma pessoa da equipe da conta (#73), que serve para todas as obras. O nome
 * é dado pessoal: só aparece dentro da app. O link do dono e o PDF mostram só
 * a função.
 */
export interface PessoaDaEquipe {
  id: string;
  /** Até 80 letras. */
  nome: string;
  /** Até 60 letras. */
  funcao: string;
  criadoEm: Date;
  /** "Tirar da equipe" arquiva; os dias antigos em que a pessoa aparece continuam iguais. */
  arquivadaEm: Date | null;
}

export interface NovaPessoaDaEquipe {
  nome: string;
  funcao: string;
}

/** Quem veio num dia do diário, com a função que tinha naquele dia. */
export interface PresencaDoDia {
  pessoaId: string;
  funcao: string;
}

/** Uma linha de "2 pedreiros, 1 servente" no link do dono. */
export interface FuncaoDoDia {
  funcao: string;
  quantidade: number;
}

export type TipoDeImagem = 'image/jpeg' | 'image/png' | 'image/webp';

/**
 * Uma foto da obra (#13). Os bytes ficam no armazenamento; aqui ficam a chave
 * do objeto e os dados conferidos no envio. A tela nunca recebe a chave: a
 * foto sai pela rota /fotos/[id], que confere a sessão.
 */
export interface Arquivo {
  id: string;
  empresaId: string;
  obraId: string;
  chave: string;
  chaveMiniatura: string;
  /** Tipo conferido pelos bytes no envio. É o que a rota devolve. */
  tipo: TipoDeImagem;
  tipoMiniatura: TipoDeImagem;
  /** Bytes. */
  tamanho: number;
  tamanhoMiniatura: number;
  largura: number;
  altura: number;
  criadoPor: string | null;
  criadoPorNome: string | null;
  criadoEm: Date;
  /** AAAA-MM-DD: o dia do diário a que a foto pertence (#72), que pode não ser o do envio. */
  dataDoDiario: string;
}

export interface NovoArquivo {
  obraId: string;
  chave: string;
  chaveMiniatura: string;
  tipo: TipoDeImagem;
  tipoMiniatura: TipoDeImagem;
  tamanho: number;
  tamanhoMiniatura: number;
  largura: number;
  altura: number;
  /** AAAA-MM-DD. O dia do diário aberto na tela, ou hoje em São Paulo. */
  dataDoDiario: string;
}

/** Qual empresa e qual usuário estão ativos numa operação. Vem sempre da sessão. */
export interface ContextoEmpresa {
  empresaId: string;
  usuarioId: string;
}

/**
 * Link do dono da obra (#15). O banco guarda só o hash do token; o token
 * aparece uma vez, logo depois de gerar.
 */
export interface LinkDoDono {
  id: string;
  obraId: string;
  valeAte: Date;
  criadoEm: Date;
  criadoPorNome: string | null;
}

/** Um dia do diário como o dono vê: sem quem registrou. */
export interface DiaDoLink {
  /** AAAA-MM-DD */
  data: string;
  clima: Clima;
  equipe: number;
  servicos: string;
  /**
   * Funções de quem foi marcado no dia, com quantas pessoas em cada uma, da
   * mais numerosa para a menos (#73). Nunca nomes. Quem veio sem cadastro
   * entra só em `equipe`.
   */
  funcoes: FuncaoDoDia[];
  /** Ids das fotos ligadas a esse dia do diário, da mais antiga para a mais nova. */
  fotos: string[];
}

/**
 * O que a página pública mostra. Lista fechada, montada no banco: nunca
 * lançamentos, endereço, valor previsto ou nomes de quem registrou.
 */
export interface ObraDoLink {
  obra: string;
  empresa: string;
  /** AAAA-MM-DD */
  inicio: string | null;
  /** null quando a obra não tem etapas. */
  percentual: number | null;
  totalGastoCentavos: number;
  atualizadoEm: Date | null;
  /** 10 dias por vez, do mais novo para o mais antigo. */
  dias: DiaDoLink[];
  maisDias: boolean;
}

export interface FotoDoLink {
  chave: string;
  tipo: TipoDeImagem;
  chaveMiniatura: string;
  tipoMiniatura: TipoDeImagem;
}

/** Situação da assinatura no gateway de cobrança (#75, #79). */
export type SituacaoDaAssinatura = 'teste' | 'ativa' | 'atrasada' | 'cancelada';

/**
 * Assinatura da empresa (#75). A app só lê: quem muda é a cobrança. Toda
 * empresa tem uma, que nasce no Grátis. Qual plano vale agora sai de
 * `planoVigente` (src/dominio/regras/planos.ts), não do campo `plano` sozinho.
 */
export interface Assinatura {
  plano: 'free' | 'pro';
  situacao: SituacaoDaAssinatura | null;
  testeAte: Date | null;
  pagoAte: Date | null;
}

/** Como o Pro é pago (#79). */
export type CicloDoPro = 'mensal' | 'anual';
export type FormaDePagamento = 'cartao' | 'pix';

/**
 * O que a app sabe da cobrança da empresa (#79), além da assinatura. Nunca o
 * número do cartão: só os 4 últimos dígitos, que o gateway devolve.
 */
export interface DadosDaCobranca {
  ciclo: CicloDoPro | null;
  formaDePagamento: FormaDePagamento | null;
  finalDoCartao: string | null;
  proximaCobranca: Date | null;
  /** Cobrança em aberto no gateway (Pix a pagar ou pagamento atrasado). */
  cobrancaPendenteId: string | null;
  gateway: string | null;
  gatewayAssinaturaId: string | null;
}

/**
 * O que um evento do gateway muda na assinatura (#79). Só as chaves
 * presentes mudam; `null` limpa o campo. Sai do que a app leu na API do
 * gateway, nunca do corpo do evento.
 */
export interface MudancaDaAssinatura {
  plano?: 'free' | 'pro';
  situacao?: SituacaoDaAssinatura | null;
  testeAte?: Date | null;
  pagoAte?: Date | null;
  proximaCobranca?: Date | null;
  ciclo?: CicloDoPro | null;
  formaDePagamento?: FormaDePagamento | null;
  finalDoCartao?: string | null;
  cobrancaPendenteId?: string | null;
}

/** Um evento do webhook já conferido na API do gateway (#79). */
export interface EventoDeCobranca {
  gateway: string;
  eventoId: string;
  tipo: string;
  /** Por onde achar a empresa: a assinatura já ligada ou o checkout que a criou. */
  assinaturaId: string | null;
  checkoutId: string | null;
  clienteId: string | null;
  mudanca: MudancaDaAssinatura;
}

export type ResultadoDoEvento = 'aplicado' | 'repetido' | 'sem_empresa';
