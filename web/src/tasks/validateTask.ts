import {
  applyNormalizationRules,
  DESCRIPTION_RULES,
  InvalidTextError,
  TITLE_RULES,
  type CreateTaskBody,
  type NormalizationRule,
} from '@dftm/shared';

export interface TaskFormValues {
  title: string;
  description: string;
}

export type TaskFormErrors = Partial<Record<keyof TaskFormValues, string>>;

export type TaskFormResult =
  { ok: true; body: CreateTaskBody } | { ok: false; errors: TaskFormErrors };

/** The API's own rules, so what passes here passes there. Returns the trimmed, normalized body. */
export function validateTaskForm(values: TaskFormValues): TaskFormResult {
  const errors: TaskFormErrors = {};
  const run = (field: keyof TaskFormValues, label: string, rules: readonly NormalizationRule[]) => {
    try {
      return applyNormalizationRules(values[field], rules);
    } catch (err) {
      if (!(err instanceof InvalidTextError)) throw err;
      errors[field] = `${label} ${err.problem}`;
      return undefined;
    }
  };

  const title = run('title', 'Title', TITLE_RULES);
  const description =
    values.description.trim() === ''
      ? undefined
      : run('description', 'Description', DESCRIPTION_RULES);

  if (title === undefined || errors.description) return { ok: false, errors };
  return { ok: true, body: description === undefined ? { title } : { title, description } };
}
