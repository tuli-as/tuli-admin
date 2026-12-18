import "server-only";

// Den åpne utgaven har ingen journal: ingen time har et skjema.

export async function formStatus(_bookings: readonly { id: number }[]): Promise<Map<number, "mangler" | "sendt">> {
  return new Map();
}

export async function formLinkFor(_bookingId: number): Promise<string | null> {
  return null;
}
