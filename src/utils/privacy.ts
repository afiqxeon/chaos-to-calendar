export interface ScrubPiiResult {
  scrubbedText: string;
  map: Record<string, string>;
  count: number;
}

/**
 * Deterministically masks sensitive PII (tokens/secrets, emails, phone numbers)
 * on-device before sending notes to an external AI API.
 */
export function scrubPii(text: string): ScrubPiiResult {
  const map: Record<string, string> = {};
  const reverseMap = new Map<string, string>();
  let secretIdx = 1;
  let emailIdx = 1;
  let phoneIdx = 1;
  let count = 0;

  const registerMask = (original: string, prefix: "SECRET" | "EMAIL" | "PHONE"): string => {
    const existing = reverseMap.get(original);
    if (existing) {
      return existing;
    }

    let index = 1;
    if (prefix === "SECRET") index = secretIdx++;
    else if (prefix === "EMAIL") index = emailIdx++;
    else index = phoneIdx++;

    const token = `[${prefix}_${index}]`;
    map[token] = original;
    reverseMap.set(original, token);
    count++;
    return token;
  };

  let scrubbed = text;

  // 1. Mask sensitive tokens / API keys first (Bearer tokens, sk-..., ghp_..., gho_..., AIza...)
  scrubbed = scrubbed.replace(
    /\bBearer\s+[A-Za-z0-9._\-+/=]{8,}\b|\b(?:sk-[A-Za-z0-9_-]{8,}|ghp_[A-Za-z0-9]{10,}|gho_[A-Za-z0-9]{10,}|AIza[0-9A-Za-z\-_]{20,})\b/g,
    match => registerMask(match, "SECRET")
  );

  // 2. Mask email addresses
  scrubbed = scrubbed.replace(
    /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    match => registerMask(match, "EMAIL")
  );

  // 3. Mask phone numbers (international +62/+1, local 08..., US (555) 123-4567)
  // Guard with >= 9 digits so dates like 2026-12-06 are not misclassified as phones.
  scrubbed = scrubbed.replace(
    /(?<![\w\[])(?:\+?\d{1,3}[-.\s]?)?(?:\(\d{2,4}\)|0\d{2,4}|\d{3})[-.\s]?\d{3,4}[-.\s]?\d{3,5}(?![\w\]])/g,
    match => {
      const digitsOnly = match.replace(/\D/g, "");
      if (digitsOnly.length < 9 || digitsOnly.length > 15) {
        return match;
      }
      return registerMask(match.trim(), "PHONE");
    }
  );

  return {
    scrubbedText: scrubbed,
    map,
    count
  };
}

/**
 * Recursively restores masked PII placeholders inside strings, arrays, and objects.
 */
export function restorePii<T>(data: T, map: Record<string, string>): T {
  const keys = Object.keys(map);
  if (keys.length === 0) return data;

  if (typeof data === "string") {
    return data.replace(/\[(EMAIL|PHONE|SECRET)_\d+\]/g, token =>
      Object.prototype.hasOwnProperty.call(map, token) ? map[token] : token
    ) as unknown as T;
  }

  if (Array.isArray(data)) {
    return data.map(item => restorePii(item, map)) as unknown as T;
  }

  if (data !== null && typeof data === "object" && !(data instanceof Date)) {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
      result[key] = restorePii(value, map);
    }
    return result as T;
  }

  return data;
}
