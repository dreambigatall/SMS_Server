import { randomInt } from 'crypto';

// No 0/O, 1/l/I: these slips are often read aloud or copied by hand.
const LETTERS = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';
const ALPHABET = LETTERS + DIGITS;

/** Cryptographically random password with at least one letter and digit. */
export function generateTemporaryPassword(length = 10): string {
  const chars = [
    LETTERS[randomInt(LETTERS.length)],
    DIGITS[randomInt(DIGITS.length)],
  ];
  while (chars.length < length) {
    chars.push(ALPHABET[randomInt(ALPHABET.length)]);
  }
  // Fisher-Yates so the guaranteed letter/digit aren't always first.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
