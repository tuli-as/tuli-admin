// Norwegian mobile numbers for offers by SMS: 8 digits starting with 4 or 9, with or without
// +47 / 0047 and spaces. Stored as "+4791234567".

export function normalizeMobile(input: string): string | null {
  const digits = input.replace(/[\s().-]/g, "").replace(/^(\+47|0047)/, "");
  return /^[49]\d{7}$/.test(digits) ? `+47${digits}` : null;
}

/** "+4791234567" → "912 34 567" */
export function formatMobile(phone: string): string {
  const d = phone.replace(/^\+47/, "");
  return d.length === 8 ? `${d.slice(0, 3)} ${d.slice(3, 5)} ${d.slice(5)}` : phone;
}
