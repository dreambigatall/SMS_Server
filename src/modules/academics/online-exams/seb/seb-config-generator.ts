import { createHash } from 'crypto';
import { gzipSync } from 'zlib';

/**
 * Builds Safe Exam Browser configuration files on the server and computes
 * their Config Key, following the SEB developer documentation:
 *
 *  - File format (safeexambrowser.org/developer/seb-file-format.html):
 *    an unencrypted .seb is gzip( "plnd" + gzip( XML plist ) ).
 *  - Config Key (safeexambrowser.org/developer/seb-config-key.html):
 *    SEB hashes only the keys present in the file, minus "originatorVersion":
 *    convert to "SEB-JSON" (no whitespace, no character escaping, dict keys
 *    sorted case-insensitively and recursively, empty dicts removed,
 *    <data> as Base64, <date> as ISO 8601), then SHA-256, lowercase hex.
 *
 * Because the client hashes exactly what is in the file, generating the file
 * ourselves lets us compute the same key without the SEB Config Tool.
 */

export type SebValue =
  | string
  | number
  | boolean
  | Date
  | Buffer
  | SebValue[]
  | { [key: string]: SebValue };

export type SebDict = { [key: string]: SebValue };

/** Metadata key SEB ignores when computing the Config Key. */
export const ORIGINATOR_VERSION_KEY = 'originatorVersion';

/** sebConfigPurpose 0 = "Starting an exam" (1 would reconfigure the client). */
export const SEB_PURPOSE_STARTING_EXAM = 0;

/** URL filter rule actions in SEB settings. */
export const SEB_URL_FILTER_ALLOW = 1;

function isDict(value: SebValue): value is SebDict {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    !(value instanceof Date) &&
    !Buffer.isBuffer(value)
  );
}

/** Case-insensitive key order, ties broken by ordinal so it's deterministic. */
export function compareSebKeys(a: string, b: string): number {
  const la = a.toLowerCase();
  const lb = b.toLowerCase();
  if (la !== lb) return la < lb ? -1 : 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

function sortedEntries(dict: SebDict): Array<[string, SebValue]> {
  return Object.entries(dict).sort(([a], [b]) => compareSebKeys(a, b));
}

/** Drops empty dictionaries (recursively), as the Config Key rules require. */
function pruneEmptyDicts(value: SebValue): SebValue | undefined {
  if (Array.isArray(value)) {
    return value
      .map(pruneEmptyDicts)
      .filter((v): v is SebValue => v !== undefined);
  }
  if (isDict(value)) {
    const out: SebDict = {};
    for (const [key, child] of Object.entries(value)) {
      const pruned = pruneEmptyDicts(child);
      if (pruned !== undefined) out[key] = pruned;
    }
    return Object.keys(out).length ? out : undefined;
  }
  return value;
}

function sebJsonValue(value: SebValue): string {
  if (typeof value === 'string') return `"${value}"`; // no escaping, per spec
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('SEB numbers must be finite');
    return String(value); // shortest round-trip form, e.g. 0.1
  }
  if (value instanceof Date) return `"${value.toISOString()}"`;
  if (Buffer.isBuffer(value)) return `"${value.toString('base64')}"`;
  if (Array.isArray(value)) return `[${value.map(sebJsonValue).join(',')}]`;
  return `{${sortedEntries(value)
    .map(([k, v]) => `"${k}":${sebJsonValue(v)}`)
    .join(',')}}`;
}

/** The exact string SEB hashes for the Config Key. */
export function toSebJson(settings: SebDict): string {
  const withoutMeta: SebDict = { ...settings };
  delete withoutMeta[ORIGINATOR_VERSION_KEY];
  const pruned = pruneEmptyDicts(withoutMeta) ?? {};
  return sebJsonValue(pruned);
}

export function computeConfigKey(settings: SebDict): string {
  return createHash('sha256').update(toSebJson(settings), 'utf8').digest('hex');
}

// ---------------------------------------------------------------- plist XML

function xmlEscape(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function plistValue(value: SebValue, indent: string): string {
  const next = `${indent}\t`;
  if (typeof value === 'string')
    return `${indent}<string>${xmlEscape(value)}</string>`;
  if (typeof value === 'boolean')
    return `${indent}<${value ? 'true' : 'false'}/>`;
  if (typeof value === 'number') {
    return Number.isInteger(value)
      ? `${indent}<integer>${value}</integer>`
      : `${indent}<real>${value}</real>`;
  }
  if (value instanceof Date) {
    return `${indent}<date>${value.toISOString().replace(/\.\d{3}Z$/, 'Z')}</date>`;
  }
  if (Buffer.isBuffer(value)) {
    return `${indent}<data>${value.toString('base64')}</data>`;
  }
  if (Array.isArray(value)) {
    if (!value.length) return `${indent}<array/>`;
    return [
      `${indent}<array>`,
      ...value.map((v) => plistValue(v, next)),
      `${indent}</array>`,
    ].join('\n');
  }
  const entries = sortedEntries(value);
  if (!entries.length) return `${indent}<dict/>`;
  return [
    `${indent}<dict>`,
    ...entries.flatMap(([k, v]) => [
      `${next}<key>${xmlEscape(k)}</key>`,
      plistValue(v, next),
    ]),
    `${indent}</dict>`,
  ].join('\n');
}

export function toPlistXml(settings: SebDict): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    plistValue(settings, ''),
    '</plist>',
    '',
  ].join('\n');
}

/** Unencrypted .seb: gzip( "plnd" + gzip(xml) ). */
export function packSebFile(settings: SebDict): Buffer {
  const xml = Buffer.from(toPlistXml(settings), 'utf8');
  const inner = Buffer.concat([Buffer.from('plnd', 'ascii'), gzipSync(xml)]);
  return gzipSync(inner);
}

// --------------------------------------------------------- exam settings

export type ExamSebOptions = {
  startUrl: string;
  quitUrl: string;
  /** Hosts students may reach (app + API). Used only if restrictUrls. */
  allowedHosts: string[];
  /** Turn on SEB's URL filter so only the school app/API load. */
  restrictUrls: boolean;
  allowSpellCheck: boolean;
  allowReload: boolean;
  originatorVersion: string;
};

/**
 * The settings we put in a generated exam file. Deliberately small: only
 * keys whose meaning is well established, everything else stays at SEB's
 * secure defaults (kiosk mode, no other apps, no address bar).
 */
export function buildExamSebSettings(options: ExamSebOptions): SebDict {
  const settings: SebDict = {
    [ORIGINATOR_VERSION_KEY]: options.originatorVersion,
    sebConfigPurpose: SEB_PURPOSE_STARTING_EXAM,
    startURL: options.startUrl,
    quitURL: options.quitUrl,
    // Required so SEB sends the X-SafeExamBrowser-* headers we verify.
    sendBrowserExamKey: true,
    allowQuit: true,
    allowVirtualMachine: false,
    allowSpellCheck: options.allowSpellCheck,
    browserWindowAllowReload: options.allowReload,
  };

  if (options.restrictUrls) {
    settings.URLFilterEnable = true;
    settings.URLFilterEnableContentFilter = false;
    settings.URLFilterRules = [...new Set(options.allowedHosts)].flatMap(
      (host) =>
        [host, `${host}/*`].map(
          (expression): SebDict => ({
            active: true,
            regex: false,
            expression,
            action: SEB_URL_FILTER_ALLOW,
          }),
        ),
    );
  }
  return settings;
}
