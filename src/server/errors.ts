export type AppErrorCode = "NOT_FOUND" | "FORBIDDEN" | "INVALID" | "QR_ALREADY_ASSIGNED" | "QR_NOT_ASSIGNABLE";

export class AppError extends Error {
  constructor(
    public readonly code: AppErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const notFound = (what = "Not found") => new AppError("NOT_FOUND", what);
export const forbidden = (msg = "You don't have permission to do that.") => new AppError("FORBIDDEN", msg);
export const invalid = (msg: string) => new AppError("INVALID", msg);
