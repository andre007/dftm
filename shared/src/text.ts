/**
 * Text rules for task fields. Pure functions over strings, used by the API schemas
 * (early 400), the CreateTask use case (authoritative, after NFC + trim) and the UI forms.
 *
 * Limits are in Unicode code points: the unit Postgres varchar(n) and TypeBox both count.
 */
export const TITLE_MAX_LENGTH = 200;
export const DESCRIPTION_MAX_LENGTH = 1024;

/** Any control character (C0, DEL, C1): NUL, \r, \n, \t, escape sequences, ... */
export const CONTROL_CHAR = /\p{Cc}/u;
/** Control characters other than line feed and tab. */
export const CONTROL_CHAR_EXCEPT_LF_TAB = /[^\P{Cc}\n\t]/u;
/** An unpaired UTF-16 surrogate. With the `u` flag a valid pair is one code point, so it doesn't match. */
export const LONE_SURROGATE = /\p{Cs}/u;
/** Letter, number, punctuation or symbol. Spaces and zero-width characters alone don't count. */
export const VISIBLE_CHAR = /[\p{L}\p{N}\p{P}\p{S}]/u;

/** Returns why `text` is not a valid title, or undefined if it is. Length is checked separately. */
export const titleProblem = (text: string): string | undefined => {
  if (LONE_SURROGATE.test(text)) return 'contains invalid Unicode';
  if (CONTROL_CHAR.test(text)) return 'must be a single line without control characters';
  if (!VISIBLE_CHAR.test(text)) return 'must contain visible characters';
  return undefined;
};

/** Returns why `text` is not a valid description, or undefined if it is. Length is checked separately. */
export const descriptionProblem = (text: string): string | undefined => {
  if (LONE_SURROGATE.test(text)) return 'contains invalid Unicode';
  if (CONTROL_CHAR_EXCEPT_LF_TAB.test(text)) {
    return 'must not contain control characters other than newline and tab';
  }
  if (!VISIBLE_CHAR.test(text)) return 'must contain visible characters';
  return undefined;
};

/** Length in code points (an emoji is 1, not 2 as with `.length`). */
export const codePointLength = (text: string): number => [...text].length;
