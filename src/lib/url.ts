// Heuristic URL detection (domain.tld or localhost), tolerant of missing protocol.
const URL_PATTERN = /^(?:(?:https?|ftp):\/\/\S+|(?:\w+\.)+\w{2,}(?:\/\S*)?|localhost(?::\d+)?(?:\/\S*)?)$/i;

export function isURL(value: string): boolean {
  if (!value) return false;
  return URL_PATTERN.test(value.trim());
}

export function normalizeURL(url: string): string {
  const trimmed = url.trim();
  if (/^(?:https?|ftp):\/\//i.test(trimmed)) return trimmed;
  // Strip any other scheme (javascript:, data:, file:, ...) before defaulting to https.
  return `https://${trimmed.replace(/^[a-z][\w+.-]*:[/]*/i, "")}`;
}

export function extractDomain(url: string): string {
  try {
    return new URL(normalizeURL(url)).hostname;
  } catch {
    return url;
  }
}
