// A small client for Neon's API (https://console.neon.tech/api/v2), for setting up a new business
// automatically: its own project in Frankfurt, Neon Auth on the main branch, and the business's
// address as a trusted domain. NEON_API_KEY is an organisation key in the platform's environment
// (never per business, never printed). Neon answers 423 while an operation on the project is still
// running; those calls are tried again for up to a minute.

const BASE = "https://console.neon.tech/api/v2";
export const NEON_REGION = "aws-eu-central-1";

export interface NeonProject {
  projectId: string;
  branchId: string;
  /** Pooled, for the app (neon-http) */
  databaseUrl: string;
  /** Direct, for migrations */
  directUrl: string;
}

export interface NeonAuth {
  baseUrl: string;
  jwksUrl: string;
}

type Fetch = typeof fetch;

export class NeonApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

function apiKey(): string {
  const key = process.env.NEON_API_KEY;
  if (!key) throw new Error("NEON_API_KEY is not set");
  return key;
}

export async function neonRequest<T>(method: string, path: string, body?: unknown, { fetcher = fetch, waitMs = 60_000 }: { fetcher?: Fetch; waitMs?: number } = {}): Promise<T> {
  const until = Date.now() + waitMs;
  for (let attempt = 0; ; attempt++) {
    const res = await fetcher(`${BASE}${path}`, {
      method,
      headers: { Authorization: `Bearer ${apiKey()}`, "Content-Type": "application/json", Accept: "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status === 423 && Date.now() < until) {
      await new Promise((r) => setTimeout(r, Math.min(1000 * 2 ** attempt, 5000)));
      continue;
    }
    const text = await res.text();
    if (!res.ok) {
      // Neon's message only: never the request, which may hold a connection string
      let message = text.slice(0, 300);
      try {
        message = (JSON.parse(text) as { message?: string }).message ?? message;
      } catch {}
      throw new NeonApiError(`Neon ${method} ${path.split("?")[0]}: ${res.status} ${message}`, res.status);
    }
    return (text ? JSON.parse(text) : {}) as T;
  }
}

interface CreateProjectResponse {
  project: { id: string };
  branch: { id: string };
  connection_uris: { connection_uri: string; connection_parameters: { host: string; pooler_host: string } }[];
}

/** «postgresql://u:p@ep-x.eu-central-1.aws.neon.tech/neondb» with the pooler host instead */
export function pooledUrl(directUri: string, host: string, poolerHost: string): string {
  return directUri.replace(`@${host}`, `@${poolerHost}`);
}

export async function createProject(name: string, opts?: { fetcher?: Fetch }): Promise<NeonProject> {
  const r = await neonRequest<CreateProjectResponse>("POST", "/projects", { project: { name, region_id: NEON_REGION, pg_version: 17 } }, opts);
  const uri = r.connection_uris[0];
  if (!uri) throw new Error("Neon ga ingen adresse til databasen");
  const { host, pooler_host } = uri.connection_parameters;
  return { projectId: r.project.id, branchId: r.branch.id, directUrl: uri.connection_uri, databaseUrl: pooledUrl(uri.connection_uri, host, pooler_host) };
}

/** The project's main branch, for a project made in an earlier attempt */
export async function mainBranch(projectId: string, opts?: { fetcher?: Fetch }): Promise<string> {
  const r = await neonRequest<{ branches: { id: string; default?: boolean; primary?: boolean }[] }>("GET", `/projects/${projectId}/branches`, undefined, opts);
  const branch = r.branches.find((b) => b.default || b.primary) ?? r.branches[0];
  if (!branch) throw new Error("Prosjektet har ingen gren");
  return branch.id;
}

/** Turns Neon Auth on for the branch, or reads it when it is on already */
export async function enableAuth(projectId: string, branchId: string, opts?: { fetcher?: Fetch }): Promise<NeonAuth> {
  const path = `/projects/${projectId}/branches/${branchId}/auth`;
  try {
    const r = await neonRequest<{ base_url: string; jwks_url: string }>("POST", path, { auth_provider: "better_auth" }, opts);
    return { baseUrl: r.base_url, jwksUrl: r.jwks_url };
  } catch (error) {
    if (!(error instanceof NeonApiError) || error.status >= 500) throw error;
    const r = await neonRequest<{ base_url?: string; jwks_url?: string }>("GET", path, undefined, opts);
    if (!r.base_url) throw error;
    return { baseUrl: r.base_url, jwksUrl: r.jwks_url ?? "" };
  }
}

/** Lets the business's address use the login: «https://linde.tuli.no», without a trailing slash */
export async function addAuthDomain(projectId: string, branchId: string, origin: string, opts?: { fetcher?: Fetch }): Promise<void> {
  try {
    await neonRequest("POST", `/projects/${projectId}/branches/${branchId}/auth/domains`, { domain: origin.replace(/\/$/, ""), auth_provider: "better_auth" }, opts);
  } catch (error) {
    // Already there
    if (error instanceof NeonApiError && error.status === 409) return;
    throw error;
  }
}

export async function deleteProject(projectId: string, opts?: { fetcher?: Fetch }): Promise<void> {
  try {
    await neonRequest("DELETE", `/projects/${projectId}`, undefined, opts);
  } catch (error) {
    if (error instanceof NeonApiError && error.status === 404) return;
    throw error;
  }
}
