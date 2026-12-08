import { describe, expect, it } from '@jest/globals';
import { applyNormalizationRules, InvalidTextError } from './normalize';
import { DESCRIPTION_RULES, TITLE_RULES } from './taskRules';
import { DESCRIPTION_MAX_LENGTH, TITLE_MAX_LENGTH } from './text';

// The individual rules are tested in normalize.test.ts. These check that the task
// policies wire the right rules, in the right order, with the right limits and messages.

const title = (value: string) => applyNormalizationRules(value, TITLE_RULES);
const description = (value: string) => applyNormalizationRules(value, DESCRIPTION_RULES);

const rejects = (normalize: () => string, problem: string) => {
  expect(normalize).toThrow(InvalidTextError);
  expect(normalize).toThrow(problem);
};

describe('TITLE_RULES', () => {
  it('normalizes: NFC, then trim', () => {
    expect(title('  café ')).toBe('café');
  });

  it.each([
    ['invalid Unicode', 'a\ud800', 'contains invalid Unicode'],
    ['a newline', 'line 1\nline 2', 'must be a single line without control characters'],
    ['a tab', 'a\tb', 'must be a single line without control characters'],
    ['blank text', ' ​ ', 'must contain visible characters'],
    [
      'too many characters',
      'x'.repeat(TITLE_MAX_LENGTH + 1),
      `must be at most ${TITLE_MAX_LENGTH} characters`,
    ],
  ])('rejects %s', (_label, value, problem) => {
    rejects(() => title(value), problem);
  });

  it('measures the length after trimming and NFC', () => {
    expect(title(`  ${'é'.repeat(TITLE_MAX_LENGTH)}  `)).toBe('é'.repeat(TITLE_MAX_LENGTH));
  });

  it('counts an emoji as one character', () => {
    expect(title('😀'.repeat(TITLE_MAX_LENGTH))).toBe('😀'.repeat(TITLE_MAX_LENGTH));
  });
});

describe('DESCRIPTION_RULES', () => {
  it('keeps newlines and tabs, converts \\r\\n, and trims the ends', () => {
    expect(description('\t line 1\r\n\tline 2  \n')).toBe('line 1\n\tline 2');
  });

  it.each([
    ['invalid Unicode', '\udc00', 'contains invalid Unicode'],
    [
      'a lone carriage return',
      'a\rb',
      'must not contain control characters other than newline and tab',
    ],
    ['empty text', '', 'must contain visible characters'],
    ['whitespace only', ' \n\t ', 'must contain visible characters'],
    [
      'too many characters',
      'x'.repeat(DESCRIPTION_MAX_LENGTH + 1),
      `must be at most ${DESCRIPTION_MAX_LENGTH} characters`,
    ],
  ])('rejects %s', (_label, value, problem) => {
    rejects(() => description(value), problem);
  });
});
