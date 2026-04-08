/**
 * pdftables-io — Official JavaScript/TypeScript SDK for the pdftables.io API.
 *
 * @example
 * ```ts
 * import { PDFTablesClient } from "pdftables-io";
 *
 * const client = new PDFTablesClient({ apiKey: "your-api-key" });
 * const upload = await client.upload("invoice.pdf");
 * const job = await client.createJob(upload.upload_id);
 * const result = await client.waitForJob(job.id);
 * const csv = await client.downloadJobCsv(result.id);
 * ```
 *
 * @packageDocumentation
 */

// Client
export { PDFTablesClient } from "./client.js";

// Types
export type {
  PDFTablesClientOptions,
  FileUpload,
  UploadResponse,
  OcrJob,
  ExtractionJob,
  ExtractedTable,
  ExportStructure,
  DatevExportJob,
  JobStatus,
  ExtractionMode,
  DownloadFormat,
} from "./types.js";

// Errors
export {
  PDFTablesError,
  AuthenticationError,
  ValidationError,
  NotFoundError,
  PaymentRequiredError,
  RateLimitError,
  ConflictError,
  ServerError,
} from "./errors.js";

// Version
export { VERSION } from "./version.js";
