/**
 * LRgetBD Pro — Queue Engine & Statistical Integrity Tests
 * Verifies queue state lifecycle, cohort baseline evaluation,
 * and server-side truncation anomaly detection.
 */

import { describe, expect, it } from 'vitest';
import { queueEngine } from './queueEngine';

describe('queueEngine statistical integrity', () => {
  it('identifies nominal payload sizes consistent with baseline cohort averages', () => {
    // PORCHA_DOWNLOAD baseline mean is 48,000 bytes
    const evaluation = queueEngine.evaluateCohortIntegrity('PORCHA_DOWNLOAD', 'CS', 45000);

    expect(evaluation.isSuspiciouslySmall).toBe(false);
    expect(evaluation.deviationPct).toBeGreaterThan(-30);
    expect(evaluation.reason).toBeUndefined();
  });

  it('flags server throttling or truncation when payload is drastically below historical mean', () => {
    // PORCHA_DOWNLOAD baseline mean is 48,000 bytes; 5,000 bytes is >80% below mean
    const evaluation = queueEngine.evaluateCohortIntegrity('PORCHA_DOWNLOAD', 'RS', 5000);

    expect(evaluation.isSuspiciouslySmall).toBe(true);
    expect(evaluation.deviationPct).toBeLessThan(-45);
    expect(evaluation.reason).toContain('Statistical anomaly');
    expect(evaluation.reason).toContain('Possible server throttling or silent truncation');
  });

  it('flags payloads below the absolute minimum acceptable threshold for the document type', () => {
    // MOUZA_MAP minimum acceptable is 8,192 bytes
    const evaluation = queueEngine.evaluateCohortIntegrity('MOUZA_MAP', 'SA', 1500);

    expect(evaluation.isSuspiciouslySmall).toBe(true);
  });
});
