import "server-only";
import { localPath } from "@/lib/safe-path";
import { redirect } from "next/navigation";
import { getAuth, isAuthConfigured } from "./server";

// Customer accounts use the same Neon Auth users as the admin; any logged-in user is a customer.

export interface CustomerUser {
  id: string;
  email: string;
  name: string;
  createdAt: Date;
  emailVerified: boolean;
}

export async function getCustomer(): Promise<CustomerUser | null> {
  if (!(await isAuthConfigured())) return null;
  const { data } = await (await getAuth()).getSession();
  const user = data?.user;
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    name: user.name || user.email.split("@")[0],
    createdAt: new Date(user.createdAt),
    emailVerified: Boolean(user.emailVerified),
  };
}

/** For account pages: redirects to the login page (and back afterwards) unless logged in. */
export async function requireCustomer(returnTo = "/konto"): Promise<CustomerUser> {
  const customer = await getCustomer();
  if (!customer) redirect(`/konto/logg-inn?neste=${encodeURIComponent(returnTo)}`);
  return customer;
}

/** Only allow redirects to our own pages after login */
export function safeReturnPath(value: string | null | undefined, fallback = "/konto"): string {
  return localPath(value, fallback);
}
