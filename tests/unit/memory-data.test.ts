import { criarDadosEmMemoria, type DadosEmMemoria } from '@/infra/memory/memory-data';
import { testarContratoDeDados } from '../contract/data.contract';

testarContratoDeDados('em memória', criarDadosEmMemoria, async (d, empresaId, a) =>
  (d as DadosEmMemoria).mudarAssinatura(empresaId, a),
);
