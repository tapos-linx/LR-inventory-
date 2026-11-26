/**
 * LRgetBD Pro — useQueueEngine Hook
 * Encapsulates full queue execution state, persistence synchronization,
 * statistical metrics, and ZIP bundling.
 */

import { useCallback, useEffect, useState } from 'react';
import {
  ProxyConfig,
  QueueTask,
  VerifiedBlobRecord,
} from '../types/land';
import { queueEngine, QueueProgressEvent } from '../services/queueEngine';
import {
  clearQueueTasks,
  loadAllCustomMouzas,
  loadAllQueueTasks,
  loadAllVerifiedBlobs,
  loadProxyConfig,
  saveProxyConfig as persistProxyConfig,
  saveQueueTasks,
} from '../services/storageService';
import {
  generateForensicArchiveBundle,
  triggerBlobDownload,
} from '../services/downloadAndZipService';
import { logger } from '../utils/logger';

export function useQueueEngine() {
  const [tasks, setTasks] = useState<QueueTask[]>([]);
  const [verifiedBlobs, setVerifiedBlobs] = useState<VerifiedBlobRecord[]>([]);
  const [proxyConfig, setProxyConfig] = useState<ProxyConfig>(() => ({
    id: 'default',
    activeMode: 'SERVER_EXPRESS_RELAY',
    concurrencyLimit: 3,
    requestTimeoutMs: 25000,
    rateLimitDelayMs: 600,
  }));
  const [isQueueRunning, setIsQueueRunning] = useState(false);
  const [progressEvent, setProgressEvent] = useState<QueueProgressEvent | null>(null);
  const [isBundlingZip, setIsBundlingZip] = useState(false);
  const [zipProgressText, setZipProgressText] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Initialize from IndexedDB
  useEffect(() => {
    let isMounted = true;
    async function init() {
      try {
        const [loadedTasks, loadedBlobs, loadedConfig] = await Promise.all([
          loadAllQueueTasks(),
          loadAllVerifiedBlobs(),
          loadProxyConfig(),
        ]);
        if (isMounted) {
          setTasks(loadedTasks);
          setVerifiedBlobs(loadedBlobs);
          setProxyConfig(loadedConfig);
        }
      } catch (err: any) {
        logger.error('Failed to initialize storage data', { error: err?.message });
      }
    }
    init();
    return () => {
      isMounted = false;
    };
  }, []);

  // Listen to queue engine progress telemetry
  useEffect(() => {
    const unsubscribe = queueEngine.subscribe((event) => {
      setProgressEvent(event);
      setIsQueueRunning(queueEngine.getIsRunning());
    });
    return unsubscribe;
  }, []);

  const handleUpdateProxyConfig = useCallback(async (newConfig: ProxyConfig) => {
    setProxyConfig(newConfig);
    await persistProxyConfig(newConfig);
  }, []);

  const handleTaskUpdated = useCallback((updated: QueueTask) => {
    setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
  }, []);

  const handleBlobVerified = useCallback((blob: VerifiedBlobRecord) => {
    setVerifiedBlobs((prev) => {
      const idx = prev.findIndex((b) => b.taskId === blob.taskId);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = blob;
        return copy;
      }
      return [...prev, blob];
    });
  }, []);

  const handleStartQueue = useCallback(async () => {
    setIsQueueRunning(true);
    try {
      await queueEngine.startQueue(
        tasks,
        proxyConfig,
        handleTaskUpdated,
        handleBlobVerified
      );
    } finally {
      setIsQueueRunning(false);
    }
  }, [tasks, proxyConfig, handleTaskUpdated, handleBlobVerified]);

  const handleStopQueue = useCallback(() => {
    queueEngine.stopQueue();
    setIsQueueRunning(false);
  }, []);

  const handleRunSingleTask = useCallback(
    async (task: QueueTask) => {
      const updated = await queueEngine.executeTask(task, proxyConfig, handleBlobVerified);
      handleTaskUpdated(updated);
      await saveQueueTasks([updated]);
    },
    [proxyConfig, handleBlobVerified, handleTaskUpdated]
  );

  const handleRetryFailed = useCallback(() => {
    const updated = tasks.map((t) => {
      if (
        t.status.startsWith('REJECTED_') ||
        t.status === 'ERROR_NETWORK' ||
        t.status === 'ERROR_CORS_BLOCKED'
      ) {
        return {
          ...t,
          status: 'QUEUED' as const,
          retryCount: t.retryCount + 1,
        };
      }
      return t;
    });
    setTasks(updated);
    void saveQueueTasks(updated);
  }, [tasks]);

  const handleClearAllTasks = useCallback(async () => {
    handleStopQueue();
    setTasks([]);
    await clearQueueTasks();
    setStatusMessage('Queue successfully cleared.');
  }, [handleStopQueue]);

  const handleBundleZip = useCallback(async () => {
    if (isBundlingZip) return;
    setIsBundlingZip(true);
    setZipProgressText('Compiling authentic forensic archive...');
    try {
      const result = await generateForensicArchiveBundle(
        tasks,
        verifiedBlobs,
        (pct, msg) => setZipProgressText(`${msg} (${pct}%)`)
      );
      triggerBlobDownload(result.zipBlob, result.fileName);
      setStatusMessage(`Archived ${result.totalFilesIncluded} files into ${result.fileName}`);
    } catch (err: any) {
      logger.error('ZIP generation failed', { error: err?.message });
      setStatusMessage(`Error bundling ZIP: ${err?.message || 'Unknown'}`);
    } finally {
      setIsBundlingZip(false);
      setZipProgressText(null);
    }
  }, [isBundlingZip, tasks, verifiedBlobs]);

  return {
    tasks,
    setTasks,
    verifiedBlobs,
    proxyConfig,
    setProxyConfig: handleUpdateProxyConfig,
    isQueueRunning,
    progressEvent,
    isBundlingZip,
    zipProgressText,
    statusMessage,
    setStatusMessage,
    handleStartQueue,
    handleStopQueue,
    handleRunSingleTask,
    handleRetryFailed,
    handleClearAllTasks,
    handleBundleZip,
  };
}
