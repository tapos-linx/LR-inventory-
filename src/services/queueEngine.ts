/**
 * LRgetBD Pro — Queue Engine & Statistical Integrity Monitor
 * Orchestrates concurrent queue task execution, rate-limiting, retry state machine,
 * and statistical cross-referencing against document cohort baselines to detect
 * server-side throttling or truncation anomalies.
 */

import {
  CohortBaselineStats,
  EndpointType,
  ProxyConfig,
  QueueTask,
  SurveyType,
  VerifiedBlobRecord,
} from '../types/land';
import { fetchFromEporchaTech } from './eporchaTechClient';
import { saveQueueTasks, saveVerifiedBlob } from './storageService';
import { logger } from '../utils/logger';

export const HISTORICAL_COHORT_BASELINES: Record<EndpointType, { mean: number; stdDev: number; minAcceptable: number }> = {
  PORCHA_DOWNLOAD: { mean: 48000, stdDev: 14000, minAcceptable: 2048 },
  MOUZA_MAP: { mean: 350000, stdDev: 80000, minAcceptable: 8192 },
  PLOT_MAP: { mean: 180000, stdDev: 45000, minAcceptable: 4096 },
  KHATIAN_SEARCH: { mean: 12000, stdDev: 4000, minAcceptable: 1024 },
  MUTATION_CASE: { mean: 24000, stdDev: 8000, minAcceptable: 1024 },
  INDEX_DIRECTORY: { mean: 16000, stdDev: 5000, minAcceptable: 1024 },
};

export interface QueueProgressEvent {
  totalTasks: number;
  completedTasks: number;
  verifiedValid: number;
  rejectedOrFailed: number;
  runningTasks: number;
  activeTransport: string;
  percentComplete: number;
}

export type QueueEventListener = (event: QueueProgressEvent) => void;

class QueueEngine {
  private isRunning = false;
  private abortController: AbortController | null = null;
  private listeners: Set<QueueEventListener> = new Set();
  private cohortStatsMap: Map<string, CohortBaselineStats> = new Map();

  public subscribe(listener: QueueEventListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: QueueProgressEvent) {
    this.listeners.forEach((l) => l(event));
  }

  public getIsRunning(): boolean {
    return this.isRunning;
  }

  /**
   * Analyzes an extracted payload against historical cohort statistics to detect server throttling or truncation.
   */
  public evaluateCohortIntegrity(
    endpointType: EndpointType,
    surveyType: SurveyType,
    byteLength: number
  ): { isSuspiciouslySmall: boolean; deviationPct: number; reason?: string } {
    const baseline = HISTORICAL_COHORT_BASELINES[endpointType] || {
      mean: 25000,
      stdDev: 8000,
      minAcceptable: 1024,
    };

    const deviationPct = ((byteLength - baseline.mean) / baseline.mean) * 100;
    const isSuspiciouslySmall = byteLength < baseline.minAcceptable || deviationPct < -45;

    let reason: string | undefined;
    if (isSuspiciouslySmall) {
      reason = `Statistical anomaly: Payload size (${byteLength.toLocaleString()} bytes) is ${Math.abs(deviationPct).toFixed(1)}% below baseline average (${baseline.mean.toLocaleString()} bytes) for ${endpointType} (${surveyType}). Possible server throttling or silent truncation.`;
      logger.warn('Statistical truncation warning', {
        endpointType,
        surveyType,
        byteLength,
        baselineMean: baseline.mean,
        deviationPct,
      });
    }

    return {
      isSuspiciouslySmall,
      deviationPct: Number(deviationPct.toFixed(1)),
      reason,
    };
  }

  /**
   * Executes a single task with full lifecycle transitions and binary verification.
   */
  public async executeTask(
    task: QueueTask,
    proxyConfig: ProxyConfig,
    onBlobVerified?: (blob: VerifiedBlobRecord) => void
  ): Promise<QueueTask> {
    task.status = 'FETCHING';
    task.updatedAtIso = new Date().toISOString();

    const outcome = await fetchFromEporchaTech(task, proxyConfig);
    task.transportModeAttempted = proxyConfig.activeMode;
    task.transportModeSucceeded = outcome.ok ? outcome.transportUsed : undefined;
    task.httpStatusCode = outcome.httpStatus;
    task.completedAtIso = new Date().toISOString();

    if (outcome.ok && outcome.validationResult && outcome.verifiedBlob) {
      task.payloadByteLength = outcome.validationResult.byteLength;
      task.magicBytesHex = outcome.validationResult.magicBytesHex;
      task.sha256Hash = outcome.validationResult.sha256Hash;
      task.detectedExtension = 'pdf';

      // Statistical Integrity Check
      const cohortEval = this.evaluateCohortIntegrity(
        task.endpointType,
        task.surveyType,
        outcome.validationResult.byteLength
      );
      task.cohortBaselineDeviationPct = cohortEval.deviationPct;

      task.status = 'VERIFIED_VALID';
      task.diagnosticReason = cohortEval.reason 
        ? `${outcome.validationResult.diagnosticReason} | ${cohortEval.reason}`
        : outcome.validationResult.diagnosticReason;

      await saveVerifiedBlob(outcome.verifiedBlob);
      if (onBlobVerified) {
        onBlobVerified(outcome.verifiedBlob);
      }
    } else {
      task.payloadByteLength = outcome.rawBytes?.length || 0;
      task.magicBytesHex = outcome.validationResult?.magicBytesHex;
      task.sha256Hash = outcome.validationResult?.sha256Hash;

      if (outcome.validationResult?.isHtmlPayload) {
        task.status = 'REJECTED_HTML_MASQUERADE';
        task.detectedExtension = 'html';
      } else if (outcome.validationResult?.isJsonPayload) {
        task.status = 'REJECTED_JSON_ERROR';
        task.detectedExtension = 'json';
      } else if (outcome.validationResult?.isEncrypted) {
        task.status = 'REJECTED_ENCRYPTED';
        task.detectedExtension = 'pdf';
      } else if (outcome.rawBytes && outcome.rawBytes.length < 1024) {
        task.status = 'REJECTED_TRUNCATED';
        task.detectedExtension = 'bin';
      } else if (outcome.errorMessage?.includes('CORS')) {
        task.status = 'ERROR_CORS_BLOCKED';
      } else {
        task.status = 'ERROR_NETWORK';
      }

      task.diagnosticReason = outcome.errorMessage || 'Unknown transport extraction failure.';
    }

    return task;
  }

  /**
   * Runs the batch queue with concurrency controls and rate limiting.
   */
  public async startQueue(
    tasks: QueueTask[],
    proxyConfig: ProxyConfig,
    onTaskUpdated: (updatedTask: QueueTask) => void,
    onBlobVerified?: (blob: VerifiedBlobRecord) => void
  ): Promise<void> {
    if (this.isRunning) return;

    this.isRunning = true;
    this.abortController = new AbortController();

    const pendingTasks = tasks.filter(
      (t) => t.status === 'QUEUED' || t.status === 'ERROR_NETWORK' || t.status === 'ERROR_CORS_BLOCKED'
    );

    const concurrency = Math.max(1, Math.min(proxyConfig.concurrencyLimit || 3, 6));
    let index = 0;
    let runningCount = 0;

    const updateTelemetry = () => {
      const verifiedValid = tasks.filter((t) => t.status === 'VERIFIED_VALID').length;
      const failed = tasks.filter(
        (t) =>
          t.status.startsWith('REJECTED_') ||
          t.status === 'ERROR_NETWORK' ||
          t.status === 'ERROR_CORS_BLOCKED'
      ).length;
      const completed = verifiedValid + failed;

      this.emit({
        totalTasks: tasks.length,
        completedTasks: completed,
        verifiedValid,
        rejectedOrFailed: failed,
        runningTasks: runningCount,
        activeTransport: proxyConfig.activeMode,
        percentComplete: tasks.length > 0 ? Math.round((completed / tasks.length) * 100) : 0,
      });
    };

    updateTelemetry();

    const worker = async () => {
      while (index < pendingTasks.length && this.isRunning) {
        const task = pendingTasks[index++];
        runningCount++;
        updateTelemetry();

        try {
          const updated = await this.executeTask(task, proxyConfig, onBlobVerified);
          onTaskUpdated(updated);
          await saveQueueTasks([updated]);
        } catch (err: any) {
          task.status = 'ERROR_NETWORK';
          task.diagnosticReason = `Worker exception: ${err?.message || 'Unknown'}`;
          onTaskUpdated(task);
        } finally {
          runningCount--;
          updateTelemetry();
        }

        // Polite cadastral rate limiting
        if (proxyConfig.rateLimitDelayMs > 0 && this.isRunning) {
          await new Promise((r) => setTimeout(r, proxyConfig.rateLimitDelayMs));
        }
      }
    };

    const pool = Array.from({ length: concurrency }).map(() => worker());
    await Promise.all(pool);

    this.isRunning = false;
    updateTelemetry();
  }

  public stopQueue(): void {
    this.isRunning = false;
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    logger.info('Queue execution stopped by user');
  }
}

export const queueEngine = new QueueEngine();
