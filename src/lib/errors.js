export class AppError extends Error {
  constructor(status, code, message) {
    super(message || code);
    this.name = "AppError";
    this.status = status;
    this.code = code;
  }
}

export const badRequest = (code = "bad_request", message) => new AppError(400, code, message);
export const unauthorized = (code = "unauthorized", message) => new AppError(401, code, message);
export const forbidden = (code = "forbidden", message) => new AppError(403, code, message);
export const notFound = (code = "not_found", message) => new AppError(404, code, message);
export const conflict = (code = "conflict", message) => new AppError(409, code, message);
