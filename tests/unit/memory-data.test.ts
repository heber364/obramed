import { createMemoryData, type MemoryData } from '@/infra/memory/memory-data';
import { testarContratoDeDados } from '../contract/data.contract';

testarContratoDeDados('em memória', createMemoryData, async (d, companyId, a) =>
  (d as MemoryData).changeSubscription(companyId, a),
);
