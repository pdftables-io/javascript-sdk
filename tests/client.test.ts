import { describe, it, expect, vi, beforeEach } from "vitest";
import { PDFTablesClient } from "../src/client.js";
import {
  AuthenticationError,
  ConflictError,
  NotFoundError,
  PaymentRequiredError,
  RateLimitError,
  ServerError,
  ValidationError,
} from "../src/errors.js";

const API_KEY = "test-key-12345";
const BASE = "https://api.pdftables.io";

// ── Helpers ─────────────────────────────────────────────────────────────────

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function binaryResponse(data: string, status = 200): Response {
  return new Response(data, {
    status,
    headers: { "Content-Type": "application/octet-stream" },
  });
}

function emptyResponse(status = 204): Response {
  return new Response(null, { status });
}

// ── Setup ───────────────────────────────────────────────────────────────────

let client: PDFTablesClient;
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  client = new PDFTablesClient({ apiKey: API_KEY });
});

// ── Upload ──────────────────────────────────────────────────────────────────

describe("listUploads", () => {
  it("returns a list of uploads", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse([
        {
          id: 1,
          original_filename: "test.pdf",
          size: 1024,
          page_count: 2,
          s3_storage_path: "uploads/test.pdf",
          created_at: "2026-01-15T10:00:00Z",
        },
      ]),
    );
    const uploads = await client.listUploads();
    expect(uploads).toHaveLength(1);
    expect(uploads[0]!.original_filename).toBe("test.pdf");
    expect(fetchMock).toHaveBeenCalledWith(
      `${BASE}/v1/upload/uploads/`,
      expect.objectContaining({ method: "GET" }),
    );
  });
});

describe("upload", () => {
  it("uploads a buffer", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        upload_id: 42,
        file: {
          id: 42,
          original_filename: "invoice.pdf",
          size: 2048,
          page_count: 3,
          s3_storage_path: "uploads/invoice.pdf",
          created_at: "2026-01-15T10:00:00Z",
        },
      }, 201),
    );
    const resp = await client.upload(Buffer.from("%PDF-fake"), "invoice.pdf");
    expect(resp.upload_id).toBe(42);
    expect(resp.file.page_count).toBe(3);
  });
});

// ── Extraction Jobs ─────────────────────────────────────────────────────────

describe("createJob", () => {
  it("creates a job", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        id: 10,
        upload_id: 42,
        status: "PENDING",
        mode: "auto",
        pages: "",
        normalized_pages: "",
        tables_found: 0,
        error_code: "",
        error_message: "",
        created_at: "2026-01-15T10:00:00Z",
        started_at: null,
        finished_at: null,
        runtime_ms: null,
        ocr_jobs: [],
      }, 201),
    );
    const job = await client.createJob(42);
    expect(job.id).toBe(10);
    expect(job.status).toBe("PENDING");
  });
});

describe("getJob", () => {
  it("returns job details", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        id: 10,
        upload_id: 42,
        status: "SUCCEEDED",
        mode: "auto",
        pages: "",
        normalized_pages: "1,2",
        tables_found: 2,
        error_code: "",
        error_message: "",
        created_at: "2026-01-15T10:00:00Z",
        started_at: "2026-01-15T10:00:01Z",
        finished_at: "2026-01-15T10:00:05Z",
        runtime_ms: 4000,
        ocr_jobs: [],
      }),
    );
    const job = await client.getJob(10);
    expect(job.status).toBe("SUCCEEDED");
    expect(job.tables_found).toBe(2);
  });
});

describe("waitForJob", () => {
  it("polls until complete", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          id: 10, upload_id: 42, status: "RUNNING", mode: "auto",
          pages: "", normalized_pages: "", tables_found: 0,
          error_code: "", error_message: "",
          created_at: "2026-01-15T10:00:00Z", started_at: null,
          finished_at: null, runtime_ms: null, ocr_jobs: [],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          id: 10, upload_id: 42, status: "SUCCEEDED", mode: "auto",
          pages: "", normalized_pages: "1", tables_found: 1,
          error_code: "", error_message: "",
          created_at: "2026-01-15T10:00:00Z", started_at: "2026-01-15T10:00:01Z",
          finished_at: "2026-01-15T10:00:03Z", runtime_ms: 2000, ocr_jobs: [],
        }),
      );
    const job = await client.waitForJob(10, { pollInterval: 10, timeout: 5000 });
    expect(job.status).toBe("SUCCEEDED");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("throws on timeout", async () => {
    const runningJob = {
      id: 10, upload_id: 42, status: "RUNNING", mode: "auto",
      pages: "", normalized_pages: "", tables_found: 0,
      error_code: "", error_message: "",
      created_at: "2026-01-15T10:00:00Z", started_at: null,
      finished_at: null, runtime_ms: null, ocr_jobs: [],
    };
    fetchMock.mockImplementation(() =>
      Promise.resolve(jsonResponse(runningJob)),
    );
    await expect(
      client.waitForJob(10, { pollInterval: 10, timeout: 50 }),
    ).rejects.toThrow("did not complete");
  });
});

describe("listJobTables", () => {
  it("returns extracted tables", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse([
        {
          id: 100, page: 1, rows: 5, cols: 3, bbox: "",
          accuracy: 0.9, engine: "camelot",
          csv_path: "t/100.csv", json_path: "t/100.json",
          xlsx_path: "t/100.xlsx", raw_json_path: "t/100_raw.json",
          created_at: "2026-01-15T10:00:00Z",
        },
      ]),
    );
    const tables = await client.listJobTables(10);
    expect(tables).toHaveLength(1);
    expect(tables[0]!.rows).toBe(5);
  });
});

// ── Downloads ───────────────────────────────────────────────────────────────

describe("downloads", () => {
  it("downloadJobCsv returns binary", async () => {
    fetchMock.mockResolvedValueOnce(binaryResponse("PK_ZIP_DATA"));
    const data = await client.downloadJobCsv(10);
    expect(data.byteLength).toBeGreaterThan(0);
  });

  it("downloadTable passes format and structure", async () => {
    fetchMock.mockResolvedValueOnce(binaryResponse("col1,col2\na,b"));
    await client.downloadTable(100, { format: "csv", structure: "datev" });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("format=csv"),
      expect.anything(),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("structure=datev"),
      expect.anything(),
    );
  });

  it("downloadTablesZip sends POST", async () => {
    fetchMock.mockResolvedValueOnce(binaryResponse("PK_ZIP"));
    await client.downloadTablesZip([100, 101], { format: "xlsx" });
    expect(fetchMock).toHaveBeenCalledWith(
      `${BASE}/v1/download/tables-zip/`,
      expect.objectContaining({ method: "POST" }),
    );
  });
});

// ── Structures ──────────────────────────────────────────────────────────────

describe("structures", () => {
  it("listStructures returns list", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse([
        {
          id: 1, name: "DATEV", slug: "datev", is_global: true,
          fields: [], primary_fields: [], ordering: 0,
          created_at: "2026-01-15T10:00:00Z",
        },
      ]),
    );
    const structs = await client.listStructures();
    expect(structs).toHaveLength(1);
    expect(structs[0]!.slug).toBe("datev");
  });

  it("createStructure sends correct payload", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        id: 5, name: "Custom", slug: "custom", is_global: false,
        fields: ["A", "B"], primary_fields: ["A"], ordering: 0,
        created_at: "2026-01-15T10:00:00Z",
      }, 201),
    );
    const s = await client.createStructure({
      name: "Custom",
      slug: "custom",
      fields: ["A", "B"],
    });
    expect(s.slug).toBe("custom");
    expect(s.is_global).toBe(false);
  });

  it("deleteStructure calls DELETE", async () => {
    fetchMock.mockResolvedValueOnce(emptyResponse());
    await client.deleteStructure(5);
    expect(fetchMock).toHaveBeenCalledWith(
      `${BASE}/v1/extraction/structures/5/`,
      expect.objectContaining({ method: "DELETE" }),
    );
  });
});

// ── DATEV ───────────────────────────────────────────────────────────────────

describe("datev", () => {
  it("createDatevExport returns export job", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        id: 7, table: 100, fiscal_year: 2026, status: "SUCCEEDED",
        column_mapping: { "0": "Umsatz" }, error_message: "",
        download_url: null,
        created_at: "2026-01-15T10:00:00Z", finished_at: "2026-01-15T10:00:05Z",
      }, 201),
    );
    const dj = await client.createDatevExport(10, { tableId: 100, fiscalYear: 2026 });
    expect(dj.id).toBe(7);
    expect(dj.status).toBe("SUCCEEDED");
  });

  it("downloadDatevExport returns binary", async () => {
    fetchMock.mockResolvedValueOnce(binaryResponse("EXTF_CSV_DATA"));
    const data = await client.downloadDatevExport(10, 7);
    expect(data.byteLength).toBeGreaterThan(0);
  });
});

// ── Error Mapping ───────────────────────────────────────────────────────────

describe("error mapping", () => {
  const cases: [number, new (...args: any[]) => Error][] = [
    [401, AuthenticationError],
    [403, AuthenticationError],
    [400, ValidationError],
    [402, PaymentRequiredError],
    [404, NotFoundError],
    [429, RateLimitError],
    [409, ConflictError],
    [500, ServerError],
    [502, ServerError],
  ];

  it.each(cases)("HTTP %i → %s", async (status, ErrorClass) => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ code: "TEST", detail: "fail" }, status),
    );
    await expect(client.listUploads()).rejects.toThrow(ErrorClass);
  });
});

// ── Client Init ─────────────────────────────────────────────────────────────

describe("client init", () => {
  it("throws if no API key provided", () => {
    delete process.env["PDFTABLES_API_KEY"];
    expect(() => new PDFTablesClient()).toThrow("apiKey must be provided");
  });

  it("reads from env var", () => {
    process.env["PDFTABLES_API_KEY"] = "env-key";
    const c = new PDFTablesClient();
    expect(c).toBeInstanceOf(PDFTablesClient);
    delete process.env["PDFTABLES_API_KEY"];
  });
});

// ── X-API-Key Header ────────────────────────────────────────────────────────

describe("headers", () => {
  it("sends X-API-Key header", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([]));
    await client.listUploads();
    const callArgs = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = callArgs[1].headers as Record<string, string>;
    expect(headers["X-API-Key"]).toBe(API_KEY);
  });
});
