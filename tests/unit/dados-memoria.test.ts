import { criarDadosEmMemoria } from '@/infra/memoria/dados-em-memoria';
import { testarContratoDeDados } from '../contrato/dados.contrato';

testarContratoDeDados('em memória', criarDadosEmMemoria);
