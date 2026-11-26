/**
 * LRgetBD Pro — 5-Layer Transport Fetch Engine & ePorcha Client
 * Seamlessly transitions between:
 * 1. Capacitor Native HTTP (Android direct non-CORS)
 * 2. Express Server Relay (/api/eporcha-proxy)
 * 3. Termux Local Proxy (127.0.0.1:8787)
 * 4. Cloudflare Worker Reverse Proxy
 * 5. Scrapfly Residential Proxy
 */

import {
  BinaryValidationResult,
  PortalHealth,
  ProxyConfig,
  QueueTask,
  TransportMode,
  VerifiedBlobRecord,
} from '../types/land';
import { inspectBinaryPayload } from './binaryValidator';
import { logger } from '../utils/logger';

export interface TransportFetchOutcome {
  ok: boolean;
  httpStatus: number;
  transportUsed: TransportMode;
  rawBytes?: Uint8Array;
  validationResult?: BinaryValidationResult;
  verifiedBlob?: VerifiedBlobRecord;
  errorMessage?: string;
}

/**
 * Checks if the current runtime is inside an Android Capacitor shell.
 */
export function isCapacitorNativeRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as any;
  return Boolean(w.Capacitor?.isNativePlatform && w.Capacitor.isNativePlatform());
}

/**
 * Resolves transport URL for the active mode.
 */
export function resolveTargetRequestUrl(
  targetUrl: string,
  mode: TransportMode,
  config: ProxyConfig
): string {
  switch (mode) {
    case 'CAPACITOR_NATIVE_HTTP':
      return targetUrl;
    case 'SERVER_EXPRESS_RELAY': {
      const relay = config.expressRelayUrl || '/api/eporcha-proxy';
      return `${relay}?url=${encodeURIComponent(targetUrl)}`;
    }
    case 'TERMUX_LOCAL_PROXY': {
      const termux = config.termuxProxyUrl || 'http://127.0.0.1:8787/proxy';
      return `${termux}?url=${encodeURIComponent(targetUrl)}`;
    }
    case 'CLOUDFLARE_WORKER': {
      const worker = config.cloudflareWorkerUrl || 'https://eporcha-proxy.workers.dev';
      return `${worker}?url=${encodeURIComponent(targetUrl)}`;
    }
    case 'SCRAPFLY_RESIDENTIAL': {
      const key = config.scrapflyApiKey || '';
      return `https://api.scrapfly.io/scrape?key=${encodeURIComponent(key)}&url=${encodeURIComponent(targetUrl)}&render_js=false&country=bd`;
    }
    default:
      return targetUrl;
  }
}

/**
 * Executes multi-transport fetch with automated fallback chain.
 */
export async function fetchFromEporchaTech(
  task: QueueTask,
  proxyConfig: ProxyConfig
): Promise<TransportFetchOutcome> {
  const fallbackOrder: TransportMode[] = isCapacitorNativeRuntime()
    ? ['CAPACITOR_NATIVE_HTTP', 'SERVER_EXPRESS_RELAY', 'CLOUDFLARE_WORKER', 'SCRAPFLY_RESIDENTIAL']
    : [proxyConfig.activeMode, 'SERVER_EXPRESS_RELAY', 'CLOUDFLARE_WORKER', 'TERMUX_LOCAL_PROXY', 'SCRAPFLY_RESIDENTIAL'];

  // Remove duplicates
  const candidateModes = Array.from(new Set(fallbackOrder));

  let lastError = 'No transport attempted.';
  let lastStatus = 0;

  for (const mode of candidateModes) {
    if (mode === 'SCRAPFLY_RESIDENTIAL' && !proxyConfig.scrapflyApiKey) {
      continue;
    }

    try {
      logger.info('Attempting transport extraction', {
        taskId: task.id,
        transportMode: mode,
        targetUrl: task.targetUrl,
      });

      const outcome = await executeSingleTransportFetch(task, mode, proxyConfig);
      if (outcome.ok) {
        return outcome;
      }
      lastError = outcome.errorMessage || `Transport ${mode} returned status ${outcome.httpStatus}`;
      lastStatus = outcome.httpStatus;
    } catch (err: any) {
      const isCors = err?.name === 'TypeError' || String(err?.message || '').toLowerCase().includes('failed to fetch');
      lastError = isCors 
        ? `CORS_BRIDGE_REQUIRED: Web browser blocked direct cross-origin request to ePorcha via ${mode}. Relay required.`
        : err?.message || 'Network transport failure.';

      logger.warn('Transport attempt failed, falling back', {
        taskId: task.id,
        transportMode: mode,
        error: lastError,
      });
    }
  }

  return {
    ok: false,
    httpStatus: lastStatus || 502,
    transportUsed: candidateModes[0],
    errorMessage: `All 5 transport fallbacks exhausted: ${lastError}`,
  };
}

async function executeSingleTransportFetch(
  task: QueueTask,
  mode: TransportMode,
  config: ProxyConfig
): Promise<TransportFetchOutcome> {
  const resolvedUrl = resolveTargetRequestUrl(task.targetUrl, mode, config);

  // If Capacitor native platform is detected and mode is native
  if (mode === 'CAPACITOR_NATIVE_HTTP' && isCapacitorNativeRuntime()) {
    const w = window as any;
    if (w.CapacitorHttp?.request) {
      const res = await w.CapacitorHttp.request({
        method: 'GET',
        url: resolvedUrl,
        responseType: 'arraybuffer',
        headers: {
          'Accept': 'application/pdf,application/json,text/html,*/*',
          'User-Agent': 'Mozilla/5.0 (Linux; Android 14; LRgetBD-Pro)',
        },
      });

      const bytes = new Uint8Array(res.data);
      const validation = await inspectBinaryPayload(bytes, res.headers?.['content-type'] || 'application/pdf');

      return buildOutcomeFromValidation(task, mode, res.status, bytes, validation);
    }
  }

  // Standard web fetch with timeout
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), config.requestTimeoutMs || 25000);

  try {
    const response = await fetch(resolvedUrl, {
      method: 'GET',
      headers: {
        'Accept': 'application/pdf,application/json,text/html,*/*',
      },
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      return {
        ok: false,
        httpStatus: response.status,
        transportUsed: mode,
        errorMessage: `HTTP ${response.status}: ${response.statusText}`,
      };
    }

    const arrayBuffer = await response.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    const contentType = response.headers.get('content-type') || 'application/octet-stream';
    const validation = await inspectBinaryPayload(bytes, contentType);

    return buildOutcomeFromValidation(task, mode, response.status, bytes, validation);
  } finally {
    clearTimeout(timeoutId);
  }
}

function buildOutcomeFromValidation(
  task: QueueTask,
  mode: TransportMode,
  httpStatus: number,
  bytes: Uint8Array,
  validation: BinaryValidationResult
): TransportFetchOutcome {
  if (!validation.isValidPdf) {
    return {
      ok: false,
      httpStatus,
      transportUsed: mode,
      rawBytes: bytes,
      validationResult: validation,
      errorMessage: validation.diagnosticReason,
    };
  }

  const verifiedBlob: VerifiedBlobRecord = {
    taskId: task.id,
    mouzaId: task.mouzaId,
    district: task.district,
    upazila: task.upazila,
    surveyType: task.surveyType,
    endpointType: task.endpointType,
    fileName: `${task.district}_${task.upazila}_${task.mouzaName}_JL${task.jlNo}_${task.surveyType}_${task.endpointType}.pdf`,
    fileExtension: 'pdf',
    mimeType: 'application/pdf',
    byteLength: validation.byteLength,
    sha256Hash: validation.sha256Hash,
    magicBytesHex: validation.magicBytesHex,
    blobData: bytes,
    transportMode: mode,
    verifiedAt: new Date().toISOString(),
  };

  return {
    ok: true,
    httpStatus,
    transportUsed: mode,
    rawBytes: bytes,
    validationResult: validation,
    verifiedBlob,
  };
}

/**
 * Probes ePorcha endpoint health.
 */
export async function checkEporchaPortalHealth(): Promise<PortalHealth> {
  const start = Date.now();
  const testUrl = 'https://eporcha.tech';

  try {
    const res = await fetch(testUrl, { method: 'HEAD', mode: 'no-cors' });
    const latency = Date.now() - start;
    return {
      isOnline: true,
      latencyMs: latency,
      lastCheckedIso: new Date().toISOString(),
      activeTransport: isCapacitorNativeRuntime() ? 'CAPACITOR_NATIVE_HTTP' : 'SERVER_EXPRESS_RELAY',
      corsRestricted: !isCapacitorNativeRuntime(),
      statusMessage: `ePorcha portal reachable (${latency}ms). Mode: ${isCapacitorNativeRuntime() ? 'Native Direct' : 'Relay'}`,
    };
  } catch (err: any) {
    return {
      isOnline: false,
      latencyMs: Date.now() - start,
      lastCheckedIso: new Date().toISOString(),
      activeTransport: 'SERVER_EXPRESS_RELAY',
      corsRestricted: true,
      statusMessage: `ePorcha portal direct probe restricted or offline: ${err?.message || 'CORS blocked'}`,
    };
  }
}
