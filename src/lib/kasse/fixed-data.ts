import "server-only";

// Den åpne utgaven har ingen kasse: det er ingen journal å føre prisendringer i.

export type Snapshot = Record<string, { name: string; priceOre: number | null; vatRate: number | null }>;

export async function productSnapshot(_productId: number | null): Promise<Snapshot> {
  return {};
}

export async function serviceSnapshot(_serviceId: number): Promise<Snapshot> {
  return {};
}

export async function journalFixedDataChange(_before: Snapshot, _after: Snapshot, _operator: { name: string; email: string }): Promise<void> {}
