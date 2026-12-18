// Planos Grátis e Pro (#75). Os números ficam aqui, num lugar só, e o banco
// espelha os que ele também confere (migração 0010: limite_de_obras e a
// carência em plano_vigente). Um teste de integração confere os dois lados.

export type Plano = 'free' | 'pro';

/** Obras ativas no Grátis. No Pro, sem limite. Decidido pelo Héber em 18/12. */
export const OBRAS_ATIVAS_NO_FREE = 3;

/** Dias depois de pago_ate em que o Pro ainda vale (atraso do pagamento). */
export const DIAS_DE_CARENCIA = 3;
