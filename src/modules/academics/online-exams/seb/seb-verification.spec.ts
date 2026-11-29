import { createHash } from 'crypto';
import type { Request } from 'express';
import { buildSebContext, sebHash, verifySebRequest } from './seb-verification';

const CONFIG_KEY = 'a'.repeat(64);
const OTHER_KEY = 'b'.repeat(64);
const BEK = 'c'.repeat(64);
const API_URL = 'https://api.school.test/api/student/exam-attempts/123';
const PAGE_URL = 'https://app.school.test/seb/attempt/123';
const APP_ORIGINS = ['https://app.school.test'];

describe('Safe Exam Browser verification', () => {
  it('hashes like SEB: sha256(url without fragment + key)', () => {
    const expected = createHash('sha256')
      .update(API_URL + CONFIG_KEY)
      .digest('hex');
    expect(sebHash(`${API_URL}#section`, CONFIG_KEY)).toBe(expected);
  });

  it('accepts the Config Key header for the exact request URL', () => {
    const result = verifySebRequest(
      { configKeys: [OTHER_KEY, CONFIG_KEY], browserExamKeys: [] },
      { absoluteUrl: API_URL, configKeyHash: sebHash(API_URL, CONFIG_KEY) },
      APP_ORIGINS,
    );
    expect(result).toEqual({ ok: true, method: 'HEADER_CONFIG_KEY' });
  });

  it('accepts uppercase hex headers', () => {
    const result = verifySebRequest(
      { configKeys: [CONFIG_KEY], browserExamKeys: [] },
      {
        absoluteUrl: API_URL,
        configKeyHash: sebHash(API_URL, CONFIG_KEY).toUpperCase(),
      },
      APP_ORIGINS,
    );
    expect(result.ok).toBe(true);
  });

  it('rejects a hash replayed from another URL', () => {
    const result = verifySebRequest(
      { configKeys: [CONFIG_KEY], browserExamKeys: [] },
      {
        absoluteUrl: `${API_URL}/submit`,
        configKeyHash: sebHash(API_URL, CONFIG_KEY),
      },
      APP_ORIGINS,
    );
    expect(result).toEqual({ ok: false, reason: 'KEY_MISMATCH' });
  });

  it('accepts an allowed Browser Exam Key', () => {
    const result = verifySebRequest(
      { configKeys: [], browserExamKeys: [BEK] },
      { absoluteUrl: API_URL, requestHash: sebHash(API_URL, BEK) },
      APP_ORIGINS,
    );
    expect(result).toEqual({ ok: true, method: 'HEADER_BROWSER_EXAM_KEY' });
  });

  it('reports NOT_IN_SEB when no SEB headers are present', () => {
    expect(
      verifySebRequest(
        { configKeys: [CONFIG_KEY], browserExamKeys: [] },
        { absoluteUrl: API_URL },
        APP_ORIGINS,
      ),
    ).toEqual({ ok: false, reason: 'NOT_IN_SEB' });
  });

  it('accepts the JavaScript fallback only for allowed page origins', () => {
    const keys = { configKeys: [CONFIG_KEY], browserExamKeys: [] };
    expect(
      verifySebRequest(
        keys,
        {
          absoluteUrl: API_URL,
          jsPageUrl: PAGE_URL,
          jsConfigKeyHash: sebHash(PAGE_URL, CONFIG_KEY),
        },
        APP_ORIGINS,
      ),
    ).toEqual({ ok: true, method: 'JS_CONFIG_KEY' });

    const evilPage = 'https://evil.test/seb/attempt/123';
    expect(
      verifySebRequest(
        keys,
        {
          absoluteUrl: API_URL,
          jsPageUrl: evilPage,
          jsConfigKeyHash: sebHash(evilPage, CONFIG_KEY),
        },
        APP_ORIGINS,
      ).ok,
    ).toBe(false);
  });

  it('fails closed when the exam has no keys', () => {
    expect(
      verifySebRequest(
        { configKeys: [], browserExamKeys: [] },
        { absoluteUrl: API_URL, configKeyHash: sebHash(API_URL, CONFIG_KEY) },
        APP_ORIGINS,
      ),
    ).toEqual({ ok: false, reason: 'NO_KEYS_CONFIGURED' });
  });

  it('rebuilds the request URL from PUBLIC_API_URL when set', () => {
    const req = {
      protocol: 'http',
      originalUrl: '/api/student/exam-attempts/123?x=1',
      headers: { 'x-safeexambrowser-configkeyhash': 'abc' },
      get: (name: string) => (name === 'host' ? 'internal:3000' : undefined),
    } as unknown as Request;

    expect(buildSebContext(req, 'https://api.school.test/')).toMatchObject({
      absoluteUrl: 'https://api.school.test/api/student/exam-attempts/123?x=1',
      configKeyHash: 'abc',
    });
    expect(buildSebContext(req).absoluteUrl).toBe(
      'http://internal:3000/api/student/exam-attempts/123?x=1',
    );
  });
});
