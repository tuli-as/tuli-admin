import "server-only";
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

// Tilgangen «nett»: å hente fra og sende til andre tjenester. Eieren ser at pluginen gjør det, så `fetch` brukes ikke
// direkte (src/plugins/sdk-check.ts). Bare https til adresser på det åpne nettet, og den gir seg etter ti sekunder.
// Videresendinger følges her, høyst fem, og hver ny adresse sjekkes på samme måte, så en tjeneste ute ikke kan sende
// pluginen videre til Tulis egne maskiner eller nettverk (sikkerhetsgjennomgangen 2026-12-16).

const TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 5;

const PRIVATE = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const) PRIVATE.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [["::", 128], ["::1", 128], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8]] as const) PRIVATE.addSubnet(net, bits, "ipv6");

/** Om adressen er på det åpne nettet: ikke lokal, privat eller reservert. IPv4 skrevet som IPv6 sjekkes som IPv4. */
export function isPublicAddress(ip: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)?.[1];
  if (mapped) return isPublicAddress(mapped);
  const family = isIP(ip);
  if (!family) return false;
  return !PRIVATE.check(ip, family === 4 ? "ipv4" : "ipv6");
}

async function assertOutside(url: URL): Promise<void> {
  if (url.protocol !== "https:") throw new Error("Bare https-adresser");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (addresses.length === 0 || !addresses.every((a) => isPublicAddress(a.address))) throw new Error("Bare adresser på det åpne nettet");
}

export async function outsideFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const signal = init.signal ?? AbortSignal.timeout(TIMEOUT_MS);
  let next = new URL(url);
  let options: RequestInit = { cache: "no-store", ...init, signal, redirect: "manual" };
  for (let hop = 0; ; hop++) {
    await assertOutside(next);
    const response = await fetch(next, options);
    const location = response.headers.get("location");
    if (response.status < 300 || response.status >= 400 || !location) return response;
    if (hop >= MAX_REDIRECTS) throw new Error("For mange videresendinger");
    next = new URL(location, next);
    // 303, og 301/302 etter POST, blir GET uten innhold, som i nettleseren
    if (response.status === 303 || ((response.status === 301 || response.status === 302) && options.method && options.method.toUpperCase() !== "GET" && options.method.toUpperCase() !== "HEAD")) {
      options = { ...options, method: "GET", body: undefined };
    }
  }
}
