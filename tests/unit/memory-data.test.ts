import { createMemoryData, type MemoryData } from '@/infra/memory/memory-data';
import { testDataContract } from '../contract/data.contract';
import { testEmailCodesContract } from '../contract/email-codes.contract';
import { testPasswordResetContract } from '../contract/password-reset.contract';

testDataContract('em memória', createMemoryData, async (d, companyId, a) =>
  (d as MemoryData).changeSubscription(companyId, a),
);

testEmailCodesContract('em memória', createMemoryData);

testPasswordResetContract('em memória', createMemoryData);
