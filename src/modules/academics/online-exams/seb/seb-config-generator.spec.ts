import { createHash } from 'crypto';
import { gunzipSync } from 'zlib';
import {
  buildExamSebSettings,
  compareSebKeys,
  computeConfigKey,
  packSebFile,
  toPlistXml,
  toSebJson,
} from './seb-config-generator';

const baseOptions = {
  startUrl: 'https://app.school.test/seb/start?exam=e1',
  quitUrl: 'https://app.school.test/seb/finished',
  allowedHosts: ['app.school.test', 'api.school.test'],
  restrictUrls: false,
  allowSpellCheck: false,
  allowReload: true,
  originatorVersion: 'SchoolHub_SEB_Generator_1.0',
};

describe('SEB config generator', () => {
  it('serialises SEB-JSON with case-insensitive recursive key order and no whitespace', () => {
    expect(
      toSebJson({
        zeta: 1,
        Alpha: true,
        beta: [{ y: 'b', X: 'a' }],
        nested: { b: 2, A: 1 },
      }),
    ).toBe(
      '{"Alpha":true,"beta":[{"X":"a","y":"b"}],"nested":{"A":1,"b":2},"zeta":1}',
    );
    expect(compareSebKeys('allowWlan', 'allowWLAN')).toBeGreaterThan(0);
  });

  it('excludes originatorVersion, removes empty dicts, keeps empty arrays', () => {
    expect(
      toSebJson({
        originatorVersion: 'x',
        empty: {},
        nested: { inner: {} },
        list: [],
        keep: 'y',
      }),
    ).toBe('{"keep":"y","list":[]}');
  });

  it('does not escape characters inside strings (per the SEB spec)', () => {
    expect(toSebJson({ url: 'https://a.test/x?y=1&z="q"\\p' })).toBe(
      '{"url":"https://a.test/x?y=1&z="q"\\p"}',
    );
  });

  it('encodes data as Base64 and numbers in shortest form', () => {
    expect(toSebJson({ d: Buffer.from('hi'), r: 0.1, i: 4, neg: -2 })).toBe(
      '{"d":"aGk=","i":4,"neg":-2,"r":0.1}',
    );
  });

  it('computes the Config Key as lowercase SHA-256 hex of the SEB-JSON', () => {
    const settings = buildExamSebSettings(baseOptions);
    const key = computeConfigKey(settings);
    expect(key).toMatch(/^[a-f0-9]{64}$/);
    expect(key).toBe(
      createHash('sha256').update(toSebJson(settings), 'utf8').digest('hex'),
    );
    // Metadata doesn't affect it; real settings do.
    expect(computeConfigKey({ ...settings, originatorVersion: 'other' })).toBe(
      key,
    );
    expect(
      computeConfigKey(
        buildExamSebSettings({ ...baseOptions, allowSpellCheck: true }),
      ),
    ).not.toBe(key);
  });

  it('builds an exam-start config that sends the SEB key headers', () => {
    const settings = buildExamSebSettings(baseOptions);
    expect(settings).toMatchObject({
      sebConfigPurpose: 0,
      startURL: baseOptions.startUrl,
      quitURL: baseOptions.quitUrl,
      sendBrowserExamKey: true,
      allowVirtualMachine: false,
    });
    expect(settings).not.toHaveProperty('URLFilterEnable');
  });

  it('adds allow rules for app and API when restricting URLs', () => {
    const settings = buildExamSebSettings({
      ...baseOptions,
      restrictUrls: true,
    });
    expect(settings.URLFilterEnable).toBe(true);
    expect(settings.URLFilterRules).toEqual([
      { active: true, regex: false, expression: 'app.school.test', action: 1 },
      {
        active: true,
        regex: false,
        expression: 'app.school.test/*',
        action: 1,
      },
      { active: true, regex: false, expression: 'api.school.test', action: 1 },
      {
        active: true,
        regex: false,
        expression: 'api.school.test/*',
        action: 1,
      },
    ]);
  });

  it('writes a valid plist with escaped XML', () => {
    const xml = toPlistXml(buildExamSebSettings(baseOptions));
    expect(xml).toContain('<plist version="1.0">');
    expect(xml).toContain('<key>sendBrowserExamKey</key>');
    expect(xml).toContain('<true/>');
    expect(xml).toContain('<integer>0</integer>');
    expect(xml).toContain(
      '<string>https://app.school.test/seb/start?exam=e1</string>',
    );
    expect(toPlistXml({ a: 'x&y<z' })).toContain(
      '<string>x&amp;y&lt;z</string>',
    );
  });

  it('packs the file as gzip("plnd" + gzip(xml))', () => {
    const settings = buildExamSebSettings(baseOptions);
    const file = packSebFile(settings);
    const outer = gunzipSync(file);
    expect(outer.subarray(0, 4).toString('ascii')).toBe('plnd');
    const xml = gunzipSync(outer.subarray(4)).toString('utf8');
    expect(xml).toBe(toPlistXml(settings));
  });
});
