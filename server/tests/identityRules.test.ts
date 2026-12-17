import { describe, expect, it } from 'vitest';
import { MAX_MOTIVATION_WORDS, countWords, fromBackground, resetVerificationOnEdit, toBackground } from '../src/domain/identity.js';

describe('motivation word count', () => {
  it('counts words, not characters', () => {
    expect(countWords('')).toBe(0);
    expect(countWords('   ')).toBe(0);
    expect(countWords('one  two\tthree')).toBe(3);
  });
  it('caps at fifteen, the notebook"s rule', () => {
    expect(MAX_MOTIVATION_WORDS).toBe(15);
    expect(countWords(Array(15).fill('word').join(' '))).toBe(15);
    expect(countWords(Array(16).fill('word').join(' '))).toBeGreaterThan(MAX_MOTIVATION_WORDS);
  });
});

describe('resetVerificationOnEdit', () => {
  it('sends a countersigned claim back for checking', () => {
    expect(resetVerificationOnEdit({ state: 'VERIFIED' })).toEqual({ state: 'CLAIMED', verifiedById: null, verifiedAt: null });
    expect(resetVerificationOnEdit({ state: 'REJECTED' })).toEqual({ state: 'CLAIMED', verifiedById: null, verifiedAt: null });
  });
  it('leaves a claim that was never decided alone', () => {
    expect(resetVerificationOnEdit({ state: 'CLAIMED' })).toEqual({});
  });
});

describe('background ids', () => {
  it('round-trips between the API word and the column', () => {
    expect(toBackground('ruled')).toBe('RULED');
    expect(fromBackground('LEDGER')).toBe('ledger');
  });
});
