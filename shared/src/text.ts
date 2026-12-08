/** Limits in code points, as Postgres varchar(n) counts them. */
export const TITLE_MAX_LENGTH = 200;
export const DESCRIPTION_MAX_LENGTH = 1024;

/** C0, DEL and C1 control characters. */
export const CONTROL_CHAR = /\p{Cc}/u;
/** An unpaired UTF-16 surrogate. */
export const LONE_SURROGATE = /\p{Cs}/u;
/** Letter, number, punctuation or symbol (not whitespace or zero-width characters). */
export const VISIBLE_CHAR = /[\p{L}\p{N}\p{P}\p{S}]/u;

export const codePointLength = (text: string): number => [...text].length;
