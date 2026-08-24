export function normalizeReadableText(value: string): string {
  return value
    .normalize("NFC")
    .replace(/([;:])(?=\p{L})/gu, "$1 ")
    .replace(/([;:])(?=(?:[a-zđ]\)|\d+[.)]))/giu, "$1 ")
    .replace(/([.!?])(?=\d+[.)](?:\s|["“‘(]|\p{Lu}))/gu, "$1 ")
    .replace(/((?:^|[;:])\s*(?:[a-zđ]\)|\d+[.)]))(?=[\p{L}\p{N}])/giu, "$1 ")
    .replace(/((?:^|\.)\s*\d+[.)])(?=\p{Lu})/gu, "$1 ")
    .replace(/([.!?])(?=["“‘']?\p{Lu})/gu, "$1 ")
    .replace(/(\p{Ll}{2})(?=\p{Lu}\p{Ll})/gu, "$1 ")
    .replace(/[ \t]{2,}/gu, " ");
}
