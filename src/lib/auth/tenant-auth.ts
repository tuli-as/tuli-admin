import type { NextRequest, NextResponse } from "next/server";

// What the rest of the platform uses from a business's login, whichever runs it: the business's
// own Neon Auth, or Better Auth run by the platform (src/lib/auth/bedrift.ts). The same shape as
// Neon Auth's server object, so admin.ts, customer.ts and the pages need no change.

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
  image?: string | null;
  createdAt: Date | string;
}

export interface AuthSession {
  createdAt: Date | string;
  expiresAt: Date | string;
}

export type AuthError = { status?: number; code?: string; message?: string; statusText?: string } | null | undefined;
export type AuthResult = { data?: unknown; error?: AuthError };
type RouteHandler = (request: Request, context: { params: Promise<{ path: string[] }> }) => Promise<Response>;

export interface TenantAuth {
  kind: "neon" | "tuli";
  getSession(): Promise<{ data: { user: AuthUser; session: AuthSession } | null }>;
  signIn: { email(body: { email: string; password: string }): Promise<AuthResult> };
  signUp: { email(body: { name: string; email: string; password: string }): Promise<AuthResult> };
  signOut(): Promise<unknown>;
  updateUser(body: { name?: string }): Promise<unknown>;
  listAccounts(): Promise<{ data: unknown }>;
  handler(): { GET: RouteHandler; POST: RouteHandler };
  middleware(options: { loginUrl: string }): (request: NextRequest) => Promise<NextResponse>;
}
