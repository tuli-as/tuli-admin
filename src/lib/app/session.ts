import "server-only";

// Den åpne utgaven har ingen mobilapp: ingen telefon er logget inn, og det er ingen å logge ut.

export interface AppDevice {
  enhet: string;
  email: string;
}

export async function appAdminDevice(): Promise<AppDevice | null> {
  return null;
}

export async function authUser(_email: string): Promise<{ id: string; name: string } | null> {
  return null;
}

export async function deleteAdminDevice(_enhet: string): Promise<void> {}
