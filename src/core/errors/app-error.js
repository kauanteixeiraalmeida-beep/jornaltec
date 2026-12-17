export class AppError extends Error {
  constructor(message, { code = "APP_ERROR", cause, details } = {}) {
    super(message, { cause });
    this.name = "AppError";
    this.code = code;
    this.details = details;
  }
}

export function toAppError(error, fallback = "Ocorreu um erro inesperado.") {
  if (error instanceof AppError) return error;
  return new AppError(error?.message || fallback, {
    code: error?.code || "UNKNOWN_ERROR",
    cause: error,
    details: error?.details,
  });
}
