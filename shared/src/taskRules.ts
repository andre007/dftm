import {
  maxLength,
  nfc,
  noControlChars,
  normalizeLineEndings,
  requireVisible,
  trim,
  wellFormed,
} from './normalize';
import type { NormalizationRule } from './normalize';
import { DESCRIPTION_MAX_LENGTH, TITLE_MAX_LENGTH } from './text';

// Shared so the UI checks exactly what the API checks.
// Order matters: wellFormed before nfc/trim (they can't repair it), maxLength after them.
export const TITLE_RULES: readonly NormalizationRule[] = [
  wellFormed(),
  nfc(),
  trim(),
  noControlChars({ problem: 'must be a single line without control characters' }),
  requireVisible(),
  maxLength(TITLE_MAX_LENGTH),
];

export const DESCRIPTION_RULES: readonly NormalizationRule[] = [
  wellFormed(),
  normalizeLineEndings(),
  nfc(),
  trim(),
  noControlChars({
    allow: '\n\t',
    problem: 'must not contain control characters other than newline and tab',
  }),
  requireVisible(),
  maxLength(DESCRIPTION_MAX_LENGTH),
];
