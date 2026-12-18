import { criarDadosEmMemoria, type DadosEmMemoria } from '@/infra/memoria/dados-em-memoria';
import { testarContratoDeDados } from '../contrato/dados.contrato';

testarContratoDeDados('em memória', criarDadosEmMemoria, async (d, empresaId, a) =>
  (d as DadosEmMemoria).mudarAssinatura(empresaId, a),
);
