/**
 * PDFTablesClient — main SDK entry point.
 *
 * @example
 * ```ts
 * import { PDFTablesClient } from "pdftables-io";
 *
 * const client = new PDFTablesClient({ apiKey: "your-api-key" });
 * const upload = await client.upload(file);
 * const job = await client.createJob(upload.upload_id);
 * const result = await client.waitForJob(job.id);
 * ```
 */

import { readFile } from "node:fs/promises";
import { basename } from "node:path";

import { HttpTransport, DEFAULT_BASE_URL, DEFAULT_TIMEOUT } from "./http.js";
import type {
  DatevExportJob,
  DownloadFormat,
  ExportStructure,
  ExtractedTable,
  ExtractionJob,
  ExtractionMode,
  FileUpload,
  PDFTablesClientOptions,
  UploadResponse,
} from "./types.js";

/**
 * Helper: resolve a file input to `{ filename, blob }`.
 *
 * Accepts:
 * - `string` → treated as a file path (read from disk via Node fs)
 * - `Buffer` / `Uint8Array` → raw bytes
 * - `Blob` / `File` → used directly
 */
async function resolveFile(
  file: string | Buffer | Uint8Array | Blob,
  filename?: string,
): Promise<{ filename: string; blob: Blob }> {
  if (typeof file === "string") {
    const buf = await readFile(file);
    return { filename: filename ?? basename(file), blob: new Blob([buf.buffer as ArrayBuffer]) };
  }
  if (file instanceof Uint8Array || Buffer.isBuffer(file)) {
    const ab = (file as Uint8Array).buffer as ArrayBuffer;
    return { filename: filename ?? "upload.pdf", blob: new Blob([ab]) };
  }
  // Blob / File
  return {
    filename: filename ?? ("name" in file ? (file as File).name : "upload.pdf"),
    blob: file,
  };
}

/** Extract items from either a paginated `{ results: [...] }` or a plain array response. */
function extractItems<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === "object" && "results" in data) {
    return (data as { results: T[] }).results;
  }
  return data as T[];
}

export class PDFTablesClient {
  private readonly transport: HttpTransport;

  /**
   * Create a new client.
   *
   * @param options - Client configuration. `apiKey` is required unless the
   *   `PDFTABLES_API_KEY` environment variable is set.
   */
  constructor(options: PDFTablesClientOptions = {}) {
    const apiKey =
      options.apiKey ??
      (typeof process !== "undefined" ? process.env["PDFTABLES_API_KEY"] : undefined) ??
      "";

    if (!apiKey) {
      throw new Error(
        "apiKey must be provided or set via the PDFTABLES_API_KEY environment variable.",
      );
    }

    this.transport = new HttpTransport(
      apiKey,
      options.baseUrl ?? DEFAULT_BASE_URL,
      options.timeout ?? DEFAULT_TIMEOUT,
    );
  }

  // ── Upload ──────────────────────────────────────────────────────────────

  /** List all uploads belonging to the authenticated user. */
  async listUploads(): Promise<FileUpload[]> {
    const resp = await this.transport.request("GET", "/v1/upload/uploads/");
    return extractItems<FileUpload>(await resp.json());
  }

  /**
   * Upload a PDF file.
   *
   * @param file - File path (string), Buffer, Uint8Array, or Blob.
   * @param filename - Override the filename sent to the server.
   */
  async upload(
    file: string | Buffer | Uint8Array | Blob,
    filename?: string,
  ): Promise<UploadResponse> {
    const resolved = await resolveFile(file, filename);
    const form = new FormData();
    form.append("file", resolved.blob, resolved.filename);

    const resp = await this.transport.request("POST", "/v1/upload/uploads/", {
      body: form,
    });
    return (await resp.json()) as UploadResponse;
  }

  // ── Extraction Jobs ─────────────────────────────────────────────────────

  /** List all extraction jobs belonging to the authenticated user. */
  async listJobs(): Promise<ExtractionJob[]> {
    const resp = await this.transport.request("GET", "/v1/extraction/jobs/");
    return extractItems<ExtractionJob>(await resp.json());
  }

  /**
   * Create a new extraction job.
   *
   * @param uploadId - ID of the upload to process.
   * @param options.pages - Page selection (e.g. `"1,3,5-7"`). Empty = all.
   * @param options.mode - Extraction mode: `"auto"`, `"stream"`, or `"lattice"`.
   */
  async createJob(
    uploadId: number,
    options?: { pages?: string; mode?: ExtractionMode },
  ): Promise<ExtractionJob> {
    const payload: Record<string, unknown> = {
      upload_id: uploadId,
      mode: options?.mode ?? "auto",
    };
    if (options?.pages) payload["pages"] = options.pages;

    const resp = await this.transport.request("POST", "/v1/extraction/jobs/", {
      json: payload,
    });
    return (await resp.json()) as ExtractionJob;
  }

  /** Retrieve the current status of an extraction job. */
  async getJob(jobId: number): Promise<ExtractionJob> {
    const resp = await this.transport.request("GET", `/v1/extraction/jobs/${jobId}/`);
    return (await resp.json()) as ExtractionJob;
  }

  /**
   * Poll an extraction job until it completes.
   *
   * @param jobId - ID of the extraction job.
   * @param options.pollInterval - Milliseconds between polls (default: 2000).
   * @param options.timeout - Maximum milliseconds to wait (default: 300000).
   * @throws {Error} If the job does not complete within the timeout.
   */
  async waitForJob(
    jobId: number,
    options?: { pollInterval?: number; timeout?: number },
  ): Promise<ExtractionJob> {
    const interval = options?.pollInterval ?? 2_000;
    const timeout = options?.timeout ?? 300_000;
    const deadline = Date.now() + timeout;

    while (true) {
      const job = await this.getJob(jobId);
      if (job.status === "SUCCEEDED" || job.status === "FAILED") {
        return job;
      }
      if (Date.now() >= deadline) {
        throw new Error(
          `Job ${jobId} did not complete within ${timeout}ms (status: ${job.status})`,
        );
      }
      await new Promise((r) => setTimeout(r, interval));
    }
  }

  /** List all tables extracted from a job. */
  async listJobTables(jobId: number): Promise<ExtractedTable[]> {
    const resp = await this.transport.request(
      "GET",
      `/v1/extraction/jobs/${jobId}/tables/`,
    );
    return extractItems<ExtractedTable>(await resp.json());
  }

  // ── Job Downloads (ZIP) ─────────────────────────────────────────────────

  /** Download all tables from a job as a ZIP of CSV files. */
  async downloadJobCsv(jobId: number): Promise<ArrayBuffer> {
    const resp = await this.transport.request(
      "GET",
      `/v1/extraction/jobs/${jobId}/download/csv/`,
    );
    return resp.arrayBuffer();
  }

  /** Download all tables from a job as a ZIP of XLSX files. */
  async downloadJobXlsx(jobId: number): Promise<ArrayBuffer> {
    const resp = await this.transport.request(
      "GET",
      `/v1/extraction/jobs/${jobId}/download/xlsx/`,
    );
    return resp.arrayBuffer();
  }

  /** Download all tables from a job as a ZIP of JSON files. */
  async downloadJobJson(jobId: number): Promise<ArrayBuffer> {
    const resp = await this.transport.request(
      "GET",
      `/v1/extraction/jobs/${jobId}/download/json/`,
    );
    return resp.arrayBuffer();
  }

  // ── Single Table Download ───────────────────────────────────────────────

  /**
   * Download a single table in the specified format.
   *
   * @param tableId - ID of the extracted table.
   * @param options.format - `"csv"`, `"json"`, or `"xlsx"`.
   * @param options.structure - Export structure slug (`"raw"` or custom).
   */
  async downloadTable(
    tableId: number,
    options?: { format?: DownloadFormat; structure?: string },
  ): Promise<ArrayBuffer> {
    const resp = await this.transport.request("GET", `/v1/download/table/${tableId}/`, {
      params: {
        format: options?.format ?? "csv",
        structure: options?.structure ?? "raw",
      },
    });
    return resp.arrayBuffer();
  }

  /**
   * Download multiple tables as a single ZIP archive.
   *
   * @param tableIds - List of table IDs to include.
   * @param options.format - `"csv"`, `"json"`, or `"xlsx"`.
   * @param options.structure - Export structure slug.
   */
  async downloadTablesZip(
    tableIds: number[],
    options?: { format?: DownloadFormat; structure?: string },
  ): Promise<ArrayBuffer> {
    const resp = await this.transport.request("POST", "/v1/download/tables-zip/", {
      json: {
        tableIds,
        format: options?.format ?? "csv",
        structure: options?.structure ?? "raw",
      },
    });
    return resp.arrayBuffer();
  }

  // ── Export Structures ───────────────────────────────────────────────────

  /** List all export structures available to the authenticated user. */
  async listStructures(): Promise<ExportStructure[]> {
    const resp = await this.transport.request("GET", "/v1/extraction/structures/");
    return extractItems<ExportStructure>(await resp.json());
  }

  /**
   * Create a new custom export structure.
   *
   * @param data.name - Display name.
   * @param data.slug - URL-safe unique identifier.
   * @param data.fields - Target column names.
   * @param data.primaryFields - Important columns for AI mapping.
   * @param data.ordering - Sort priority in the UI.
   */
  async createStructure(data: {
    name: string;
    slug: string;
    fields?: string[];
    primaryFields?: string[];
    ordering?: number;
  }): Promise<ExportStructure> {
    const resp = await this.transport.request("POST", "/v1/extraction/structures/", {
      json: {
        name: data.name,
        slug: data.slug,
        fields: data.fields ?? [],
        primary_fields: data.primaryFields ?? [],
        ordering: data.ordering ?? 0,
      },
    });
    return (await resp.json()) as ExportStructure;
  }

  /** Get details of a specific export structure. */
  async getStructure(structureId: number): Promise<ExportStructure> {
    const resp = await this.transport.request(
      "GET",
      `/v1/extraction/structures/${structureId}/`,
    );
    return (await resp.json()) as ExportStructure;
  }

  /** Update a custom export structure. */
  async updateStructure(
    structureId: number,
    data: {
      name: string;
      slug: string;
      fields?: string[];
      primaryFields?: string[];
      ordering?: number;
    },
  ): Promise<ExportStructure> {
    const resp = await this.transport.request(
      "PUT",
      `/v1/extraction/structures/${structureId}/`,
      {
        json: {
          name: data.name,
          slug: data.slug,
          fields: data.fields ?? [],
          primary_fields: data.primaryFields ?? [],
          ordering: data.ordering ?? 0,
        },
      },
    );
    return (await resp.json()) as ExportStructure;
  }

  /** Delete a custom export structure. */
  async deleteStructure(structureId: number): Promise<void> {
    await this.transport.request(
      "DELETE",
      `/v1/extraction/structures/${structureId}/`,
    );
  }

  // ── DATEV ───────────────────────────────────────────────────────────────

  /**
   * Trigger a DATEV EXTF export for a table within a job.
   *
   * @param jobId - ID of the parent extraction job.
   * @param options.tableId - ID of the extracted table.
   * @param options.fiscalYear - Fiscal year (YYYY). Defaults to current year.
   */
  async createDatevExport(
    jobId: number,
    options: { tableId: number; fiscalYear?: number },
  ): Promise<DatevExportJob> {
    const payload: Record<string, unknown> = { table_id: options.tableId };
    if (options.fiscalYear !== undefined) {
      payload["fiscal_year"] = options.fiscalYear;
    }
    const resp = await this.transport.request(
      "POST",
      `/v1/extraction/jobs/${jobId}/datev/`,
      { json: payload },
    );
    return (await resp.json()) as DatevExportJob;
  }

  /**
   * Download a DATEV export file.
   *
   * @param jobId - ID of the parent extraction job.
   * @param datevId - ID of the DATEV export job.
   * @param options.format - `"csv"` for EXTF file, `"json"` for metadata.
   */
  async downloadDatevExport(
    jobId: number,
    datevId: number,
    options?: { format?: string },
  ): Promise<ArrayBuffer> {
    const resp = await this.transport.request(
      "GET",
      `/v1/extraction/jobs/${jobId}/datev/${datevId}/download/`,
      { params: { format: options?.format ?? "csv" } },
    );
    return resp.arrayBuffer();
  }
}
