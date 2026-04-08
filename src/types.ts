/**
 * TypeScript interfaces for all pdftables.io API response shapes.
 */

// ── Upload ──────────────────────────────────────────────────────────────────

export interface FileUpload {
  id: number;
  original_filename: string;
  size: number;
  page_count: number;
  s3_storage_path: string;
  created_at: string;
}

export interface UploadResponse {
  upload_id: number;
  file: FileUpload;
}

// ── Extraction ──────────────────────────────────────────────────────────────

export interface OcrJob {
  id: number;
  engine: string;
  job_id: string;
  status: string;
  started_at: string | null;
  finished_at: string | null;
  page_count: number | null;
  cost_estimate: number | null;
}

export type JobStatus = "PENDING" | "RUNNING" | "SUCCEEDED" | "FAILED";
export type ExtractionMode = "auto" | "stream" | "lattice";

export interface ExtractionJob {
  id: number;
  upload_id: number;
  status: JobStatus;
  mode: ExtractionMode;
  pages: string;
  normalized_pages: string;
  tables_found: number;
  error_code: string;
  error_message: string;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  runtime_ms: number | null;
  ocr_jobs: OcrJob[];
}

export interface ExtractedTable {
  id: number;
  page: number;
  rows: number;
  cols: number;
  bbox: string;
  accuracy: number | null;
  engine: string;
  csv_path: string;
  json_path: string;
  xlsx_path: string;
  raw_json_path: string | null;
  created_at: string;
}

// ── Export Structures ────────────────────────────────────────────────────────

export interface ExportStructure {
  id: number;
  name: string;
  slug: string;
  is_global: boolean;
  fields: string[];
  primary_fields: string[];
  ordering: number;
  created_at: string;
}

// ── DATEV ────────────────────────────────────────────────────────────────────

export interface DatevExportJob {
  id: number;
  table: number;
  fiscal_year: number | null;
  status: string;
  column_mapping: Record<string, unknown>;
  error_message: string;
  download_url: string | null;
  created_at: string;
  finished_at: string | null;
}

// ── Client Options ──────────────────────────────────────────────────────────

export interface PDFTablesClientOptions {
  /** Your `X-API-Key` token. Falls back to `PDFTABLES_API_KEY` env var. */
  apiKey?: string;
  /** API base URL. Defaults to `https://api.pdftables.io`. */
  baseUrl?: string;
  /** Request timeout in milliseconds. Defaults to `120000` (2 minutes). */
  timeout?: number;
}

export type DownloadFormat = "csv" | "json" | "xlsx";
