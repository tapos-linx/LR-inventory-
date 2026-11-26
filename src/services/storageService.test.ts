/**
 * LRgetBD Pro — Storage & Forensic Manifest Tests
 * Verifies default configs, backup export structure, and 17-column forensic CSV manifest formatting.
 */

import { describe, expect, it } from 'vitest';
import { DEFAULT_PROXY_CONFIG } from './storageService';
import {
  generateAuditCsvContent,
  generateAuditMarkdownDeclaration,
  MANIFEST_CSV_HEADERS,
} from './downloadAndZipService';
import { QueueTask, VerifiedBlobRecord } from '../types/land';

describe('Storage & Forensic Manifest Archival Tests', () => {
  it('provides secure default proxy configurations', () => {
    expect(DEFAULT_PROXY_CONFIG.concurrencyLimit).toBe(3);
    expect(DEFAULT_PROXY_CONFIG.requestTimeoutMs).toBe(25000);
    expect(DEFAULT_PROXY_CONFIG.rateLimitDelayMs).toBe(600);
    expect(DEFAULT_PROXY_CONFIG.activeMode).toBe('SERVER_EXPRESS_RELAY');
  });

  it('guarantees exact 17 columns in MANIFEST_AUDIT.csv', () => {
    expect(MANIFEST_CSV_HEADERS.length).toBe(17);
    expect(MANIFEST_CSV_HEADERS).toEqual([
      'Task_ID',
      'District',
      'Upazila',
      'Mouza',
      'JL_No',
      'Survey_Type',
      'Khatian_No',
      'Endpoint_Type',
      'Target_URL',
      'Transport_Mode_Used',
      'HTTP_Status',
      'File_Name',
      'File_Size_Bytes',
      'SHA256_Checksum',
      'Magic_Bytes_Hex',
      'Validation_Status',
      'Verified_Timestamp_ISO',
    ]);
  });

  it('generates well-formed CSV rows matching all 17 audit columns without data loss', () => {
    const mockTask: QueueTask = {
      id: 'task-test-01',
      mouzaId: 'mouza-goali-84',
      mouzaName: 'গোয়ালী',
      jlNo: '84',
      upazila: 'nabinagar',
      district: 'brahmanbaria',
      surveyType: 'CS',
      endpointType: 'PORCHA_DOWNLOAD',
      khatianNo: '118',
      targetUrl: 'https://eporcha.tech/test',
      status: 'VERIFIED_VALID',
      retryCount: 0,
      maxRetries: 3,
      createdAtIso: new Date().toISOString(),
      updatedAtIso: new Date().toISOString(),
    };

    const mockBlob: VerifiedBlobRecord = {
      taskId: 'task-test-01',
      mouzaId: 'mouza-goali-84',
      district: 'brahmanbaria',
      upazila: 'nabinagar',
      surveyType: 'CS',
      endpointType: 'PORCHA_DOWNLOAD',
      fileName: 'brahmanbaria_nabinagar_goali_CS_118.pdf',
      fileExtension: 'pdf',
      mimeType: 'application/pdf',
      byteLength: 45000,
      sha256Hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      magicBytesHex: '25 50 44 46 2D',
      blobData: new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2D]),
      transportMode: 'SERVER_EXPRESS_RELAY',
      verifiedAt: new Date().toISOString(),
    };

    const csv = generateAuditCsvContent([mockTask], [mockBlob]);
    const lines = csv.trim().split('\r\n');

    expect(lines.length).toBe(2);
    const headerCols = lines[0].replace('\uFEFF', '').split(',');
    expect(headerCols.length).toBe(17);

    expect(lines[1]).toContain('"task-test-01"');
    expect(lines[1]).toContain('"brahmanbaria"');
    expect(lines[1]).toContain('"nabinagar"');
    expect(lines[1]).toContain('"45000"');
    expect(lines[1]).toContain('"e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"');
    expect(lines[1]).toContain('"VERIFIED_VALID"');
  });

  it('generates MANIFEST_AUDIT.md including Zero-Hallucination declaration and SHA-256 policy', () => {
    const md = generateAuditMarkdownDeclaration([], []);

    expect(md).toContain('Zero-Hallucination Anti-Corruption Guarantee');
    expect(md).toContain('No Mock or Synthetic Binaries');
    expect(md).toContain('%PDF-');
    expect(md).toContain('1,024-byte');
    expect(md).toContain('SHA-256');
    expect(md).toContain('bd.landarchive.lrgetbdpro');
  });
});
