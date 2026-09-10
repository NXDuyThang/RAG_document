const PASSWORD_GROUPS = [
  "ABCDEFGHJKLMNPQRSTUVWXYZ",
  "abcdefghijkmnopqrstuvwxyz",
  "23456789",
  "!@#$%^&*-_=+?",
] as const;

export type RandomIndex = (maximum: number) => number;

function secureRandomIndex(maximum: number): number {
  if (!Number.isInteger(maximum) || maximum <= 0) throw new Error("Maximum must be a positive integer");
  const limit = Math.floor(0x1_0000_0000 / maximum) * maximum;
  const values = new Uint32Array(1);
  do { crypto.getRandomValues(values); } while (values[0]! >= limit);
  return values[0]! % maximum;
}

function take(source: string, randomIndex: RandomIndex): string {
  const index = randomIndex(source.length);
  if (!Number.isInteger(index) || index < 0 || index >= source.length) throw new Error("Random index is out of range");
  return source[index]!;
}

export function generateStrongPassword(requestedLength = 16, randomIndex: RandomIndex = secureRandomIndex): string {
  const length = Math.min(32, Math.max(8, Math.round(requestedLength)));
  const pool = PASSWORD_GROUPS.join("");
  const characters = PASSWORD_GROUPS.map((group) => take(group, randomIndex));
  while (characters.length < length) characters.push(take(pool, randomIndex));
  for (let index = characters.length - 1; index > 0; index -= 1) {
    const swapIndex = randomIndex(index + 1);
    if (!Number.isInteger(swapIndex) || swapIndex < 0 || swapIndex > index) throw new Error("Random index is out of range");
    [characters[index], characters[swapIndex]] = [characters[swapIndex]!, characters[index]!];
  }
  return characters.join("");
}

export function removePasswordWhitespace(value: string): string {
  return value.replace(/\s/gu, "");
}

export function canSubmitPasswordChange(passwordWasGenerated: boolean, passwordCopied: boolean): boolean {
  return !passwordWasGenerated || passwordCopied;
}
