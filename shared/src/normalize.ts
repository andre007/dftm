import { CONTROL_CHAR, VISIBLE_CHAR, codePointLength } from './text';

/** `problem` names the broken rule, never the value. */
export class InvalidTextError extends Error {
  constructor(
    readonly rule: string,
    readonly problem: string,
  ) {
    super(problem);
    this.name = 'InvalidTextError';
  }
}

export interface NormalizationRule {
  readonly name: string;
  apply(value: string): string;
}

/** Runs the rules in order, each on the previous output; stops at the first that throws. */
export const applyNormalizationRules = (
  value: string,
  rules: readonly NormalizationRule[],
): string => rules.reduce((current, rule) => rule.apply(current), value);

const transform = (name: string, apply: (value: string) => string): NormalizationRule => ({
  name,
  apply,
});

const check = (
  name: string,
  problem: string,
  isValid: (value: string) => boolean,
): NormalizationRule => ({
  name,
  apply: (value) => {
    if (!isValid(value)) throw new InvalidTextError(name, problem);
    return value;
  },
});

interface ProblemOption {
  problem?: string;
}

export const wellFormed = ({ problem = 'contains invalid Unicode' }: ProblemOption = {}) =>
  check('wellFormed', problem, (value) => value.isWellFormed());

export const nfc = () => transform('nfc', (value) => value.normalize('NFC'));

export const trim = () => transform('trim', (value) => value.trim());

export const normalizeLineEndings = () =>
  transform('normalizeLineEndings', (value) => value.replace(/\r\n/g, '\n'));

/** `allow` lists control characters to let through, e.g. '\n\t'. */
export const noControlChars = ({
  allow = '',
  problem = 'must not contain control characters',
}: ProblemOption & { allow?: string } = {}) =>
  check('noControlChars', problem, (value) =>
    [...value].every((char) => !CONTROL_CHAR.test(char) || allow.includes(char)),
  );

export const requireVisible = ({
  problem = 'must contain visible characters',
}: ProblemOption = {}) => check('requireVisible', problem, (value) => VISIBLE_CHAR.test(value));

/** Counts code points, like Postgres varchar. */
export const maxLength = (max: number, { problem }: ProblemOption = {}) =>
  check(
    'maxLength',
    problem ?? `must be at most ${max} characters`,
    (value) => codePointLength(value) <= max,
  );
