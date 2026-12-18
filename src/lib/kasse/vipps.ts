import "server-only";

// Den åpne utgaven har ingen kasse: ingen betaling i Vipps hører til en.

export async function syncCashVipps(_reference: string): Promise<{ status: "failed"; message: string }> {
  return { status: "failed", message: "Kassen er ikke i bruk." };
}
