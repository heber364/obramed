import { describe, expect, it } from 'vitest';
import { applyKey, isKey, type Key } from '@/app/(app)/obras/[id]/lancar/keypad';

const typeKeys = (keys: Key[], start = 0) => keys.reduce(applyKey, start);

describe('amount keypad', () => {
  it('enters through the cents', () => {
    expect(typeKeys(['1', '4', '8', '0', '0', '0'])).toBe(1_480_00);
    expect(typeKeys(['5'])).toBe(5);
    expect(typeKeys(['1', '00'])).toBe(100);
  });

  it('a leading zero does not count', () => {
    expect(typeKeys(['0', '0', '00', '7'])).toBe(7);
  });

  it('delete removes the last digit', () => {
    expect(typeKeys(['1', '4', '8', 'apagar'])).toBe(14);
    expect(typeKeys(['apagar'])).toBe(0);
  });

  it('stops at the ceiling of R$ 9.999.999,99', () => {
    const atCeiling = typeKeys(['9', '9', '9', '9', '9', '9', '9', '9', '9']);
    expect(atCeiling).toBe(999_999_999);
    expect(applyKey(atCeiling, '1')).toBe(atCeiling);
    expect(applyKey(atCeiling, '00')).toBe(atCeiling);
    expect(applyKey(12_345_678, '00')).toBe(12_345_678);
  });

  it('recognizes only the keys that exist', () => {
    expect(isKey('7')).toBe(true);
    expect(isKey('00')).toBe(true);
    expect(isKey('apagar')).toBe(true);
    expect(isKey('000')).toBe(false);
    expect(isKey('a')).toBe(false);
    expect(isKey('')).toBe(false);
  });
});
