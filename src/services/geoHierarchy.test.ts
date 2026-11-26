/**
 * LRgetBD Pro — Cadastral Hierarchy & Security Validation Tests (SEC-002)
 * Verifies JL number integer formatting, duplicate detection within Upazilas,
 * and Unicode name sanitization.
 */

import { describe, expect, it } from 'vitest';
import {
  buildEporchaTargetUrl,
  sanitizeCadastralString,
  validateCustomMouza,
} from '../data/geoHierarchy';

describe('Custom Mouza Security Validation (SEC-002)', () => {
  const existingMouzas = [
    { jlNo: '84' },
    { jlNo: '85' },
    { jlNo: '92' },
  ];

  it('accepts valid integer JL numbers between 1 and 9999 with clean names', () => {
    const res = validateCustomMouza('120', 'রতনপুর', 'Ratanpur', 'nabinagar', existingMouzas);

    expect(res.isValid).toBe(true);
    expect(res.sanitizedJlNo).toBe('120');
    expect(res.sanitizedNameBn).toBe('রতনপুর');
    expect(res.sanitizedNameEn).toBe('Ratanpur');
    expect(res.errorMessage).toBeUndefined();
  });

  it('rejects JL number 0', () => {
    const res = validateCustomMouza('0', 'টেস্ট', 'Test', 'nabinagar', existingMouzas);

    expect(res.isValid).toBe(false);
    expect(res.errorMessage).toContain('between 1 and 9999');
  });

  it('rejects JL number > 9999', () => {
    const res = validateCustomMouza('10000', 'টেস্ট', 'Test', 'nabinagar', existingMouzas);

    expect(res.isValid).toBe(false);
    expect(res.errorMessage).toContain('between 1 and 9999');
  });

  it('rejects non-integer strings for JL number', () => {
    const res = validateCustomMouza('JL-84', 'টেস্ট', 'Test', 'nabinagar', existingMouzas);

    expect(res.isValid).toBe(false);
    expect(res.errorMessage).toContain('valid integer');
  });

  it('detects and prohibits duplicate JL numbers within the target upazila', () => {
    const res = validateCustomMouza('84', 'গোয়ালী পশ্চিম', 'Goali West', 'nabinagar', existingMouzas);

    expect(res.isValid).toBe(false);
    expect(res.errorMessage).toContain('already exists in this Upazila');
  });

  it('sanitizes strings stripping dangerous XSS script tags and special symbols', () => {
    const dirty = '<script>alert(1)</script> গোয়ালী-উত্তর . 102';
    const clean = sanitizeCadastralString(dirty);

    expect(clean).not.toContain('<script>');
    expect(clean).not.toContain('alert');
    expect(clean).toContain('গোয়ালী-উত্তর . 102');
  });

  it('constructs correct official ePorcha target URLs for porcha and map endpoints', () => {
    const porchaUrl = buildEporchaTargetUrl('brahmanbaria', 'nabinagar', '84', 'CS', 'PORCHA_DOWNLOAD', '118');
    expect(porchaUrl).toContain('https://eporcha.tech/api/v2/cadastral/porcha/download');
    expect(porchaUrl).toContain('district=brahmanbaria');
    expect(porchaUrl).toContain('jl=84');
    expect(porchaUrl).toContain('survey=CS');
    expect(porchaUrl).toContain('khatian=118');

    const mapUrl = buildEporchaTargetUrl('brahmanbaria', 'nabinagar', '84', 'RS', 'MOUZA_MAP');
    expect(mapUrl).toContain('https://eporcha.tech/api/v2/maps/sheet/download');
    expect(mapUrl).toContain('format=pdf');
  });
});
