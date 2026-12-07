import Type, { type Static } from 'typebox';
import {
  codePointLength,
  DESCRIPTION_MAX_LENGTH,
  descriptionProblem,
  TITLE_MAX_LENGTH,
  titleProblem,
} from './text';

/** Page size when none is asked for, and the most a single page may hold. */
export const PAGE_SIZE_MAX = 100;
/** Response header carrying the opaque token for the next page of GET /tasks. */
export const NEXT_TOKEN_HEADER = 'x-next-token';

export const TaskSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  title: Type.String(),
  description: Type.String(),
  createdAt: Type.String({ format: 'date-time' }),
});
export type TaskDto = Static<typeof TaskSchema>;

/** GET /tasks body is a bare array, as the spec says; the next-page token travels in a header. */
export const TaskListSchema = Type.Array(TaskSchema);

// Rules are checked on the trimmed value, the same text the use case validates,
// so a trailing newline from a form doesn't fail here and then pass there.
const TitleSchema = Type.Refine(
  Type.String({ minLength: 1, maxLength: TITLE_MAX_LENGTH }),
  (value) => titleProblem(value.trim()) === undefined,
  (value) => titleProblem(value.trim()) ?? 'is invalid',
);

// One refinement over null | string (instead of a Union of two schemas) so a bad
// description gets one clear message rather than an error per Union branch.
const DescriptionSchema = Type.Refine(
  Type.Union([Type.Null(), Type.String()]),
  (value) => value === null || descriptionInputProblem(value) === undefined,
  (value) =>
    (typeof value === 'string' ? descriptionInputProblem(value) : undefined) ?? 'is invalid',
);

const descriptionInputProblem = (value: string): string | undefined => {
  if (value.length === 0) return 'must not be empty (omit it or send null instead)';
  if (codePointLength(value) > DESCRIPTION_MAX_LENGTH) {
    return `must be at most ${DESCRIPTION_MAX_LENGTH} characters`;
  }
  return descriptionProblem(value.trim());
};

export const CreateTaskBody = Type.Object(
  {
    title: TitleSchema,
    // Absent, null, or a non-blank string. "" and "   " are rejected, not treated as absent.
    description: Type.Optional(DescriptionSchema),
  },
  { additionalProperties: false },
);
export type CreateTaskBody = Static<typeof CreateTaskBody>;

export const ListTasksQuery = Type.Object(
  {
    limit: Type.Optional(Type.Integer({ minimum: 1, maximum: PAGE_SIZE_MAX })),
    nextToken: Type.Optional(Type.String({ minLength: 1, maxLength: 512 })),
  },
  { additionalProperties: false },
);
export type ListTasksQuery = Static<typeof ListTasksQuery>;

export const LivenessSchema = Type.Object({
  status: Type.Literal('ok'),
  uptime: Type.Integer(),
});
export type Liveness = Static<typeof LivenessSchema>;

export const ReadinessSchema = Type.Object({
  status: Type.Union([Type.Literal('ok'), Type.Literal('error')]),
  uptime: Type.Integer(),
  checks: Type.Object({ db: Type.Union([Type.Literal('ok'), Type.Literal('down')]) }),
});
export type Readiness = Static<typeof ReadinessSchema>;

export const ErrorSchema = Type.Object({
  statusCode: Type.Integer(),
  error: Type.String(),
  message: Type.String(),
  /** Request id, also in the X-Request-Id header. Show it to users so a complaint maps to a log line. */
  ref: Type.String(),
});

export const REQUEST_ID_HEADER = 'x-request-id';
export type ApiError = Static<typeof ErrorSchema>;
