import { canSubmitPasswordChange, generateStrongPassword, removePasswordWhitespace } from "../../../web/src/components/passwordGenerator";

describe("profile password generator", () => {
  it("generates a bounded password with every required character group and no whitespace", () => {
    let seed = 0;
    const password = generateStrongPassword(16, (maximum) => (seed++ * 7) % maximum);
    expect(password).toHaveLength(16);
    expect(password).toMatch(/[A-Z]/u);
    expect(password).toMatch(/[a-z]/u);
    expect(password).toMatch(/[0-9]/u);
    expect(password).toMatch(/[!@#$%^&*\-_=+?]/u);
    expect(password).not.toMatch(/\s/u);
  });

  it("clamps requested lengths and strips all Unicode whitespace", () => {
    expect(generateStrongPassword(1, () => 0)).toHaveLength(8);
    expect(generateStrongPassword(100, () => 0)).toHaveLength(32);
    expect(removePasswordWhitespace("  Abc\t123\n!  ")).toBe("Abc123!");
  });

  it("rejects an invalid random source instead of producing biased output", () => {
    expect(() => generateStrongPassword(12, (maximum) => maximum)).toThrow("Random index is out of range");
  });

  it("requires a generated password to be copied before submission", () => {
    expect(canSubmitPasswordChange(true, false)).toBe(false);
    expect(canSubmitPasswordChange(true, true)).toBe(true);
  });

  it("allows a manually entered password without copying", () => {
    expect(canSubmitPasswordChange(false, false)).toBe(true);
  });
});
