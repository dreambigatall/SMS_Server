import { generateTemporaryPassword } from './temporary-password';

describe('generateTemporaryPassword', () => {
  it('always contains a letter and a digit and avoids ambiguous characters', () => {
    for (let i = 0; i < 500; i++) {
      const password = generateTemporaryPassword();
      expect(password).toHaveLength(10);
      expect(password).toMatch(/[A-Za-z]/);
      expect(password).toMatch(/\d/);
      expect(password).not.toMatch(/[01OIl]/);
    }
  });

  it('does not repeat', () => {
    const seen = new Set(
      Array.from({ length: 200 }, () => generateTemporaryPassword()),
    );
    expect(seen.size).toBe(200);
  });
});
