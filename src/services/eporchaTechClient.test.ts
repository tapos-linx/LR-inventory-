/**
 * LRgetBD Pro — Transport Layer Unit Tests
 * Verifies 5-layer transport resolution, Capacitor native detection,
 * and URL builders.
 */

import { describe, expect, it } from 'vitest';
import {
  isCapacitorNativeRuntime,
  resolveTargetRequestUrl,
} from './eporchaTechClient';
import { ProxyConfig } from '../types/land';

const MOCK_CONFIG: ProxyConfig = {
  id: 'test',
  activeMode: 'SERVER_EXPRESS_RELAY',
  scrapflyApiKey: 'test_scrapfly_key',
  cloudflareWorkerUrl: 'https://custom-worker.workers.dev',
  termuxProxyUrl: 'http://127.0.0.1:8787/proxy',
  expressRelayUrl: '/api/eporcha-proxy',
  concurrencyLimit: 3,
  requestTimeoutMs: 25000,
  rateLimitDelayMs: 500,
};

describe('eporchaTechClient transport layer', () => {
  const targetUrl = 'https://eporcha.tech/api/v2/cadastral/porcha/download?district=brahmanbaria&jl=84';

  it('detects standard non-native web environment correctly', () => {
    expect(isCapacitorNativeRuntime()).toBe(false);
  });

  it('resolves direct URL for CAPACITOR_NATIVE_HTTP', () => {
    const url = resolveTargetRequestUrl(targetUrl, 'CAPACITOR_NATIVE_HTTP', MOCK_CONFIG);
    expect(url).toBe(targetUrl);
  });

  it('resolves Express server relay proxy URL with URI encoded target', () => {
    const url = resolveTargetRequestUrl(targetUrl, 'SERVER_EXPRESS_RELAY', MOCK_CONFIG);
    expect(url.startsWith('/api/eporcha-proxy?url=')).toBe(true);
    expect(url).toContain(encodeURIComponent(targetUrl));
  });

  it('resolves Termux local proxy URL for local development', () => {
    const url = resolveTargetRequestUrl(targetUrl, 'TERMUX_LOCAL_PROXY', MOCK_CONFIG);
    expect(url.startsWith('http://127.0.0.1:8787/proxy?url=')).toBe(true);
  });

  it('resolves Cloudflare worker URL', () => {
    const url = resolveTargetRequestUrl(targetUrl, 'CLOUDFLARE_WORKER', MOCK_CONFIG);
    expect(url.startsWith('https://custom-worker.workers.dev?url=')).toBe(true);
  });

  it('resolves Scrapfly residential proxy with API key and Bangladesh geolocation', () => {
    const url = resolveTargetRequestUrl(targetUrl, 'SCRAPFLY_RESIDENTIAL', MOCK_CONFIG);
    expect(url).toContain('https://api.scrapfly.io/scrape?key=test_scrapfly_key');
    expect(url).toContain('country=bd');
    expect(url).toContain(encodeURIComponent(targetUrl));
  });
});
