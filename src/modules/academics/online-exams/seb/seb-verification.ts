import { createHash, timingSafeEqual } from 'crypto';
import type { Request } from 'express';

/**
 * What a request carries that can prove it comes from Safe Exam Browser
 * running the exam's configuration.
 *
 * SEB adds two headers to every request when "Send Browser Exam Key /
 * Config Key" is on:
 *   X-SafeExamBrowser-ConfigKeyHash = sha256(absoluteUrl + ConfigKey)
 *   X-SafeExamBrowser-RequestHash   = sha256(absoluteUrl + BrowserExamKey)
 * The URL is the request URL without its #fragment, so a header captured on
 * one endpoint cannot be replayed on another.
 *
 * As a fallback (SPA requests on SEB versions that don't add the headers),
 * the frontend reads SafeExamBrowser.security.{configKey,browserExamKey} -
 * the same hashes computed over the *page* URL - and sends them together
 * with that page URL.
 */
export type SebRequestContext = {
  absoluteUrl: string;
  configKeyHash?: string;
  requestHash?: string;
  jsPageUrl?: string;
  jsConfigKeyHash?: string;
  jsBrowserExamKeyHash?: string;
  /** Per-attempt pass issued after a successful key check (see SebService). */
  attemptToken?: string;
  userAgent?: string;
};

export type SebKeys = {
  configKeys: string[];
  browserExamKeys: string[];
};

export type SebVerificationMethod =
  | 'HEADER_CONFIG_KEY'
  | 'HEADER_BROWSER_EXAM_KEY'
  | 'JS_CONFIG_KEY'
  | 'JS_BROWSER_EXAM_KEY';

export type SebVerificationResult =
  | { ok: true; method: SebVerificationMethod }
  | { ok: false; reason: string };

export const SEB_KEY_PATTERN = /^[a-f0-9]{64}$/;

export function normalizeSebKey(key: string): string {
  return key.trim().toLowerCase();
}

export function stripFragment(url: string): string {
  const hash = url.indexOf('#');
  return hash === -1 ? url : url.slice(0, hash);
}

export function sebHash(url: string, key: string): string {
  return createHash('sha256')
    .update(stripFragment(url) + key)
    .digest('hex');
}

function hexEquals(a: string, b: string): boolean {
  if (!SEB_KEY_PATTERN.test(a) || !SEB_KEY_PATTERN.test(b)) return false;
  return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

function matchesAny(
  provided: string | undefined,
  url: string,
  keys: string[],
): boolean {
  if (!provided || !keys.length) return false;
  const candidate = provided.trim().toLowerCase();
  return keys.some((key) => hexEquals(candidate, sebHash(url, key)));
}

function originOf(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/**
 * Checks a request against the exam's accepted keys. `allowedPageOrigins`
 * limits which frontend pages the JavaScript fallback may vouch for.
 */
export function verifySebRequest(
  keys: SebKeys,
  ctx: SebRequestContext | undefined,
  allowedPageOrigins: string[],
): SebVerificationResult {
  if (!keys.configKeys.length && !keys.browserExamKeys.length) {
    return { ok: false, reason: 'NO_KEYS_CONFIGURED' };
  }
  if (!ctx) return { ok: false, reason: 'NO_SEB_CONTEXT' };

  if (matchesAny(ctx.configKeyHash, ctx.absoluteUrl, keys.configKeys)) {
    return { ok: true, method: 'HEADER_CONFIG_KEY' };
  }
  if (matchesAny(ctx.requestHash, ctx.absoluteUrl, keys.browserExamKeys)) {
    return { ok: true, method: 'HEADER_BROWSER_EXAM_KEY' };
  }

  if (ctx.jsPageUrl) {
    const origin = originOf(ctx.jsPageUrl);
    if (origin && allowedPageOrigins.includes(origin)) {
      if (matchesAny(ctx.jsConfigKeyHash, ctx.jsPageUrl, keys.configKeys)) {
        return { ok: true, method: 'JS_CONFIG_KEY' };
      }
      if (
        matchesAny(
          ctx.jsBrowserExamKeyHash,
          ctx.jsPageUrl,
          keys.browserExamKeys,
        )
      ) {
        return { ok: true, method: 'JS_BROWSER_EXAM_KEY' };
      }
    }
  }

  const sentAnything =
    ctx.configKeyHash || ctx.requestHash || ctx.jsConfigKeyHash;
  return {
    ok: false,
    reason: sentAnything ? 'KEY_MISMATCH' : 'NOT_IN_SEB',
  };
}

function header(req: Request, name: string): string | undefined {
  const value = req.headers[name.toLowerCase()];
  if (Array.isArray(value)) return value[0];
  return typeof value === 'string' && value.length <= 2048 ? value : undefined;
}

/**
 * Rebuilds the URL the browser actually requested. Behind a proxy, set
 * PUBLIC_API_URL so the scheme/host match what SEB hashed.
 */
export function buildSebContext(
  req: Request,
  publicApiUrl?: string,
): SebRequestContext {
  const base = publicApiUrl
    ? publicApiUrl.replace(/\/+$/, '')
    : `${req.protocol}://${req.get('host') ?? 'localhost'}`;
  return {
    absoluteUrl: stripFragment(`${base}${req.originalUrl}`),
    configKeyHash: header(req, 'x-safeexambrowser-configkeyhash'),
    requestHash: header(req, 'x-safeexambrowser-requesthash'),
    jsPageUrl: header(req, 'x-seb-page-url'),
    jsConfigKeyHash: header(req, 'x-seb-js-config-key-hash'),
    jsBrowserExamKeyHash: header(req, 'x-seb-js-browser-exam-key-hash'),
    attemptToken: header(req, 'x-seb-attempt-token'),
    userAgent: header(req, 'user-agent'),
  };
}
