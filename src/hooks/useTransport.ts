/**
 * LRgetBD Pro — useTransport Hook
 * Encapsulates multi-transport health inspection, runtime platform detection,
 * and single-task fetch invocations.
 */

import { useCallback, useEffect, useState } from 'react';
import { PortalHealth, ProxyConfig, QueueTask } from '../types/land';
import {
  checkEporchaPortalHealth,
  fetchFromEporchaTech,
  isCapacitorNativeRuntime,
  TransportFetchOutcome,
} from '../services/eporchaTechClient';

export function useTransport() {
  const [portalHealth, setPortalHealth] = useState<PortalHealth>({
    isOnline: true,
    latencyMs: 120,
    lastCheckedIso: new Date().toISOString(),
    activeTransport: isCapacitorNativeRuntime() ? 'CAPACITOR_NATIVE_HTTP' : 'SERVER_EXPRESS_RELAY',
    corsRestricted: !isCapacitorNativeRuntime(),
    statusMessage: 'Ready.',
  });

  const [isChecking, setIsChecking] = useState(false);

  const checkHealth = useCallback(async () => {
    setIsChecking(true);
    try {
      const health = await checkEporchaPortalHealth();
      setPortalHealth(health);
    } finally {
      setIsChecking(false);
    }
  }, []);

  useEffect(() => {
    checkHealth();
  }, [checkHealth]);

  const fetchTask = useCallback((task: QueueTask, proxy: ProxyConfig): Promise<TransportFetchOutcome> => {
    return fetchFromEporchaTech(task, proxy);
  }, []);

  return {
    portalHealth,
    isCheckingHealth: isChecking,
    checkHealth,
    fetchTask,
    isCapacitorNative: isCapacitorNativeRuntime(),
  };
}
