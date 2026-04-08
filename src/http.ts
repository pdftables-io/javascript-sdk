/**
 * Low-level HTTP transport for the pdftables.io SDK.
 *
 * Uses the native `fetch` API (Node 18+) with automatic header
 * injection and status-code → exception mapping.
 */

import { VERSION } from "./version.js";
import {
  AuthenticationError,
  ConflictError,
  NotFoundError,
  PDFTablesError,
  PaymentRequiredError,
  RateLimitError,
  ServerError,
  ValidationError,
} from "./errors.js";

const DEFAULT_BASE_URL = "https://api.pdftables.io";
const DEFAULT_TIMEOUT = 120_000; // ms

interface ErrorPayload {
  code?: string;
  detail?: string;
}

async function raiseForStatus(response: Response): Promise<void> {
  if (response.ok) return;

  const status = response.status;
  let code: string | undefined;
  let detail: string | undefined;

  try {
    const body = (await response.json()) as ErrorPayload;
    code = body.code;
    detail = body.detail;
  } catch {
    try {
      detail = (await response.text()).slice(0, 500);
    } catch {
      // ignore
    }
  }

  const message = detail ?? `HTTP ${status}`;
  const opts = { statusCode: status, code, detail };

  if (status === 401 || status === 403) throw new AuthenticationError(message, opts);
  if (status === 400) throw new ValidationError(message, opts);
  if (status === 402) throw new PaymentRequiredError(message, opts);
  if (status === 404) throw new NotFoundError(message, opts);
  if (status === 429) throw new RateLimitError(message, opts);
  if (status === 409) throw new ConflictError(message, opts);
  if (status >= 500) throw new ServerError(message, opts);
  throw new PDFTablesError(message, opts);
}

export class HttpTransport {
  private readonly baseUrl: string;
  private readonly headers: Record<string, string>;
  private readonly timeout: number;

  constructor(
    apiKey: string,
    baseUrl: string = DEFAULT_BASE_URL,
    timeout: number = DEFAULT_TIMEOUT,
  ) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.headers = {
      "X-API-Key": apiKey,
      "User-Agent": `pdftables-js/${VERSION}`,
    };
    this.timeout = timeout;
  }

  async request(
    method: string,
    path: string,
    options?: {
      params?: Record<string, string>;
      json?: unknown;
      body?: BodyInit;
      extraHeaders?: Record<string, string>;
    },
  ): Promise<Response> {
    let url = `${this.baseUrl}${path}`;

    if (options?.params) {
      const search = new URLSearchParams(options.params);
      url += `?${search.toString()}`;
    }

    const headers: Record<string, string> = { ...this.headers };
    let body: BodyInit | undefined;

    if (options?.json !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(options.json);
    } else if (options?.body !== undefined) {
      body = options.body;
    }

    if (options?.extraHeaders) {
      Object.assign(headers, options.extraHeaders);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(url, {
        method,
        headers,
        body,
        signal: controller.signal,
      });
      await raiseForStatus(response);
      return response;
    } finally {
      clearTimeout(timer);
    }
  }
}

export { DEFAULT_BASE_URL, DEFAULT_TIMEOUT };
