export default class AppError extends Error {
  constructor(status, message, { code, details } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
export const notFound = (what) => new AppError(404, `${what} not found`, { code: 'NOT_FOUND' });
export const isDuplicateKey = (err) => err?.code === 11000;
