import { describe, expect, it } from '@jest/globals';
import { fingerprintBody, fingerprintString } from './fingerprint';

const FIELDS = ['title', 'description'] as const;

describe('fingerprintString', () => {
  it('describes plain text', () => {
    expect(fingerprintString('Buy milk')).toEqual({
      type: 'string',
      len: 8,
      cp: 8,
      ws_edge: false,
      cc: 0,
      sur: 0,
      nfc: true,
      visible: true,
    });
  });

  it('flags each rule the API enforces', () => {
    expect(fingerprintString('  Buy milk\u0000 ')).toMatchObject({ ws_edge: true, cc: 1, sur: 0 });
    expect(fingerprintString('a\ud800b\udc00')).toMatchObject({ sur: 2 });
    expect(fingerprintString('café')).toMatchObject({ nfc: false, len: 5, cp: 5 });
    expect(fingerprintString('​')).toMatchObject({ visible: false, cc: 0 });
    expect(fingerprintString('😀')).toMatchObject({ len: 2, cp: 1 });
  });
});

describe('fingerprintBody', () => {
  it('describes every expected field, present or not', () => {
    const fp = fingerprintBody({ title: 'a' }, FIELDS);

    expect(fp).toEqual({
      type: 'object',
      fields: {
        title: expect.objectContaining({ type: 'string', cp: 1 }),
        description: { type: 'missing' },
      },
    });
  });

  it('reports non-string field types', () => {
    const fp = fingerprintBody({ title: 42, description: null }, FIELDS);
    expect(fp.fields).toEqual({ title: { type: 'number' }, description: { type: 'null' } });
  });

  it('counts unexpected keys without naming them', () => {
    const fp = fingerprintBody({ title: 'a', 'my secret note': 1, other: true }, FIELDS);

    expect(fp.extra_keys).toBe(2);
    expect(JSON.stringify(fp)).not.toContain('my secret note');
  });

  it.each([
    ['an array', [1, 2], 'array'],
    ['a string', 'hello', 'string'],
    ['null', null, 'null'],
    ['nothing', undefined, 'missing'],
  ])('describes %s body by type only', (_label, body, type) => {
    expect(fingerprintBody(body, FIELDS)).toEqual({ type });
  });

  it('never contains the text itself', () => {
    const fp = fingerprintBody({ title: 'Call the bank about card 1234' }, FIELDS);
    expect(JSON.stringify(fp)).not.toMatch(/bank|1234/);
  });

  it('ignores inherited properties', () => {
    const body = Object.create({ title: 'inherited' }) as Record<string, unknown>;
    expect(fingerprintBody(body, FIELDS).fields?.title).toEqual({ type: 'missing' });
  });
});
