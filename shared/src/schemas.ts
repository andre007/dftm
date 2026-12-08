import Type, { type Static } from 'typebox';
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

export const TaskListSchema = Type.Array(TaskSchema);

const DescriptionSchema = Type.Union([Type.Null(), Type.String()]);

export const CreateTaskBody = Type.Object(
  {
    title: Type.String(),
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
