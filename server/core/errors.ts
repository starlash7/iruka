import { ServiceUnavailableError } from './interfaces.ts';
export type ErrorCode =
  | 'RATE_LIMITED'
  | 'PAYLOAD_TOO_LARGE'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'INVALID_REQUEST'
  | 'CONFLICT'
  | 'SERVICE_UNAVAILABLE'
  | 'INTERNAL_ERROR';
const statuses: Record<ErrorCode, number> = {
  RATE_LIMITED: 429,
  PAYLOAD_TOO_LARGE: 413,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  INVALID_REQUEST: 400,
  CONFLICT: 409,
  SERVICE_UNAVAILABLE: 503,
  INTERNAL_ERROR: 500,
};
export class ApiError extends Error {
  code: ErrorCode;
  status: number;
  constructor(code: ErrorCode, message: string) {
    super(message);
    this.code = code;
    this.status = statuses[code];
  }
}
export function toApiError(error: unknown): ApiError {
  if (error instanceof ServiceUnavailableError)
    return new ApiError('SERVICE_UNAVAILABLE', error.message);
  return error instanceof ApiError
    ? error
    : new ApiError('INTERNAL_ERROR', '요청을 처리하지 못했어요.');
}
/** Leaves a trace of failures nobody planned for. Names and places only: messages can carry what a reader wrote. */
export function logUnexpected(error: unknown, requestId?: string) {
  if (error instanceof ApiError || error instanceof ServiceUnavailableError) return;
  const { name, code, stack } = (error ?? {}) as { name?: string; code?: unknown; stack?: string };
  if (name === 'AbortError') return;
  const place = /\/((?:server|api)\/[\w/.-]+:\d+)/.exec(stack ?? '')?.[1];
  console.error(
    ['Unexpected error', name, typeof code === 'string' ? code : '', place, requestId]
      .filter(Boolean)
      .join(' '),
  );
}
