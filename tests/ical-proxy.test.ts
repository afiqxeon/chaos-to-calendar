import { describe, it, expect } from "bun:test";
import { IcalProxyError, validateIcalUrl } from "../src/server/ical-proxy";

describe("Private iCal Proxy SSRF Security Verification", () => {
  it("accepts valid public https:// and converts webcal:// to https://", () => {
    const httpsUrl = validateIcalUrl("https://calendar.google.com/calendar/ical/demo/basic.ics");
    expect(httpsUrl.protocol).toBe("https:");
    expect(httpsUrl.hostname).toBe("calendar.google.com");

    const webcalUrl = validateIcalUrl("webcal://p12-caldav.icloud.com/published/2/demo");
    expect(webcalUrl.protocol).toBe("https:");
    expect(webcalUrl.hostname).toBe("p12-caldav.icloud.com");
  });

  it("rejects non-HTTPS protocols and embedded credentials", () => {
    expect(() => validateIcalUrl("http://calendar.google.com/demo.ics")).toThrow(IcalProxyError);
    expect(() => validateIcalUrl("file:///etc/passwd")).toThrow(IcalProxyError);
    expect(() => validateIcalUrl("https://user:pass@calendar.google.com/demo.ics")).toThrow(
      IcalProxyError
    );
  });

  it("blocks localhost, loopback, and private/link-local IP ranges (SSRF protection)", () => {
    const blockedUrls = [
      "https://localhost/calendar.ics",
      "https://sub.localhost:8080/calendar.ics",
      "https://127.0.0.1/calendar.ics",
      "https://[::1]/calendar.ics",
      "https://0.0.0.0/calendar.ics",
      "https://10.0.0.5/calendar.ics",
      "https://172.16.0.1/calendar.ics",
      "https://172.31.255.254/calendar.ics",
      "https://192.168.1.10/calendar.ics",
      "https://169.254.169.254/latest/meta-data/",
      "https://[fc00::1]/calendar.ics",
      "https://[fe80::1]/calendar.ics",
      "https://[::ffff:127.0.0.1]/calendar.ics"
    ];

    for (const url of blockedUrls) {
      expect(() => validateIcalUrl(url)).toThrow(IcalProxyError);
    }
  });
});
