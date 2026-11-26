/**
 * LRgetBD Pro — Binary Validator Unit Tests
 * Verifies mathematical %PDF- magic-byte validation, minimum length gate,
 * HTML/JSON masquerading rejection, encryption inspection, and SHA-256 hashing.
 */

import { describe, expect, it } from 'vitest';
import {
  inspectBinaryPayload,
  MIN_VALID_PDF_BYTES,
  PDF_MAGIC_BYTES,
} from './binaryValidator';

describe('binaryValidator', () => {
  it('rejects payloads under the minimum 1,024-byte gate', async () => {
    const tinyBuffer = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2D, 0x31, 0x2E, 0x34]); // 8 bytes
    const result = await inspectBinaryPayload(tinyBuffer);

    expect(result.isValidPdf).toBe(false);
    expect(result.byteLength).toBe(8);
    expect(result.diagnosticReason).toContain('Under minimum 1,024-byte gate');
  });

  it('rejects HTML masquerading as land record binary (e.g. 403 Forbidden / Captcha)', async () => {
    const htmlString = '<!DOCTYPE html><html><head><title>403 Forbidden</title></head><body><h1>Access Denied by Cloudflare</h1></body></html>' + ' '.repeat(1000);
    const htmlBuffer = new TextEncoder().encode(htmlString);

    const result = await inspectBinaryPayload(htmlBuffer);

    expect(result.isValidPdf).toBe(false);
    expect(result.isHtmlPayload).toBe(true);
    expect(result.diagnosticReason).toContain('HTML error/captcha page');
  });

  it('rejects JSON API error responses', async () => {
    const jsonString = JSON.stringify({
      error: 'RateLimitExceeded',
      status: 429,
      message: 'Too many requests from this IP address',
    }) + ' '.repeat(1000);
    const jsonBuffer = new TextEncoder().encode(jsonString);

    const result = await inspectBinaryPayload(jsonBuffer);

    expect(result.isValidPdf).toBe(false);
    expect(result.isJsonPayload).toBe(true);
    expect(result.diagnosticReason).toContain('JSON API error');
  });

  it('detects and rejects password-protected or encrypted PDFs (/Encrypt dictionary)', async () => {
    // Generate valid %PDF- header with /Encrypt dictionary
    const pdfHeader = '%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R /Encrypt 5 0 R >>\nendobj\n';
    const padding = '0'.repeat(1200);
    const encryptedPdf = new TextEncoder().encode(pdfHeader + padding);

    const result = await inspectBinaryPayload(encryptedPdf);

    expect(result.isValidPdf).toBe(false);
    expect(result.isEncrypted).toBe(true);
    expect(result.diagnosticReason).toContain('password-protected or encrypted');
  });

  it('verifies genuine unencrypted PDF documents exceeding 1024 bytes', async () => {
    const pdfHeader = '%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\nxref\n0 2\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n';
    const padding = '% Cadastral Land Record verified authentic\n' + 'X'.repeat(1500);
    const validPdf = new TextEncoder().encode(pdfHeader + padding);

    const result = await inspectBinaryPayload(validPdf);

    expect(result.isValidPdf).toBe(true);
    expect(result.isEncrypted).toBe(false);
    expect(result.pdfVersion).toBe('PDF-1.4');
    expect(result.byteLength).toBeGreaterThanOrEqual(MIN_VALID_PDF_BYTES);
    expect(result.magicBytesHex.startsWith('25 50 44 46 2D')).toBe(true);
    expect(result.sha256Hash).toBeDefined();
    expect(result.sha256Hash.length).toBe(64);
  });
});
