/**
 * LandArchive BD / LRgetBD Pro — Cadastral & Queue Data Types
 * Strict type definitions for multi-transport land record ingestion,
 * mathematical binary validation, and forensic audits.
 */

export type SurveyType = 'CS' | 'SA' | 'RS' | 'BRS' | 'BS' | 'City Survey' | 'Pettic';

export type EndpointType = 
  | 'KHATIAN_SEARCH'
  | 'PLOT_MAP'
  | 'MOUZA_MAP'
  | 'MUTATION_CASE'
  | 'PORCHA_DOWNLOAD'
  | 'INDEX_DIRECTORY';

export type TransportMode =
  | 'CAPACITOR_NATIVE_HTTP'
  | 'SERVER_EXPRESS_RELAY'
  | 'TERMUX_LOCAL_PROXY'
  | 'CLOUDFLARE_WORKER'
  | 'SCRAPFLY_RESIDENTIAL';

export type TaskStatus =
  | 'IDLE'
  | 'QUEUED'
  | 'FETCHING'
  | 'VERIFYING'
  | 'VERIFIED_VALID'
  | 'REJECTED_TRUNCATED'
  | 'REJECTED_HTML_MASQUERADE'
  | 'REJECTED_JSON_ERROR'
  | 'REJECTED_ENCRYPTED'
  | 'REJECTED_CORRUPT'
  | 'ERROR_NETWORK'
  | 'ERROR_CORS_BLOCKED'
  | 'SKIPPED';

export interface MouzaNode {
  id: string;
  nameBn: string;
  nameEn: string;
  jlNo: string;
  upazilaId: string;
  districtId: string;
  divisionId: string;
  supportedSurveys: SurveyType[];
  totalExpectedKhatians?: number;
}

export interface CustomMouza {
  id: string;
  upazilaId: string;
  districtId: string;
  nameBn: string;
  nameEn: string;
  jlNo: string;
  createdAtIso: string;
}

export interface QueueTask {
  id: string;
  mouzaId: string;
  mouzaName: string;
  jlNo: string;
  upazila: string;
  district: string;
  surveyType: SurveyType;
  endpointType: EndpointType;
  khatianNo?: string;
  dagNo?: string;
  targetUrl: string;
  status: TaskStatus;
  retryCount: number;
  maxRetries: number;
  transportModeAttempted?: TransportMode;
  transportModeSucceeded?: TransportMode;
  httpStatusCode?: number;
  payloadByteLength?: number;
  magicBytesHex?: string;
  sha256Hash?: string;
  detectedExtension?: 'pdf' | 'html' | 'json' | 'bin';
  diagnosticReason?: string;
  createdAtIso: string;
  updatedAtIso: string;
  completedAtIso?: string;
  cohortBaselineDeviationPct?: number;
}

export interface BinaryValidationResult {
  isValidPdf: boolean;
  isHtmlPayload: boolean;
  isJsonPayload: boolean;
  isEncrypted: boolean;
  byteLength: number;
  magicBytesHex: string;
  pdfVersion?: string;
  sha256Hash: string;
  detectedMimeType: string;
  diagnosticReason: string;
}

export interface VerifiedBlobRecord {
  taskId: string;
  mouzaId: string;
  district: string;
  upazila: string;
  surveyType: SurveyType;
  endpointType: EndpointType;
  fileName: string;
  fileExtension: string;
  mimeType: string;
  byteLength: number;
  sha256Hash: string;
  magicBytesHex: string;
  blobData: ArrayBuffer | Uint8Array;
  transportMode: TransportMode;
  verifiedAt: string;
}

export interface ProxyConfig {
  id: string;
  activeMode: TransportMode;
  scrapflyApiKey?: string;
  cloudflareWorkerUrl?: string;
  termuxProxyUrl?: string;
  expressRelayUrl?: string;
  concurrencyLimit: number;
  requestTimeoutMs: number;
  rateLimitDelayMs: number;
}

export interface PortalHealth {
  isOnline: boolean;
  latencyMs: number;
  lastCheckedIso: string;
  activeTransport: TransportMode;
  corsRestricted: boolean;
  statusMessage: string;
}

export interface CohortBaselineStats {
  endpointType: EndpointType;
  surveyType: SurveyType;
  sampleCount: number;
  meanBytes: number;
  minBytes: number;
  maxBytes: number;
  stdDevBytes: number;
  updatedAtIso: string;
}
