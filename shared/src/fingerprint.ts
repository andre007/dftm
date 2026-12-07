import { CONTROL_CHAR, LONE_SURROGATE, VISIBLE_CHAR, codePointLength } from './text';

/**
 * Describes a request body's characteristics without its content, so logs can explain
 * why a request was treated as it was (and help reproduce it) without exposing what
 * users wrote. Every string flag mirrors a rule the API enforces.
 */

export type ValueType = 'missing' | 'null' | 'string' | 'number' | 'boolean' | 'array' | 'object';

export interface StringFingerprint {
  type: 'string';
  /** UTF-16 code units (JS `.length`). */
  len: number;
  /** Unicode code points, the unit the length limits use. */
  cp: number;
  /** Has leading or trailing whitespace (will be trimmed). */
  ws_edge: boolean;
  /** Number of control characters. */
  cc: number;
  /** Number of lone surrogates (invalid Unicode). */
  sur: number;
  /** Already in NFC form. */
  nfc: boolean;
  /** Has at least one visible character. */
  visible: boolean;
}

export type FieldFingerprint = StringFingerprint | { type: Exclude<ValueType, 'string'> };

export interface BodyFingerprint {
  type: ValueType;
  /** One entry per expected field, present or not. */
  fields?: Record<string, FieldFingerprint>;
  /**
   * Count of unexpected keys. Their names are not logged: they are client-chosen text too.
   */
  extra_keys?: number;
}

const CONTROL_CHAR_ALL = new RegExp(CONTROL_CHAR.source, 'gu');
const LONE_SURROGATE_ALL = new RegExp(LONE_SURROGATE.source, 'gu');

const typeOf = (value: unknown): ValueType => {
  if (value === undefined) return 'missing';
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  switch (typeof value) {
    case 'string':
      return 'string';
    case 'number':
      return 'number';
    case 'boolean':
      return 'boolean';
    default:
      return 'object';
  }
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeOf(value) === 'object';

export const fingerprintString = (text: string): StringFingerprint => ({
  type: 'string',
  len: text.length,
  cp: codePointLength(text),
  ws_edge: text !== text.trim(),
  cc: text.match(CONTROL_CHAR_ALL)?.length ?? 0,
  sur: text.match(LONE_SURROGATE_ALL)?.length ?? 0,
  nfc: text === text.normalize('NFC'),
  visible: VISIBLE_CHAR.test(text),
});

const fingerprintField = (value: unknown): FieldFingerprint =>
  typeof value === 'string' ? fingerprintString(value) : { type: typeOf(value) as never };

/** `expectedFields`: the body schema's property names; only these are described. */
export const fingerprintBody = (
  body: unknown,
  expectedFields: readonly string[],
): BodyFingerprint => {
  if (!isRecord(body)) return { type: typeOf(body) };

  const fields: Record<string, FieldFingerprint> = {};
  for (const field of expectedFields) {
    fields[field] = fingerprintField(Object.hasOwn(body, field) ? body[field] : undefined);
  }
  const extra = Object.keys(body).filter((key) => !expectedFields.includes(key)).length;

  return { type: 'object', fields, ...(extra > 0 && { extra_keys: extra }) };
};
