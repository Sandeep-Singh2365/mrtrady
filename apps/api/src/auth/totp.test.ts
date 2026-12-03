import { test } from "node:test";
import assert from "node:assert/strict";
import { base32Decode, base32Encode, codeAt, verifyCode } from "./totp";

// RFC 6238 appendix B (SHA-1 seed "12345678901234567890"), last 6 of the 8-digit values.
const SECRET = base32Encode(Buffer.from("12345678901234567890"));
test("RFC 6238 vectors", () => {
  assert.equal(codeAt(SECRET, Math.floor(59 / 30)), "287082");
  assert.equal(codeAt(SECRET, Math.floor(1111111109 / 30)), "081804");
  assert.equal(codeAt(SECRET, Math.floor(1234567890 / 30)), "005924");
  assert.equal(codeAt(SECRET, Math.floor(2000000000 / 30)), "279037");
});
test("base32 round trip", () => {
  const b = Buffer.from([0, 1, 2, 250, 251, 255, 7]);
  assert.deepEqual(base32Decode(base32Encode(b)), b);
});
test("verify accepts current and neighbouring steps, refuses replay and junk", () => {
  const now = 1_800_000_000_000, step = Math.floor(now / 30000);
  assert.equal(verifyCode(SECRET, codeAt(SECRET, step), null, now), step);
  assert.equal(verifyCode(SECRET, codeAt(SECRET, step - 1), null, now), step - 1);
  assert.equal(verifyCode(SECRET, codeAt(SECRET, step - 2), null, now), null);
  assert.equal(verifyCode(SECRET, codeAt(SECRET, step), step, now), null);
  assert.equal(verifyCode(SECRET, "12345", null, now), null);
  assert.equal(verifyCode(SECRET, "abcdef", null, now), null);
});
