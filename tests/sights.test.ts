import { expect, it } from 'vitest';
import { wantsLarge } from '../src/ui/sights';

it('the course pictures are never stretched on a computer, and phones are not sent more than they need', () => {
  expect(wantsLarge(1366, 768, 1, false)).toBe(false); expect(wantsLarge(1920, 1080, 1, false)).toBe(false);
  expect(wantsLarge(1440, 900, 2, false)).toBe(true); expect(wantsLarge(2560, 1440, 1, false)).toBe(true); expect(wantsLarge(1024, 1366, 2, false)).toBe(true);
  expect(wantsLarge(844, 390, 3, true)).toBe(false);
});
