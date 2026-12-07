export const ICAL_MAX_BYTES = 2 * 1024 * 1024; // 2 MB
export const ICAL_TIMEOUT_MS = 8000; // 8 seconds

export class IcalProxyError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "IcalProxyError";
    this.status = status;
  }
}

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some(p => Number.isNaN(p) || p < 0 || p > 255)) {
    return false;
  }
  const [a, b] = parts;

  // 0.0.0.0/8, 10.0.0.0/8, 127.0.0.0/8
  if (a === 0 || a === 10 || a === 127) return true;
  // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 169 && b === 254) return true;
  // 172.16.0.0/12
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.168.0.0/16
  if (a === 192 && b === 168) return true;
  // 100.64.0.0/10 (CGNAT)
  if (a === 100 && b >= 64 && b <= 127) return true;

  return false;
}

function isPrivateOrLocalHostname(rawHost: string): boolean {
  const host = rawHost.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return true;

  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "::1" ||
    host === "::" ||
    host === "0.0.0.0"
  ) {
    return true;
  }

  // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1 or URL-normalized ::ffff:7f00:1)
  if (host.startsWith("::ffff:")) {
    const mapped = host.slice("::ffff:".length);
    if (isPrivateIpv4(mapped)) return true;
    const hexParts = mapped.split(":");
    if (hexParts.length === 2 && hexParts.every(p => /^[0-9a-f]{1,4}$/i.test(p))) {
      const hi = parseInt(hexParts[0], 16);
      const lo = parseInt(hexParts[1], 16);
      const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      if (isPrivateIpv4(ipv4)) return true;
    }
  }

  if (isPrivateIpv4(host)) {
    return true;
  }

  // IPv6 Unique Local (fc00::/7 -> fc.. / fd..) & Link-Local (fe80::/10 -> fe8..feb..)
  if (host.includes(":")) {
    if (/^(fc|fd)[0-9a-f]{2}:/i.test(host) || /^fe[89ab][0-9a-f]:/i.test(host)) {
      return true;
    }
  }

  return false;
}

/**
 * Validates and normalizes an external Private iCal URL with strict SSRF protections.
 * Converts webcal:// to https:// and rejects non-HTTPS, local hostnames, and private IP ranges.
 */
export function validateIcalUrl(rawUrl: string): URL {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) {
    throw new IcalProxyError("iCal URL is required.", 400);
  }

  const normalized = trimmed.replace(/^webcal:\/\//i, "https://");

  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    throw new IcalProxyError("Invalid iCal URL format.", 400);
  }

  if (parsed.protocol !== "https:") {
    throw new IcalProxyError("Only https:// or webcal:// URLs are allowed.", 400);
  }

  if (parsed.username || parsed.password) {
    throw new IcalProxyError("Embedded URL credentials are not allowed.", 400);
  }

  if (isPrivateOrLocalHostname(parsed.hostname)) {
    throw new IcalProxyError("Local or private network addresses are blocked.", 403);
  }

  return parsed;
}

/**
 * Statelessly fetches a remote .ics feed with timeout (8s) and max size (2MB) enforcement.
 */
export async function fetchIcalFeed(rawUrl: string): Promise<string> {
  const safeUrl = validateIcalUrl(rawUrl);

  let response: Response;
  try {
    response = await fetch(safeUrl.toString(), {
      method: "GET",
      headers: {
        Accept: "text/calendar, text/plain;q=0.9, */*;q=0.1"
      },
      redirect: "error",
      signal: AbortSignal.timeout(ICAL_TIMEOUT_MS)
    });
  } catch (err: any) {
    if (err?.name === "TimeoutError" || err?.name === "AbortError") {
      throw new IcalProxyError("iCal feed request timed out (8s limit).", 504);
    }
    throw new IcalProxyError("Failed to fetch iCal feed (redirects or network blocked).", 502);
  }

  if (!response.ok) {
    throw new IcalProxyError(`Upstream calendar returned HTTP ${response.status}.`, 502);
  }

  const contentLength = Number(response.headers.get("content-length") || "0");
  if (contentLength > ICAL_MAX_BYTES) {
    throw new IcalProxyError("iCal feed exceeds the 2 MB size limit.", 413);
  }

  if (!response.body) {
    return "";
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      totalBytes += value.byteLength;
      if (totalBytes > ICAL_MAX_BYTES) {
        await reader.cancel().catch(() => {});
        throw new IcalProxyError("iCal feed exceeds the 2 MB size limit.", 413);
      }
      chunks.push(value);
    }
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new TextDecoder("utf-8").decode(merged);
}
