import { describe, expect, it } from '@jest/globals';
import { codePointLength, CONTROL_CHAR, LONE_SURROGATE, VISIBLE_CHAR } from './text';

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

describe('codePointLength', () => {
  it('counts an emoji as one character', () => {
    expect(codePointLength('😀😀')).toBe(2);
    expect('😀😀'.length).toBe(4);
  });
});
