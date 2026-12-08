import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import { Readable } from "node:stream";

/** Eroare aruncată când o adresă nu e publică / permisă (protecție SSRF). */
export class UnsafeUrlError extends Error {
  constructor(message = "Adresa introdusă nu este permisă pentru analiză.") {
    super(message);
    this.name = "UnsafeUrlError";
  }
}

const MAX_REDIRECTS = 3;
const ALLOWED_PORTS = new Set(["", "80", "443"]);

// ── Verificarea adreselor IP ────────────────────────────────────────────

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let n = 0;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const v = Number(p);
    if (v > 255) return null;
    n = n * 256 + v;
  }
  return n;
}

/** [adresă de bază, lungime prefix] — intervale nepublice IPv4. */
const BLOCKED_V4: Array<[string, number]> = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];

function isBlockedIPv4(ip: string): boolean {
  const n = ipv4ToInt(ip);
  if (n === null) return true; // ilizibil → refuzat
  return BLOCKED_V4.some(([base, bits]) => {
    const b = ipv4ToInt(base) as number;
    const size = 2 ** (32 - bits);
    return Math.floor(n / size) === Math.floor(b / size);
  });
}

/** Expandează o adresă IPv6 în 8 grupuri de 16 biți (sau null dacă e invalidă). */
function expandIPv6(ip: string): number[] | null {
  let addr = ip.split("%")[0].toLowerCase();
  // Forma cu IPv4 la coadă (::ffff:1.2.3.4)
  const lastColon = addr.lastIndexOf(":");
  const tail = addr.slice(lastColon + 1);
  if (tail.includes(".")) {
    const v4 = ipv4ToInt(tail);
    if (v4 === null) return null;
    const hi = Math.floor(v4 / 65536).toString(16);
    const lo = (v4 % 65536).toString(16);
    addr = `${addr.slice(0, lastColon + 1)}${hi}:${lo}`;
  }
  const halves = addr.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const rest = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  let groups: string[];
  if (halves.length === 2) {
    const missing = 8 - head.length - rest.length;
    if (missing < 1) return null;
    groups = [...head, ...Array(missing).fill("0"), ...rest];
  } else {
    groups = head;
  }
  if (groups.length !== 8) return null;
  const out: number[] = [];
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
    out.push(parseInt(g, 16));
  }
  return out;
}

function v4FromGroups(hi: number, lo: number): string {
  return `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
}

function isBlockedIPv6(ip: string): boolean {
  const g = expandIPv6(ip);
  if (!g) return true;
  const allZeroPrefix = g.slice(0, 5).every((x) => x === 0);
  // :: și ::1
  if (g.slice(0, 7).every((x) => x === 0) && (g[7] === 0 || g[7] === 1)) return true;
  // IPv4-mapped (::ffff:a.b.c.d) și IPv4-compatible (::a.b.c.d)
  if (allZeroPrefix && (g[5] === 0xffff || g[5] === 0)) {
    return isBlockedIPv4(v4FromGroups(g[6], g[7]));
  }
  // NAT64 (64:ff9b::/96) — verificăm IPv4-ul încorporat
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) {
    return isBlockedIPv4(v4FromGroups(g[6], g[7]));
  }
  // 6to4 (2002::/16) — IPv4 încorporat în grupurile 1–2
  if (g[0] === 0x2002) return isBlockedIPv4(v4FromGroups(g[1], g[2]));
  if ((g[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((g[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((g[0] & 0xffc0) === 0xfec0) return true; // fec0::/10 site-local (depășit)
  if ((g[0] & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  if (g[0] === 0x2001 && g[1] === 0x0db8) return true; // documentație
  if (g[0] === 0x2001 && g[1] === 0) return true; // Teredo
  return false;
}

/** true dacă adresa IP (v4/v6) NU e publică. */
export function isBlockedIp(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) return isBlockedIPv4(ip);
  if (family === 6) return isBlockedIPv6(ip);
  return true;
}

// ── Validarea URL-ului ──────────────────────────────────────────────────

function stripBrackets(host: string): string {
  return host.startsWith("[") && host.endsWith("]") ? host.slice(1, -1) : host;
}

/** Verificări sincrone pe URL (schemă, port, credențiale, nume gazdă). */
function checkUrlShape(raw: string | URL): URL {
  let url: URL;
  try {
    url = typeof raw === "string" ? new URL(raw) : new URL(raw.toString());
  } catch {
    throw new UnsafeUrlError();
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new UnsafeUrlError();
  if (!ALLOWED_PORTS.has(url.port)) throw new UnsafeUrlError();
  if (url.username || url.password) throw new UnsafeUrlError();

  const host = stripBrackets(url.hostname).toLowerCase().replace(/\.$/, "");
  if (!host) throw new UnsafeUrlError();

  if (net.isIP(host)) {
    // URL-ul normalizează formele zecimale/octale/hex la a.b.c.d; aici
    // verificăm adresa rezultată direct.
    if (isBlockedIp(host)) throw new UnsafeUrlError();
    return url;
  }
  // Nume de gazdă: refuzăm formele numerice ambigue (ex. „0x7f.1”) și
  // numele interne evidente. Rezoluția DNS e verificată separat.
  if (/^(0x[0-9a-f]+|\d+)$/i.test(host.split(".").pop() ?? "")) {
    throw new UnsafeUrlError();
  }
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".lan") ||
    !host.includes(".")
  ) {
    throw new UnsafeUrlError();
  }
  return url;
}

/**
 * Verifică că URL-ul este public: http/https, port 80/443, iar toate adresele
 * la care se rezolvă numele sunt publice. Aruncă UnsafeUrlError altfel.
 */
export async function assertPublicUrl(raw: string | URL): Promise<URL> {
  const url = checkUrlShape(raw);
  const host = stripBrackets(url.hostname);
  if (net.isIP(host)) return url;

  let addrs: Array<{ address: string; family: number }>;
  try {
    addrs = await dns.promises.lookup(host, { all: true });
  } catch {
    throw new UnsafeUrlError("Adresa introdusă nu a putut fi rezolvată.");
  }
  if (addrs.length === 0 || addrs.some((a) => isBlockedIp(a.address))) {
    throw new UnsafeUrlError();
  }
  return url;
}

// ── Fetch sigur ─────────────────────────────────────────────────────────

/**
 * `lookup` folosit la conectarea efectivă: re-validează adresele în momentul
 * conexiunii, deci un nume care se schimbă între verificare și conectare
 * (DNS rebinding) tot nu poate ajunge la o adresă internă.
 */
function safeLookup(
  hostname: string,
  options: dns.LookupOptions,
  callback: (
    err: NodeJS.ErrnoException | null,
    address: string | dns.LookupAddress[],
    family?: number
  ) => void
) {
  dns.lookup(hostname, { ...options, all: true }, (err, addrs) => {
    if (err) return callback(err, "", 0);
    const list = addrs as dns.LookupAddress[];
    if (list.length === 0 || list.some((a) => isBlockedIp(a.address))) {
      return callback(new UnsafeUrlError() as NodeJS.ErrnoException, "", 0);
    }
    if (options.all) return callback(null, list);
    callback(null, list[0].address, list[0].family);
  });
}

const NULL_BODY_STATUSES = new Set([101, 204, 205, 304]);

function requestOnce(
  url: URL,
  headers: Record<string, string>,
  signal?: AbortSignal | null
): Promise<http.IncomingMessage> {
  return new Promise((resolve, reject) => {
    const mod = url.protocol === "https:" ? https : http;
    const req = mod.request(
      url,
      {
        method: "GET",
        headers,
        lookup: safeLookup as unknown as net.LookupFunction,
        signal: signal ?? undefined,
      },
      resolve
    );
    req.on("error", reject);
    req.end();
  });
}

function toHeaders(raw: http.IncomingHttpHeaders): Headers {
  const h = new Headers();
  for (const [k, v] of Object.entries(raw)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) v.forEach((x) => h.append(k, x));
    else h.set(k, v);
  }
  return h;
}

/**
 * GET către un URL furnizat de utilizator, cu protecție SSRF: redirect-urile
 * sunt urmate manual (max. 3) și fiecare salt e validat cu assertPublicUrl,
 * iar conexiunea își re-verifică adresele la momentul conectării.
 * `response.url` conține URL-ul final.
 */
export async function safeFetch(
  input: string | URL,
  init: { headers?: Record<string, string>; signal?: AbortSignal | null } = {}
): Promise<Response> {
  let current = await assertPublicUrl(input);
  const headers = {
    ...(init.headers ?? {}),
    // fără compresie — corpul e citit cu limită de mărime
    "Accept-Encoding": "identity",
  };

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const incoming = await requestOnce(current, headers, init.signal);
    const status = incoming.statusCode ?? 0;
    const location = incoming.headers.location;

    if (status >= 300 && status < 400 && location) {
      incoming.resume(); // golim corpul redirect-ului
      if (hop === MAX_REDIRECTS) throw new UnsafeUrlError("Prea multe redirecționări.");
      let next: URL;
      try {
        next = new URL(location, current);
      } catch {
        throw new UnsafeUrlError();
      }
      current = await assertPublicUrl(next);
      continue;
    }

    const body = NULL_BODY_STATUSES.has(status)
      ? null
      : (Readable.toWeb(incoming) as unknown as ReadableStream<Uint8Array>);
    if (!body) incoming.resume();
    const res = new Response(body, {
      status,
      statusText: incoming.statusMessage ?? "",
      headers: toHeaders(incoming.headers),
    });
    Object.defineProperty(res, "url", { value: current.toString() });
    return res;
  }
  throw new UnsafeUrlError("Prea multe redirecționări.");
}

/** Citește cel mult `maxBytes` din corp (UTF-8) și oprește descărcarea. */
export async function readTextCapped(res: Response, maxBytes: number): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.byteLength;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return Buffer.concat(chunks).subarray(0, maxBytes).toString("utf8");
}
