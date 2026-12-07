import { describe, expect, it } from '@jest/globals';
import {
  codePointLength,
  CONTROL_CHAR,
  CONTROL_CHAR_EXCEPT_LF_TAB,
  descriptionProblem,
  LONE_SURROGATE,
  titleProblem,
  VISIBLE_CHAR,
} from './text';

describe('LONE_SURROGATE (\\p{Cs} with the u flag)', () => {
  it.each([
    ['a lone high surrogate', 'a\ud800b'],
    ['a lone low surrogate', 'a\udc00b'],
    ['a reversed pair', '\ude00\ud83d'],
    ['a high surrogate at the end', 'abc\ud83d'],
  ])('matches %s', (_label, text) => {
    expect(LONE_SURROGATE.test(text)).toBe(true);
    expect(text.isWellFormed()).toBe(false);
  });

  it.each([
    ['a properly paired emoji', '😀'],
    ['a flag (two pairs)', '🇺🇦'],
    ['plain text', 'hello'],
  ])('does not match %s', (_label, text) => {
    expect(LONE_SURROGATE.test(text)).toBe(false);
    expect(text.isWellFormed()).toBe(true);
  });
});

describe('CONTROL_CHAR', () => {
  it.each(['\u0000', '\n', '\r', '\t', '\u001b', '\u007f', '\u0085'])('matches U+%#', (char) => {
    expect(CONTROL_CHAR.test(`a${char}b`)).toBe(true);
  });

  it('does not match ordinary or format characters', () => {
    expect(CONTROL_CHAR.test('a b c​d😀')).toBe(false);
  });
});

describe('CONTROL_CHAR_EXCEPT_LF_TAB', () => {
  it('allows newline and tab', () => {
    expect(CONTROL_CHAR_EXCEPT_LF_TAB.test('a\nb\tc')).toBe(false);
  });

  it.each(['\u0000', '\r', '\u001b', '\u0085'])('rejects other controls (case %#)', (char) => {
    expect(CONTROL_CHAR_EXCEPT_LF_TAB.test(`a${char}b`)).toBe(true);
  });
});

describe('VISIBLE_CHAR', () => {
  it.each(['a', 'Я', '7', '?', '😀', '€'])('counts %s as visible', (text) => {
    expect(VISIBLE_CHAR.test(text)).toBe(true);
  });

  it.each(['', ' ', ' ', '​', '‍', '　'])(
    'does not count whitespace or zero-width (case %#)',
    (text) => {
      expect(VISIBLE_CHAR.test(text)).toBe(false);
    },
  );
});

describe('titleProblem / descriptionProblem', () => {
  it('accept normal text', () => {
    expect(titleProblem('Write the README')).toBeUndefined();
    expect(descriptionProblem('line 1\n\tline 2')).toBeUndefined();
  });

  it('report the first broken rule', () => {
    expect(titleProblem('\ud800')).toBe('contains invalid Unicode');
    expect(titleProblem('a\nb')).toBe('must be a single line without control characters');
    expect(titleProblem('​')).toBe('must contain visible characters');
    expect(descriptionProblem('\udc00')).toBe('contains invalid Unicode');
    expect(descriptionProblem('a\u0000')).toBe(
      'must not contain control characters other than newline and tab',
    );
    expect(descriptionProblem(' \n ')).toBe('must contain visible characters');
  });
});

describe('codePointLength', () => {
  it('counts an emoji as one character', () => {
    expect(codePointLength('😀😀')).toBe(2);
    expect('😀😀'.length).toBe(4);
  });
});
