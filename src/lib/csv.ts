// One cell in the CSV files admin downloads (members, newsletter, VAT report). A value that starts with = + - @ or a
// tab could run as a formula when the file is opened in Excel or Google Sheets, and names and e-mail addresses are
// typed by visitors (sikkerhetsgjennomgangen 2026-12-16), so it gets a ' in front. Numbers, also negative ones, are
// kept as they are. Pure code.

const FORMULA = /^[=+\-@\t\r]/;
const NUMBER = /^-?\d[\d\s]*([.,]\d+)?$/;

export function csvCell(value: string): string {
  const safe = FORMULA.test(value) && !NUMBER.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}
