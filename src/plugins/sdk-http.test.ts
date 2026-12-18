import { describe, expect, it, vi } from "vitest";

// Sikkerhetsgjennomgangen 2026-12-16, funn 20: outsideFetch når bare det åpne nettet, også etter videresendinger

vi.mock("server-only", () => ({}));
const { isPublicAddress, outsideFetch } = await import("@/plugin-sdk/http");

describe("outsideFetch i SDK-en", () => {
  it("skiller det åpne nettet fra lokale og private adresser", () => {
    for (const ip of ["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111", "::ffff:8.8.8.8"]) expect(isPublicAddress(ip), ip).toBe(true);
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "::", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "ikke-en-ip"]) expect(isPublicAddress(ip), ip).toBe(false);
  });

  it("stopper http, lokale adresser og videresendinger dit", async () => {
    await expect(outsideFetch("http://example.com")).rejects.toThrow(/https/);
    await expect(outsideFetch("https://127.0.0.1/")).rejects.toThrow(/åpne nettet/);
    await expect(outsideFetch("https://[::1]/")).rejects.toThrow(/åpne nettet/);
    await expect(outsideFetch("https://localhost/")).rejects.toThrow(/åpne nettet/);
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 302, headers: { location: "https://169.254.169.254/latest" } }));
    await expect(outsideFetch("https://1.1.1.1/")).rejects.toThrow(/åpne nettet/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ redirect: "manual" });
    fetchMock.mockRestore();
  });

  it("følger videresendinger på det åpne nettet, høyst fem", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 301, headers: { location: "https://8.8.8.8/b" } }))
      .mockResolvedValueOnce(new Response("ok", { status: 200 }));
    expect(await (await outsideFetch("https://1.1.1.1/a")).text()).toBe("ok");
    expect(String(fetchMock.mock.calls[1][0])).toBe("https://8.8.8.8/b");
    fetchMock.mockReset();
    fetchMock.mockImplementation(async () => new Response(null, { status: 302, headers: { location: "https://1.1.1.1/igjen" } }));
    await expect(outsideFetch("https://1.1.1.1/")).rejects.toThrow(/videresendinger/);
    fetchMock.mockRestore();
  });
});
