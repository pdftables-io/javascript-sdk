/**
 * Custom error hierarchy for the pdftables.io SDK.
 */

/** Base error for all pdftables.io SDK errors. */
export class PDFTablesError extends Error {
  /** HTTP status code returned by the API. */
  readonly statusCode: number | undefined;
  /** Machine-readable error code from the API (e.g. `"PDF_ENCRYPTED"`). */
  readonly code: string | undefined;
  /** Human-readable error description from the API. */
  readonly detail: string | undefined;

  constructor(
    message: string,
    options?: {
      statusCode?: number;
      code?: string;
      detail?: string;
    },
  ) {
    super(message);
    this.name = "PDFTablesError";
    this.statusCode = options?.statusCode;
    this.code = options?.code;
    this.detail = options?.detail;
  }
}

/** Raised when authentication fails (HTTP 401 / 403). */
export class AuthenticationError extends PDFTablesError {
  constructor(
    message: string,
    options?: { statusCode?: number; code?: string; detail?: string },
  ) {
    super(message, options);
    this.name = "AuthenticationError";
  }
}

/** Raised for invalid request data (HTTP 400). */
export class ValidationError extends PDFTablesError {
  constructor(
    message: string,
    options?: { statusCode?: number; code?: string; detail?: string },
  ) {
    super(message, options);
    this.name = "ValidationError";
  }
}

/** Raised when the requested resource does not exist (HTTP 404). */
export class NotFoundError extends PDFTablesError {
  constructor(
    message: string,
    options?: { statusCode?: number; code?: string; detail?: string },
  ) {
    super(message, options);
    this.name = "NotFoundError";
  }
}

/** Raised when the user's plan limit has been exceeded (HTTP 402). */
export class PaymentRequiredError extends PDFTablesError {
  constructor(
    message: string,
    options?: { statusCode?: number; code?: string; detail?: string },
  ) {
    super(message, options);
    this.name = "PaymentRequiredError";
  }
}

/** Raised when the request is throttled (HTTP 429). */
export class RateLimitError extends PDFTablesError {
  constructor(
    message: string,
    options?: { statusCode?: number; code?: string; detail?: string },
  ) {
    super(message, options);
    this.name = "RateLimitError";
  }
}

/** Raised when the request conflicts with the current state (HTTP 409). */
export class ConflictError extends PDFTablesError {
  constructor(
    message: string,
    options?: { statusCode?: number; code?: string; detail?: string },
  ) {
    super(message, options);
    this.name = "ConflictError";
  }
}

/** Raised for unexpected server-side errors (HTTP 5xx). */
export class ServerError extends PDFTablesError {
  constructor(
    message: string,
    options?: { statusCode?: number; code?: string; detail?: string },
  ) {
    super(message, options);
    this.name = "ServerError";
  }
}
