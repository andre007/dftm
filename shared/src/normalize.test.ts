import { describe, expect, it } from '@jest/globals';
import {
  applyNormalizationRules,
  InvalidTextError,
  maxLength,
  nfc,
  noControlChars,
  normalizeLineEndings,
  requireVisible,
  trim,
  wellFormed,
  type NormalizationRule,
} from './normalize';

const brokenRule = (rule: NormalizationRule, value: string): InvalidTextError => {
  try {
    rule.apply(value);
  } catch (err) {
    if (err instanceof InvalidTextError) return err;
    throw err;
  }
  throw new Error(`expected ${rule.name} to reject the value`);
};

describe('applyNormalizationRules', () => {
  const append = (suffix: string): NormalizationRule => ({
    name: `append ${suffix}`,
    apply: (value) => value + suffix,
  });
  const reject: NormalizationRule = {
    name: 'reject',
    apply: () => {
      throw new InvalidTextError('reject', 'is rejected');
    },
  };

  it('runs the rules in order, each on the previous output', () => {
    expect(applyNormalizationRules('x', [append('1'), append('2'), append('3')])).toBe('x123');
  });

  it('returns the value unchanged with no rules', () => {
    expect(applyNormalizationRules('x', [])).toBe('x');
  });

  it('stops at the first rule that throws', () => {
    let ranAfter = false;
    const after: NormalizationRule = {
      name: 'after',
      apply: (value) => {
        ranAfter = true;
        return value;
      },
    };

    expect(() => applyNormalizationRules('x', [append('1'), reject, after])).toThrow(
      InvalidTextError,
    );
    expect(ranAfter).toBe(false);
  });
});

describe('wellFormed', () => {
  it.each([
    ['a lone high surrogate', 'a\ud800b'],
    ['a lone low surrogate', 'a\udc00b'],
  ])('rejects %s', (_label, value) => {
    const err = brokenRule(wellFormed(), value);
    expect(err.rule).toBe('wellFormed');
    expect(err.problem).toBe('contains invalid Unicode');
  });

  it('accepts a properly paired surrogate (emoji)', () => {
    expect(wellFormed().apply('😀')).toBe('😀');
  });
});

describe('nfc', () => {
  it('composes a decomposed "é" into one character', () => {
    expect(nfc().apply('café')).toBe('café');
  });
});

describe('trim', () => {
  it('trims Unicode whitespace at the ends and keeps it inside', () => {
    expect(trim().apply('  a  b\t　')).toBe('a  b');
  });
});

describe('normalizeLineEndings', () => {
  it('turns \\r\\n into \\n and leaves a lone \\r alone', () => {
    expect(normalizeLineEndings().apply('a\r\nb\rc')).toBe('a\nb\rc');
  });
});

describe('noControlChars', () => {
  it.each([
    ['NUL', 'a\u0000b'],
    ['newline', 'a\nb'],
    ['carriage return', 'a\rb'],
    ['tab', 'a\tb'],
    ['escape', 'a\u001b[31mb'],
    ['C1 control', 'a\u0085b'],
  ])('rejects %s by default', (_label, value) => {
    expect(brokenRule(noControlChars(), value).problem).toBe('must not contain control characters');
  });

  it('allows the listed characters and still rejects the others', () => {
    const rule = noControlChars({ allow: '\n\t' });
    expect(rule.apply('a\n\tb')).toBe('a\n\tb');
    expect(() => rule.apply('a\rb')).toThrow(InvalidTextError);
  });

  it('accepts ordinary and zero-width characters', () => {
    expect(noControlChars().apply('a b​c😀')).toBe('a b​c😀');
  });
});

describe('requireVisible', () => {
  it.each(['', '   ', '​', ' ‍​ '])('rejects invisible-only text (case %#)', (v) => {
    expect(brokenRule(requireVisible(), v).problem).toBe('must contain visible characters');
  });

  it.each(['a', '👍', '?', '42', 'Привіт', 'a​b'])('accepts %s', (value) => {
    expect(requireVisible().apply(value)).toBe(value);
  });
});

describe('maxLength', () => {
  it('counts code points, so an emoji is one character', () => {
    expect(maxLength(2).apply('😀😀')).toBe('😀😀');
  });

  it('rejects longer text with the limit in the message', () => {
    expect(brokenRule(maxLength(2), 'abc').problem).toBe('must be at most 2 characters');
  });
});

describe('custom messages', () => {
  it('can be set per rule', () => {
    expect(brokenRule(noControlChars({ problem: 'must be a single line' }), 'a\nb').problem).toBe(
      'must be a single line',
    );
    expect(brokenRule(maxLength(1, { problem: 'is too long' }), 'ab').problem).toBe('is too long');
  });
});
