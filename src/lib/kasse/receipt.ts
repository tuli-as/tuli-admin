// Den åpne utgaven har ingen kasse, så ingen lager en kvittering. Formen er her fordi e-posten (src/lib/email/templates.ts)
// bruker den.

export interface Receipt {
  /** «Salgskvittering», «Returkvittering», with «Elektronisk» first when sent by e-mail */
  title: string;
  /** Printed in larger letters above everything (KF § 2-8-6): «KOPI» */
  mark: string | null;
  seller: { name: string; company: string; orgNumber: string; address: string; phone: string; email: string };
  register: string;
  nr: number;
  date: string;
  time: string;
  operator: string;
  customer: string;
  lines: { name: string; quantity: number; unitOre: number; discountOre: number; totalOre: number; vatRate: number; giftCard: boolean }[];
  vat: { rate: number; netOre: number; vatOre: number; grossOre: number }[];
  totalOre: number;
  /** Cash rounded to whole kroner: the sum of the rounding (0 without cash) */
  roundingOre: number;
  /** For cash, amountOre is the cash that changed hands; tendered and change when the customer paid cash */
  payments: { label: string; amountOre: number; reference: string; tenderedOre?: number; changeOre?: number }[];
  returnOf: number | null;
}

export function receiptText(_receipt: Receipt): string {
  throw new Error("Kassen er ikke med i den åpne utgaven.");
}
