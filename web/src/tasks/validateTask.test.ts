import { describe, expect, it } from '@jest/globals';
import { TITLE_MAX_LENGTH } from '@dftm/shared';
import { validateTaskForm } from './validateTask';

describe('validateTaskForm', () => {
  it('trims the input and leaves out a blank description', () => {
    expect(validateTaskForm({ title: '  Buy milk  ', description: '   ' })).toEqual({
      ok: true,
      body: { title: 'Buy milk' },
    });
  });

  it('keeps a description, trimmed', () => {
    expect(validateTaskForm({ title: 'A', description: '\n two lines\nhere \n' })).toEqual({
      ok: true,
      body: { title: 'A', description: 'two lines\nhere' },
    });
  });

  it.each(['', '   '])('rejects an empty title (%j)', (title) => {
    expect(validateTaskForm({ title, description: '' })).toEqual({
      ok: false,
      errors: { title: 'Title must contain visible characters' },
    });
  });

  it('rejects a title over the limit', () => {
    const result = validateTaskForm({ title: 'x'.repeat(TITLE_MAX_LENGTH + 1), description: '' });
    expect(result).toEqual({
      ok: false,
      errors: { title: `Title must be at most ${TITLE_MAX_LENGTH} characters` },
    });
  });

  it('reports every invalid field at once', () => {
    const result = validateTaskForm({ title: 'a\nb', description: 'bad\u0007' });
    expect(result.ok).toBe(false);
    expect(!result.ok && Object.keys(result.errors).sort()).toEqual(['description', 'title']);
  });
});
