/** Minimal framework-agnostic HTTP shapes so route handlers are easy to test. */
export interface Request {
  method: string;
  path: string;
  query: Record<string, string>;
  body: unknown;
}

export interface Response {
  status: number;
  body: unknown;
}

export function jsonError(status: number, message: string): Response {
  return { status, body: { error: message } };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string");
}