import { siteConstants, type SiteConstants } from "@/lib/tenant/site-constants";
import { formatPrice } from "@/lib/utils";
import { orderVat } from "@/lib/vat";
import type { OrderWithItems } from "@/plugins/shop/api/orders";
import type { GiftCard } from "@/plugins/giftCards/api";
import type { Email } from "./send";
import { TULI_FOOTER_MARK } from "./levert-av";

// The e-mails the shop sends. Plain HTML with inline styles and tables, which is what e-mail
// programs handle reliably, plus a text version. Name, logo, address and wording come from the
// business (siteConstants), so each template is async.

const C = { bg: "#F6F3EC", card: "#FFFFFF", text: "#231E18", muted: "#6E665C", line: "#E6E0D5", brand: "#4F4434", soft: "#EFEAE1" };
const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const kr = (ore: number) => formatPrice(ore / 100).replace(/ /g, " ");
const orgNo = (site: SiteConstants) => site.ORG_NUMBER.replace(/(\d{3})(?=\d)/g, "$1 ");
/** The logo as a full address (it may be a path under public/) */
const logoUrl = (site: SiteConstants, base: string) => (site.LOGO.startsWith("http") ? site.LOGO : `${base}${site.LOGO}`);
const date = (d: Date) => new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Oslo" }).format(d);

function layout(site: SiteConstants, base: string, content: string, preheader: string): string {
  return `<!doctype html>
<html lang="nb"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background:${C.bg};">
<div style="display:none;max-height:0;overflow:hidden;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg};">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td align="center" style="padding-bottom:24px;"><a href="${base}">${site.LOGO ? `<img src="${logoUrl(site, base)}" width="88" alt="${esc(site.BRAND_NAME)}" style="display:block;border:0;width:88px;height:auto;">` : `<span style="font-family:${SERIF};font-size:26px;color:${C.text};text-decoration:none;">${esc(site.BRAND_NAME)}</span>`}</a></td></tr>
<tr><td style="background:${C.card};border-radius:16px;padding:32px 28px;font-family:${SANS};font-size:15px;line-height:1.55;color:${C.text};">
${content}
</td></tr>
<tr><td style="padding:20px 8px 0;font-family:${SANS};font-size:12px;line-height:1.6;color:${C.muted};text-align:center;">
${esc(site.COMPANY_NAME)} · Org.nr. ${orgNo(site)} MVA · ${esc(site.ADDRESS)}<br>
<a href="mailto:${site.EMAIL}" style="color:${C.muted};">${site.EMAIL}</a>${site.PHONE ? ` · ${esc(site.PHONE)}` : ""}
${TULI_FOOTER_MARK}
</td></tr>
</table></td></tr></table></body></html>`;
}

const h1 = (text: string) => `<h1 style="margin:0 0 8px;font-family:${SERIF};font-weight:normal;font-size:30px;line-height:1.2;color:${C.text};">${esc(text)}</h1>`;
const p = (html: string, style = "") => `<p style="margin:0 0 16px;${style}">${html}</p>`;
const button = (href: string, label: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 4px;"><tr><td style="background:${C.brand};border-radius:999px;"><a href="${href}" style="display:inline-block;padding:12px 24px;font-family:${SANS};font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;">${esc(label)}</a></td></tr></table>`;
const box = (html: string) => `<div style="margin:0 0 20px;padding:14px 16px;background:${C.soft};border-radius:12px;">${html}</div>`;

function row(label: string, value: string, opts: { bold?: boolean; small?: boolean; top?: boolean } = {}) {
  const style = `padding:${opts.top ? "10px" : "3px"} 0 3px;${opts.top ? `border-top:1px solid ${C.line};` : ""}${opts.bold ? "font-weight:600;" : ""}${
    opts.small ? `font-size:12px;color:${C.muted};` : ""
  }`;
  return `<tr><td style="${style}">${label}</td><td align="right" style="${style}white-space:nowrap;">${value}</td></tr>`;
}

/** Items and totals, as on the receipt on the site */
function orderTable(order: OrderWithItems, site: SiteConstants): string {
  const vat = orderVat(order);
  const items = order.items
    .map(
      (i) =>
        `<tr><td style="padding:8px 0;border-bottom:1px solid ${C.line};">${esc(i.name)}${i.variantName ? ` <span style="color:${C.muted};">– ${esc(i.variantName)}</span>` : ""}<br><span style="font-size:13px;color:${C.muted};">${i.quantity} × ${kr(i.unitPriceOre)}</span></td><td align="right" valign="top" style="padding:8px 0;border-bottom:1px solid ${C.line};white-space:nowrap;">${kr(i.unitPriceOre * i.quantity)}</td></tr>`
    )
    .join("");
  const totals = [
    row("Varer", kr(order.subtotalOre), { top: true }),
    row(order.shippingMethod === "pickup" ? esc(site.PICKUP_LABEL) : "Frakt", order.shippingOre === 0 ? "Gratis" : kr(order.shippingOre)),
    order.discountOre - order.bonusOre > 0
      ? row(`Rabatt${order.discountCode ? ` (${esc(order.discountCode)})` : ""}`, `−${kr(order.discountOre - order.bonusOre)}`)
      : "",
    order.bonusOre > 0 ? row("Bonus", `−${kr(order.bonusOre)}`) : "",
    row("Totalt", kr(vat.salesOre), { bold: true, top: true }),
    ...vat.byRate.map((part) => row(`Herav mva. (${part.rate} %)`, kr(part.vatOre), { small: true })),
    order.giftCardOre > 0 ? row(`Betalt med gavekort (${esc(order.giftCardCode)})`, kr(order.giftCardOre)) + row("Resten betalt", kr(order.totalOre)) : "",
  ].join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;font-size:14px;">${items}${totals}</table>`;
}

function deliveryText(order: OrderWithItems, site: SiteConstants): { title: string; detail: string } {
  if (order.shippingMethod === "pickup") return { title: site.PICKUP_LABEL, detail: `Vi gir beskjed når varene er klare. Adresse: ${site.ADDRESS}.` };
  const pp = order.pickupPoint;
  return pp
    ? { title: `Sendes til ${pp.name}`, detail: `${pp.address1}, ${pp.postcode} ${pp.city}. Vanligvis 2–7 dager. Posten/Bring sender SMS når pakken kan hentes.` }
    : {
        title: "Sendes til nærmeste hentested",
        detail: `Hentestedet nærmest ${order.addressLine1}, ${order.postalCode} ${order.city}. Vanligvis 2–7 dager. Posten/Bring sender SMS når pakken kan hentes.`,
      };
}

const itemsText = (order: OrderWithItems) => order.items.map((i) => `- ${i.quantity} × ${i.name}${i.variantName ? ` (${i.variantName})` : ""}: ${kr(i.unitPriceOre * i.quantity)}`).join("\n");

/** To the customer when the order is paid: confirmation and receipt */
export async function orderConfirmationEmail(order: OrderWithItems, base: string): Promise<Email> {
  const site = await siteConstants();
  const vat = orderVat(order);
  const delivery = deliveryText(order, site);
  const link = `${base}/bekreftelse?ordre=${order.publicId}`;
  const paidAt = date(order.paidAt ?? order.createdAt);
  const html = layout(
    site,
    base,
    `<p style="margin:0 0 6px;font-size:12px;letter-spacing:0.18em;text-transform:uppercase;color:${C.muted};">Ordre ${order.id}</p>
${h1("Takk for bestillingen!")}
${p(`Hei${order.name ? ` ${esc(order.name.split(" ")[0])}` : ""}, vi har mottatt betalingen og pakker varene dine.`, `color:${C.muted};`)}
${box(`<strong>${esc(delivery.title)}</strong><br><span style="font-size:14px;color:${C.muted};">${esc(delivery.detail)}</span>`)}
${orderTable(order, site)}
${order.bonusEarnOre > 0 ? p(`Du får <strong>${kr(order.bonusEarnOre)}</strong> i bonus når pakken er sendt.`, "font-size:14px;") : ""}
${button(link, "Se bestillingen")}
<p style="margin:24px 0 0;padding-top:16px;border-top:1px solid ${C.line};font-size:12px;line-height:1.6;color:${C.muted};">
Kvittering: ${esc(site.COMPANY_NAME)}, org.nr. ${orgNo(site)} MVA, ${esc(site.ADDRESS)}. Ordre ${order.id}, ${paidAt}.<br>
Du har 14 dagers angrerett på uåpnede produkter. Svar på denne e-posten hvis du lurer på noe.</p>`,
    `Ordre ${order.id}: ${kr(vat.salesOre)}. ${delivery.title}.`
  );
  const text = `Takk for bestillingen!

Ordre ${order.id}, ${paidAt}
${delivery.title}
${delivery.detail}

${itemsText(order)}

Totalt: ${kr(vat.salesOre)} (herav mva. ${vat.byRate.map((p) => `${p.rate} %: ${kr(p.vatOre)}`).join(", ")})${order.giftCardOre > 0 ? `\nBetalt med gavekort: ${kr(order.giftCardOre)}\nResten betalt: ${kr(order.totalOre)}` : ""}${
    order.bonusEarnOre > 0 ? `\n\nDu får ${kr(order.bonusEarnOre)} i bonus når pakken er sendt.` : ""
  }

Se bestillingen: ${link}

${site.COMPANY_NAME}, org.nr. ${orgNo(site)} MVA, ${site.ADDRESS}
Du har 14 dagers angrerett på uåpnede produkter.`;
  return { to: order.email, subject: `Takk for bestillingen – ordre ${order.id}`, html, text, replyTo: site.EMAIL };
}

/** To the business when an order is paid */
export async function newOrderNoticeEmail(order: OrderWithItems, base: string, to: string): Promise<Email> {
  const site = await siteConstants();
  const vat = orderVat(order);
  const delivery = deliveryText(order, site);
  const link = `${base}/admin/ordrer/${order.id}`;
  const count = order.items.reduce((n, i) => n + i.quantity, 0);
  const html = layout(
    site,
    base,
    `${h1(`Ny bestilling #${order.id}`)}
${p(`${esc(order.name || order.email)} har betalt <strong>${kr(vat.salesOre)}</strong> for ${count} ${count === 1 ? "vare" : "varer"}.`, `color:${C.muted};`)}
${box(`<strong>${esc(delivery.title)}</strong><br><span style="font-size:14px;color:${C.muted};">${
      order.pickupPoint ? esc(`${order.pickupPoint.address1}, ${order.pickupPoint.postcode} ${order.pickupPoint.city}`) : "Ikke valgt – Bring velger det nærmeste"
    }</span>`)}
${orderTable(order, site)}
${p(
  `<strong>Kunde</strong><br>${esc(order.name)}<br>${esc(order.addressLine1)}${order.addressLine2 ? `, ${esc(order.addressLine2)}` : ""}, ${esc(order.postalCode)} ${esc(order.city)}<br><a href="mailto:${esc(order.email)}" style="color:${C.brand};">${esc(order.email)}</a>${order.phone ? ` · ${esc(order.phone)}` : ""}`,
  "font-size:14px;"
)}
${button(link, "Åpne ordren og lag fraktetikett")}`,
    `${order.name || order.email}: ${kr(vat.salesOre)}`
  );
  const text = `Ny bestilling #${order.id}: ${kr(vat.salesOre)}

${itemsText(order)}

${delivery.title}
Kunde: ${order.name}, ${order.addressLine1}, ${order.postalCode} ${order.city}
${order.email}${order.phone ? `, ${order.phone}` : ""}

Åpne ordren: ${link}`;
  return { to, subject: `Ny bestilling #${order.id} – ${kr(vat.salesOre)}`, html, text, replyTo: order.email || undefined };
}

/** To the customer when the order is marked as sent */
export async function orderShippedEmail(
  order: OrderWithItems,
  base: string,
  trackingHref: string | null,
  bonus?: { earnedOre: number; balanceOre: number }
): Promise<Email> {
  const site = await siteConstants();
  const bonusText = bonus ? `Du har fått ${kr(bonus.earnedOre)} i bonus for kjøpet, og har nå ${kr(bonus.balanceOre)} å bruke i nettbutikken.` : "";
  const delivery = deliveryText(order, site);
  const link = trackingHref ?? `${base}/bekreftelse?ordre=${order.publicId}`;
  const html = layout(
    site,
    base,
    `<p style="margin:0 0 6px;font-size:12px;letter-spacing:0.18em;text-transform:uppercase;color:${C.muted};">Ordre ${order.id}</p>
${h1("Pakken din er på vei")}
${p("Vi har sendt bestillingen din. Posten/Bring sender deg en SMS når pakken er klar til å hentes.", `color:${C.muted};`)}
${box(`<strong>${esc(delivery.title)}</strong>${order.pickupPoint ? `<br><span style="font-size:14px;color:${C.muted};">${esc(`${order.pickupPoint.address1}, ${order.pickupPoint.postcode} ${order.pickupPoint.city}`)}</span>` : ""}${
      order.trackingNumber ? `<br><span style="font-size:14px;color:${C.muted};">Sporingsnummer: ${esc(order.trackingNumber)}</span>` : ""
    }`)}
${
  bonus
    ? p(`Du har fått <strong>${kr(bonus.earnedOre)}</strong> i bonus for kjøpet, og har nå <strong>${kr(bonus.balanceOre)}</strong> å bruke i nettbutikken.`, "font-size:14px;")
    : ""
}
${button(link, trackingHref ? "Spor pakken" : "Se bestillingen")}`,
    `Ordre ${order.id} er sendt.`
  );
  const text = `Pakken din er på vei

Ordre ${order.id} er sendt. ${delivery.title}.${order.trackingNumber ? `\nSporingsnummer: ${order.trackingNumber}` : ""}
${trackingHref ? `Spor pakken: ${trackingHref}` : `Se bestillingen: ${link}`}${bonusText ? `\n\n${bonusText}` : ""}`;
  return { to: order.email, subject: `Pakken din er på vei – ordre ${order.id}`, html, text, replyTo: site.EMAIL };
}

/** To the customer when an order to be picked up is marked as ready */
export async function orderReadyForPickupEmail(order: OrderWithItems, base: string, bonus?: { earnedOre: number; balanceOre: number }): Promise<Email> {
  const site = await siteConstants();
  const bonusText = bonus ? `Du har fått ${kr(bonus.earnedOre)} i bonus for kjøpet, og har nå ${kr(bonus.balanceOre)} å bruke i nettbutikken.` : "";
  const link = `${base}/bekreftelse?ordre=${order.publicId}`;
  const html = layout(
    site,
    base,
    `<p style="margin:0 0 6px;font-size:12px;letter-spacing:0.18em;text-transform:uppercase;color:${C.muted};">Ordre ${order.id}</p>
${h1("Bestillingen din er klar til henting")}
${p(`Velkommen innom! Lurer du på når det passer å komme, ring oss på ${esc(site.PHONE)}.`, `color:${C.muted};`)}
${box(`<strong>${esc(site.PICKUP_LABEL)}</strong><br><span style="font-size:14px;color:${C.muted};">${esc(site.ADDRESS)}</span>`)}
${
  bonus
    ? p(`Du har fått <strong>${kr(bonus.earnedOre)}</strong> i bonus for kjøpet, og har nå <strong>${kr(bonus.balanceOre)}</strong> å bruke i nettbutikken.`, "font-size:14px;")
    : ""
}
${button(link, "Se bestillingen")}`,
    `Ordre ${order.id} er klar til henting.`
  );
  const text = `Bestillingen din er klar til henting

Ordre ${order.id} er klar. Velkommen innom!
${site.PICKUP_LABEL}, ${site.ADDRESS}
Lurer du på når det passer å komme, ring oss på ${site.PHONE}.
Se bestillingen: ${link}${bonusText ? `\n\n${bonusText}` : ""}`;
  return { to: order.email, subject: `Klar til henting – ordre ${order.id}`, html, text, replyTo: site.EMAIL };
}

/** To the buyer of a gift card */
export async function giftCardEmail(card: GiftCard, base: string, bonus: GiftCard | null = null): Promise<Email> {
  const site = await siteConstants();
  const link = `${base}/gavekort/kort/${card.publicId}`;
  const validUntil = card.expiresAt ? date(card.expiresAt) : `${site.GIFT_CARD_VALID_YEARS} år`;
  // Gift card campaign: the buyer's own bonus card, apart from the one they give away
  const bonusLink = bonus ? `${base}/gavekort/kort/${bonus.publicId}` : "";
  const bonusValid = bonus?.expiresAt ? date(bonus.expiresAt) : `${site.GIFT_CARD_VALID_YEARS} år`;
  const bonusHtml = bonus
    ? `${h1("Og en bonus til deg")}
${p(`Fordi du kjøpte gavekort i kampanjen, får du et eget gavekort på ${kr(bonus.amountOre)}. Det er ditt, og kan brukes på samme måte.`, `color:${C.muted};`)}
${box(`Bonusgavekort: <strong>${kr(bonus.amountOre)}</strong><br>Kode: <strong style="font-family:'SFMono-Regular',Menlo,Consolas,monospace;letter-spacing:0.08em;">${esc(bonus.code)}</strong><br>Gyldig til ${esc(bonusValid)}`)}
${button(bonusLink, "Åpne bonusgavekortet")}`
    : "";
  const html = layout(
    site,
    base,
    `${h1("Gavekortet ditt er klart")}
${p(`Takk for kjøpet! Her er gavekortet${card.recipientName ? ` til ${esc(card.recipientName)}` : ""}. Skriv det ut eller send lenken videre.`, `color:${C.muted};`)}
<div style="margin:0 0 20px;padding:24px;background:${C.brand};border-radius:14px;color:#FFFFFF;text-align:center;">
<div style="font-size:12px;letter-spacing:0.2em;text-transform:uppercase;opacity:0.8;">Gavekort</div>
<div style="margin:6px 0 10px;font-family:${SERIF};font-size:36px;">${kr(card.amountOre)}</div>
<div style="font-family:'SFMono-Regular',Menlo,Consolas,monospace;font-size:18px;letter-spacing:0.08em;">${esc(card.code)}</div>
<div style="margin-top:10px;font-size:12px;opacity:0.8;">Gyldig til ${esc(validUntil)}</div>
</div>
${card.message ? box(`<em>«${esc(card.message)}»</em>`) : ""}
${p(esc(site.GIFT_CARD_USAGE), "font-size:14px;")}
${button(link, "Åpne gavekortet")}
${bonusHtml}`,
    `Gavekort på ${kr(card.amountOre)}: ${card.code}${bonus ? ` + bonus ${kr(bonus.amountOre)}` : ""}`
  );
  const text = `Gavekortet ditt er klart

Beløp: ${kr(card.amountOre)}
Kode: ${card.code}
Gyldig til ${validUntil}
${card.message ? `\n«${card.message}»\n` : ""}
${site.GIFT_CARD_USAGE}
Åpne gavekortet: ${link}${
    bonus
      ? `

Og en bonus til deg: et eget gavekort på ${kr(bonus.amountOre)}
Kode: ${bonus.code}
Gyldig til ${bonusValid}
Åpne bonusgavekortet: ${bonusLink}`
      : ""
  }`;
  return {
    to: card.buyerEmail,
    subject: `Gavekortet ditt fra ${site.BRAND_NAME} – ${kr(card.amountOre)}${bonus ? ` (+ ${kr(bonus.amountOre)} i bonus)` : ""}`,
    html,
    text,
    replyTo: site.EMAIL,
  };
}

/** To the business when a gift card is bought online */
export async function giftCardNoticeEmail(card: GiftCard, base: string, to: string, bonus: GiftCard | null = null): Promise<Email> {
  const site = await siteConstants();
  const link = `${base}/admin/gavekort`;
  const html = layout(
    site,
    base,
    `${h1(`Gavekort solgt – ${kr(card.amountOre)}`)}
${p(`${esc(card.buyerName || card.buyerEmail)} kjøpte et gavekort${card.recipientName ? ` til ${esc(card.recipientName)}` : ""}.`, `color:${C.muted};`)}
${box(`Kode: <strong>${esc(card.code)}</strong>${bonus ? `<br>Bonusgavekort fra kampanjen: ${kr(bonus.amountOre)} (${esc(bonus.code)})` : ""}`)}
${button(link, "Se gavekort i admin")}`,
    `${card.buyerName || card.buyerEmail}: ${kr(card.amountOre)}`
  );
  const text = `Gavekort solgt: ${kr(card.amountOre)}
Kjøper: ${card.buyerName} ${card.buyerEmail}
Kode: ${card.code}${bonus ? `
Bonusgavekort fra kampanjen: ${kr(bonus.amountOre)} (${bonus.code})` : ""}
${link}`;
  return { to, subject: `Gavekort solgt – ${kr(card.amountOre)}`, html, text, replyTo: card.buyerEmail || undefined };
}

/** To the customer when the shop cancels a paid order and refunds it */
export async function orderCancelledEmail(order: OrderWithItems, base: string): Promise<Email> {
  const site = await siteConstants();
  const refund = [
    order.totalOre > 0 ? `${kr(order.totalOre)} betales tilbake til betalingsmåten du brukte. Det tar vanligvis 3–10 dager før pengene er på kontoen.` : "",
    order.giftCardOre > 0 ? `${kr(order.giftCardOre)} er lagt tilbake på gavekortet ${order.giftCardCode}.` : "",
  ].filter(Boolean);
  const html = layout(
    site,
    base,
    `<p style="margin:0 0 6px;font-size:12px;letter-spacing:0.18em;text-transform:uppercase;color:${C.muted};">Ordre ${order.id}</p>
${h1("Bestillingen er kansellert")}
${p("Vi har kansellert bestillingen din.", `color:${C.muted};`)}
${box(refund.map(esc).join("<br>"))}
${orderTable(order, site)}
${p("Har du spørsmål? Svar på denne e-posten.", "font-size:14px;")}`,
    `Ordre ${order.id} er kansellert.`
  );
  const text = `Bestillingen er kansellert

Ordre ${order.id} er kansellert.
${refund.join("\n")}

${itemsText(order)}

Har du spørsmål? Svar på denne e-posten.`;
  return { to: order.email, subject: `Bestillingen er kansellert – ordre ${order.id}`, html, text, replyTo: site.EMAIL };
}

/** Editor HTML (already cleaned) with the inline styles e-mail programs need, and full links */
function emailBodyHtml(html: string, base: string): string {
  const styles: Record<string, string> = {
    h2: `margin:28px 0 10px;font-family:${SERIF};font-weight:normal;font-size:24px;line-height:1.25;color:${C.text};`,
    h3: `margin:22px 0 8px;font-size:16px;font-weight:600;color:${C.text};`,
    p: "margin:0 0 14px;",
    ul: "margin:0 0 14px;padding-left:22px;",
    ol: "margin:0 0 14px;padding-left:22px;",
    li: "margin:0 0 6px;",
    a: `color:${C.brand};text-decoration:underline;`,
    blockquote: `margin:0 0 14px;padding-left:16px;border-left:2px solid ${C.line};font-family:${SERIF};font-size:19px;font-style:italic;`,
    img: "display:block;max-width:100%;height:auto;border-radius:12px;",
    hr: `border:0;border-top:1px solid ${C.line};margin:24px 0;`,
  };
  return html
    .replace(/(href|src)="\/(?!\/)/g, `$1="${base}/`)
    .replace(/<(h2|h3|p|ul|ol|li|a|blockquote|img|hr)(\s[^>]*)?(\/?)>/g, (_m, tag: string, attrs = "", self: string) =>
      `<${tag}${attrs} style="${styles[tag]}"${self}>`
    );
}

export interface NewsletterContent {
  subject: string;
  preheader: string;
  image: string;
  body: string;
  buttonLabel: string;
  buttonUrl: string;
}

/** A newsletter to one club member */
export async function newsletterEmail(
  n: NewsletterContent,
  base: string,
  to: string,
  unsubscribe: { page: string; oneClick: string }
): Promise<Email> {
  const site = await siteConstants();
  const buttonHref = n.buttonUrl.startsWith("/") ? `${base}${n.buttonUrl}` : n.buttonUrl;
  const html = layout(
    site,
    base,
    `${n.image ? `<img src="${esc(n.image)}" alt="" width="504" style="display:block;width:100%;height:auto;border-radius:12px;margin:0 0 24px;">` : ""}
${h1(n.subject)}
<div style="margin-top:16px;">${emailBodyHtml(n.body, base)}</div>
${n.buttonLabel && buttonHref ? button(buttonHref, n.buttonLabel) : ""}
<p style="margin:28px 0 0;padding-top:16px;border-top:1px solid ${C.line};font-size:12px;line-height:1.6;color:${C.muted};">
Du får denne e-posten fordi du er medlem i ${esc(site.CLUB_NAME || site.BRAND_NAME)}. <a href="${esc(unsubscribe.page)}" style="color:${C.muted};">Meld deg av nyhetsbrevet</a>.</p>`,
    n.preheader || n.subject
  );
  const text = `${n.subject}

${n.body
  .replace(/<li[^>]*>/g, "- ")
  .replace(/<\/(p|h2|h3|li|blockquote)>/g, "\n")
  .replace(/<br\s*\/?>/g, "\n")
  .replace(/<[^>]+>/g, "")
  .replace(/&nbsp;/g, " ")
  .replace(/&amp;/g, "&")
  .replace(/\n{3,}/g, "\n\n")
  .trim()}
${n.buttonLabel && buttonHref ? `\n${n.buttonLabel}: ${buttonHref}\n` : ""}
Meld deg av: ${unsubscribe.page}`;
  return {
    to,
    subject: n.subject,
    html,
    text,
    replyTo: site.EMAIL,
    headers: { "List-Unsubscribe": `<${unsubscribe.oneClick}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}

/** The link to confirm a sign-up for the newsletter (src/lib/newsletter.ts) */
export async function newsletterConfirmEmail(to: string, link: string, base: string): Promise<Email> {
  const site = await siteConstants();
  const html = layout(
    site,
    base,
    `${h1("Bekreft påmeldingen")}
${p(`Noen, forhåpentlig du, meldte ${esc(to)} på nyhetsbrevet til ${esc(site.BRAND_NAME)}. Trykk på knappen for å bekrefte.`)}
${button(link, "Bekreft påmeldingen")}
${p(`Lenken virker i 7 dager. Var det ikke deg, trenger du ikke gjøre noe: uten bekreftelse får du ingen nyhetsbrev fra oss.`, `color:${C.muted};font-size:13px;margin-top:16px;`)}`,
    "Trykk på knappen for å få nyhetsbrevet"
  );
  const text = `Bekreft påmeldingen

Noen, forhåpentlig du, meldte ${to} på nyhetsbrevet til ${site.BRAND_NAME}. Åpne lenken for å bekrefte:
${link}

Lenken virker i 7 dager. Var det ikke deg, trenger du ikke gjøre noe: uten bekreftelse får du ingen nyhetsbrev fra oss.`;
  return { to, subject: `Bekreft påmeldingen til nyhetsbrevet fra ${site.BRAND_NAME}`, html, text };
}

export interface NewSignup {
  name: string;
  email: string;
  createdAt: Date;
  /** Joined the customer club when signing up */
  member: boolean;
  /** Also said yes to offers by SMS */
  sms: boolean;
}

/** To the business when someone creates a customer account (one e-mail per account) */
export async function newSignupNoticeEmail(user: NewSignup, base: string, to: string): Promise<Email> {
  const site = await siteConstants();
  const link = `${base}/admin/kunder`;
  const club = user.member ? `Ble med i kundeklubben${user.sms ? ", og vil ha tilbud på SMS" : ""}.` : "Ikke medlem av kundeklubben.";
  const html = layout(
    site,
    base,
    `${h1("Ny kunde registrert")}
${p(`${esc(user.name || user.email)} opprettet en konto på nettsiden ${esc(date(user.createdAt))}.`, `color:${C.muted};`)}
${box(`<strong>${esc(user.name)}</strong><br><a href="mailto:${esc(user.email)}" style="color:${C.text};">${esc(user.email)}</a><br><span style="color:${C.muted};">${esc(club)}</span>`)}
${button(link, "Se kunder i admin")}`,
    `${user.name || user.email} har opprettet en konto`
  );
  const text = `Ny kunde registrert
${user.name} ${user.email}
${club}
${link}`;
  return { to, subject: `Ny kunde: ${user.name || user.email}`, html, text, replyTo: user.email };
}

// Booking (module booking): confirmation, change, cancellation and the clinic's notice

export interface BookingEmail {
  publicId: string;
  serviceName: string;
  staffName: string;
  startsAt: Date;
  endsAt: Date;
  priceOre: number;
  payment: "clinic" | "online";
  paidOre: number;
  giftCardOre: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  message: string;
  /** The self-declaration to fill in before the appointment (src/lib/journal/forms.ts), when there is one */
  formPath?: string | null;
}

/** The box asking for the self-declaration, in the confirmation and the reminder */
const formBox = (b: BookingEmail, base: string) =>
  b.formPath ? `${box(`<strong>Fyll ut egenerklæringen før timen.</strong> Det tar et par minutter, og vi går gjennom den med deg.`)}${button(`${base}${b.formPath}`, "Fyll ut egenerklæringen")}` : "";
const formText = (b: BookingEmail, base: string) => (b.formPath ? `\nFyll ut egenerklæringen før timen: ${base}${b.formPath}\n` : "");

const bookingWhen = (b: BookingEmail) => {
  const day = new Intl.DateTimeFormat("nb-NO", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Oslo" }).format(b.startsAt);
  const t = (d: Date) => new Intl.DateTimeFormat("nb-NO", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" }).format(d);
  return `${day.charAt(0).toUpperCase()}${day.slice(1)}, kl. ${t(b.startsAt)}–${t(b.endsAt)}`;
};

function bookingTable(b: BookingEmail, site: SiteConstants): string {
  const pay = b.payment === "online" ? `Betalt på nett: ${kr(b.paidOre + b.giftCardOre)}${b.giftCardOre > 0 ? " (med gavekort)" : ""}` : `Betales ${site.WORDS.atPlace}: ${kr(b.priceOre)}`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;font-size:14px;">
${row(site.WORDS.Service, esc(b.serviceName))}
${row("Tid", esc(bookingWhen(b)))}
${b.staffName ? row(site.WORDS.Staff, esc(b.staffName)) : ""}
${row("Sted", esc(site.ADDRESS))}
${row("Betaling", esc(pay), { top: true })}
</table>`;
}

const bookingText = (b: BookingEmail, site: SiteConstants) =>
  `${b.serviceName}\n${bookingWhen(b)}${b.staffName ? `\n${site.WORDS.Staff}: ${b.staffName}` : ""}\nSted: ${site.ADDRESS}\n${
    b.payment === "online" ? `Betalt på nett: ${kr(b.paidOre + b.giftCardOre)}` : `Betales ${site.WORDS.atPlace}: ${kr(b.priceOre)}`
  }`;

export async function bookingConfirmationEmail(b: BookingEmail, base: string, cancelHours: number): Promise<Email> {
  const site = await siteConstants();
  const calendar = `${base}/api/booking/kalender?id=${b.publicId}`;
  const cancel = cancelHours > 0 ? `Du kan avbestille selv under Mine timer fram til ${cancelHours} timer før.` : "Du kan avbestille selv under Mine timer.";
  const html = layout(
    site,
    base,
    `${h1("Timen er bestilt")}
${p(`Hei ${esc(b.customerName)}, vi gleder oss til å se deg.`, `color:${C.muted};`)}
${bookingTable(b, site)}
${formBox(b, base)}
${button(`${base}/konto/timer`, "Mine timer")}
${p(`<a href="${calendar}" style="color:${C.brand};">Legg timen i kalenderen</a>`, "font-size:14px;margin-top:12px;")}
${p(`${esc(cancel)} Har du spørsmål, svar på denne e-posten eller ring ${esc(site.PHONE)}.`, "font-size:14px;")}`,
    `${b.serviceName}, ${bookingWhen(b)}`
  );
  const text = `Timen er bestilt

${bookingText(b, site)}

${formText(b, base)}
Mine timer: ${base}/konto/timer
Legg i kalenderen: ${calendar}

${cancel}`;
  return { to: b.customerEmail, subject: `Timen er bestilt – ${b.serviceName}`, html, text, replyTo: site.EMAIL };
}

export async function bookingMovedEmail(b: BookingEmail, base: string): Promise<Email> {
  const site = await siteConstants();
  const calendar = `${base}/api/booking/kalender?id=${b.publicId}`;
  const html = layout(
    site,
    base,
    `${h1("Timen er flyttet")}
${p("Timen din har fått ny tid.", `color:${C.muted};`)}
${bookingTable(b, site)}
${button(`${base}/konto/timer`, "Mine timer")}
${p(`<a href="${calendar}" style="color:${C.brand};">Legg den nye tiden i kalenderen</a>`, "font-size:14px;margin-top:12px;")}
${p(`Passer ikke tiden? Svar på denne e-posten eller ring ${esc(site.PHONE)}.`, "font-size:14px;")}`,
    `Ny tid: ${bookingWhen(b)}`
  );
  const text = `Timen er flyttet

${bookingText(b, site)}

Legg i kalenderen: ${calendar}`;
  return { to: b.customerEmail, subject: `Ny tid – ${b.serviceName}`, html, text, replyTo: site.EMAIL };
}

export async function bookingCancelledEmail(b: BookingEmail, base: string, refundOre: number): Promise<Email> {
  const site = await siteConstants();
  const refund = refundOre > 0 ? `${kr(refundOre)} betales tilbake til betalingsmåten du brukte. Det tar vanligvis 3–10 dager.` : "";
  const html = layout(
    site,
    base,
    `${h1("Timen er avbestilt")}
${p(`${esc(b.serviceName)}, ${esc(bookingWhen(b))}.`, `color:${C.muted};`)}
${refund ? box(esc(refund)) : ""}
${button(`${base}/bestill`, "Bestill ny time")}
${p("Har du spørsmål? Svar på denne e-posten.", "font-size:14px;margin-top:12px;")}`,
    `${b.serviceName} er avbestilt.`
  );
  const text = `Timen er avbestilt

${b.serviceName}, ${bookingWhen(b)}.
${refund}

Bestill ny time: ${base}/bestill`;
  return { to: b.customerEmail, subject: `Timen er avbestilt – ${b.serviceName}`, html, text, replyTo: site.EMAIL };
}

export async function newBookingNoticeEmail(b: BookingEmail, base: string, to: string): Promise<Email> {
  const site = await siteConstants();
  const html = layout(
    site,
    base,
    `${h1("Ny time bestilt på nett")}
${bookingTable(b, site)}
${p(`${esc(b.customerName)}${b.customerPhone ? ` · ${esc(b.customerPhone)}` : ""}${b.customerEmail ? ` · ${esc(b.customerEmail)}` : ""}`)}
${b.message ? box(esc(b.message)) : ""}
${button(`${base}/admin/booking`, "Åpne kalenderen")}`,
    `${b.customerName}: ${b.serviceName}, ${bookingWhen(b)}`
  );
  const text = `Ny time bestilt på nett

${bookingText(b, site)}
${b.customerName} ${b.customerPhone} ${b.customerEmail}
${b.message}

${base}/admin/booking`;
  return { to, subject: `Ny time: ${b.customerName}, ${bookingWhen(b)}`, html, text };
}

/** The customer cancelled on the web (Ryan 2026-11-30: the clinic heard of it only through the Tuli app) */
export async function bookingCancelledNoticeEmail(b: BookingEmail, base: string, to: string, refundOre: number): Promise<Email> {
  const site = await siteConstants();
  const refund = refundOre > 0 ? `${kr(refundOre)} er betalt tilbake.` : "";
  const html = layout(
    site,
    base,
    `${h1("Time avbestilt av kunden")}
${p("Tiden er ledig igjen, og kan bestilles av andre.", `color:${C.muted};`)}
${bookingTable(b, site)}
${p(`${esc(b.customerName)}${b.customerPhone ? ` · ${esc(b.customerPhone)}` : ""}${b.customerEmail ? ` · ${esc(b.customerEmail)}` : ""}`)}
${refund ? p(esc(refund)) : ""}
${button(`${base}/admin/booking?dag=${new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Oslo" }).format(b.startsAt)}`, "Åpne kalenderen")}`,
    `${b.customerName}: ${b.serviceName}, ${bookingWhen(b)}`
  );
  const text = `Time avbestilt av kunden

${bookingText(b, site)}
${b.customerName} ${b.customerPhone} ${b.customerEmail}
${refund}

${base}/admin/booking`;
  return { to, subject: `Avbestilt: ${b.customerName}, ${bookingWhen(b)}`, html, text };
}

export async function bookingReminderEmail(b: BookingEmail, base: string, cancelHours: number): Promise<Email> {
  const site = await siteConstants();
  const calendar = `${base}/api/booking/kalender?id=${b.publicId}`;
  const html = layout(
    site,
    base,
    `${h1("Påminnelse om timen din")}
${p(`Hei ${esc(b.customerName)}, vi minner om timen din.`, `color:${C.muted};`)}
${bookingTable(b, site)}
${formBox(b, base)}
${button(`${base}/konto/timer`, "Mine timer")}
${p(`<a href="${calendar}" style="color:${C.brand};">Legg timen i kalenderen</a>`, "font-size:14px;margin-top:12px;")}
${p(`Kan du ikke komme? Gi beskjed så snart du kan${cancelHours > 0 ? `, senest ${cancelHours} timer før` : ""}: svar på denne e-posten eller ring ${esc(site.PHONE)}.`, "font-size:14px;")}`,
    `${b.serviceName}, ${bookingWhen(b)}`
  );
  const text = `Påminnelse om timen din

${bookingText(b, site)}
${formText(b, base)}
Kan du ikke komme? Svar på denne e-posten eller ring ${site.PHONE}.`;
  return { to: b.customerEmail, subject: `Påminnelse: ${b.serviceName}, ${bookingWhen(b)}`, html, text, replyTo: site.EMAIL };
}

export async function bookingFeeEmail(b: BookingEmail, base: string, feeOre: number, payUrl: string, reason: "no_show" | "late"): Promise<Email> {
  const site = await siteConstants();
  const why = reason === "no_show" ? "Du kom ikke til timen din" : "Timen ble avbestilt for sent";
  const html = layout(
    site,
    base,
    `${h1(why)}
${p(`${esc(b.serviceName)}, ${esc(bookingWhen(b))}.`, `color:${C.muted};`)}
${p(`Etter vilkårene for timebestilling er gebyret ${esc(kr(feeOre))}. Du kan betale det her:`)}
${button(payUrl, `Betal ${kr(feeOre)}`)}
${p("Mener du at dette er feil? Svar på denne e-posten, så ser vi på det.", "font-size:14px;margin-top:12px;")}`,
    `Gebyr ${kr(feeOre)} for ${b.serviceName}`
  );
  const text = `${why}

${b.serviceName}, ${bookingWhen(b)}.
Gebyret er ${kr(feeOre)}. Betal her: ${payUrl}

Mener du at dette er feil? Svar på denne e-posten.`;
  return { to: b.customerEmail, subject: `Gebyr for timen ${bookingWhen(b)}`, html, text, replyTo: site.EMAIL };
}

/** «Elektronisk salgskvittering» from the cash register (src/lib/kasse/receipt.ts), when the customer wants it on e-mail */
export async function receiptEmail(r: import("@/lib/kasse/receipt").Receipt, to: string): Promise<Email> {
  const site = await siteConstants();
  const base = site.SITE_URL;
  const lines = r.lines
    .map((l) => row(`${l.quantity} × ${esc(l.name)}${l.discountOre ? ` <span style="color:${C.muted};">(rabatt −${kr(l.discountOre)})</span>` : ""}`, kr(l.totalOre)))
    .join("");
  const vat = r.vat.map((v) => row(v.rate === 0 ? "Utenfor MVA / fritatt" : `MVA ${v.rate} % av ${kr(v.netOre)}`, kr(v.rate === 0 ? v.grossOre : v.vatOre), { small: true })).join("");
  const pay =
    (r.roundingOre ? row("Øreavrunding", kr(r.roundingOre), { small: true }) : "") +
    r.payments
      .map(
        (p) =>
          row(esc(p.label) + (p.reference ? ` <span style="color:${C.muted};">Ref. ${esc(p.reference)}</span>` : ""), kr(p.amountOre), { small: true }) +
          (p.tenderedOre ? row("Mottatt", kr(p.tenderedOre), { small: true }) + row("Tilbake", kr(p.changeOre ?? 0), { small: true }) : "")
      )
      .join("");
  const html = layout(
    site,
    base,
    `<p style="margin:0 0 6px;font-size:12px;letter-spacing:0.18em;text-transform:uppercase;color:${C.muted};">${esc(r.title)}</p>
${h1(`Kvittering nr. ${r.nr}`)}
${p(`${esc(r.date)} kl. ${esc(r.time)} · Kasse ${esc(r.register)} · Betjent av ${esc(r.operator)}`, `color:${C.muted};font-size:14px;`)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;font-size:14px;">
${lines}
${row("Totalt", kr(r.totalOre), { bold: true, top: true })}
${vat}
${pay}
</table>
${p(`${esc(r.seller.company || r.seller.name)} · Org.nr. ${r.seller.orgNumber.replace(/(\d{3})(?=\d)/g, "$1 ")} MVA · ${esc(r.seller.address)}`, `font-size:12px;color:${C.muted};`)}`,
    `${r.title} nr. ${r.nr}`
  );
  const { receiptText } = await import("@/lib/kasse/receipt");
  return { to, subject: `${r.title} nr. ${r.nr} – ${site.BRAND_NAME}`, html, text: receiptText(r), replyTo: site.EMAIL };
}

// ---- Kurs og arrangementer (src/lib/courses, docs/kurs.md) ----

export interface CourseEmail {
  kind: "bekreftet" | "venteliste" | "tilbud" | "avmeldt" | "paminnelse" | "varsel" | "avlyst";
  to: string;
  courseTitle: string;
  slug: string;
  customerName: string;
  /** The sessions it covers, in order */
  sessions: { startsAt: Date; endsAt: Date }[];
  location: string;
  paidOre: number;
  refundOre?: number;
  /** For an offer: the payment link and its deadline */
  payUrl?: string;
  offerUntil?: Date;
  /** Until when the participant can cancel with the money back */
  cancelUntil?: Date | null;
  /** The participant's own page, to see and cancel */
  myUrl?: string;
}

const courseWhen = (d: Date, e: Date) => {
  const day = new Intl.DateTimeFormat("nb-NO", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Oslo" }).format(d);
  const t = (x: Date) => new Intl.DateTimeFormat("nb-NO", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" }).format(x);
  return `${day.charAt(0).toUpperCase()}${day.slice(1)} kl. ${t(d)}–${t(e)}`;
};
const deadline = (d: Date) => new Intl.DateTimeFormat("nb-NO", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" }).format(d);

export async function courseEmail(c: CourseEmail, base: string): Promise<Email> {
  const site = await siteConstants();
  const when = c.sessions.map((s) => courseWhen(s.startsAt, s.endsAt));
  const whenHtml = when.length > 1 ? `<ul style="margin:0 0 16px;padding-left:20px;">${when.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : p(esc(when[0] ?? ""), `color:${C.muted};`);
  const place = c.location ? p(`Sted: ${esc(c.location)}`, `color:${C.muted};`) : "";
  // Money back only when something was paid (a free course has nothing to give back)
  const cancel = c.cancelUntil ? `Kan du ikke komme, melder du deg av innen ${deadline(c.cancelUntil)}${c.paidOre > 0 ? ", så får du pengene tilbake" : ""}.` : "";
  const parts: Record<CourseEmail["kind"], { title: string; subject: string; body: string; text: string }> = {
    bekreftet: {
      title: "Du er påmeldt",
      subject: `Du er påmeldt: ${c.courseTitle}`,
      body: `${box(esc(c.paidOre > 0 ? `Betalt: ${kr(c.paidOre)}` : "Gratis"))}${cancel ? p(esc(cancel)) : ""}${c.myUrl ? button(c.myUrl, "Se påmeldingen") : ""}`,
      text: `${c.paidOre > 0 ? `Betalt: ${kr(c.paidOre)}` : "Gratis"}\n${cancel}${c.myUrl ? `\nSe påmeldingen: ${c.myUrl}` : ""}`,
    },
    venteliste: {
      title: "Du står på venteliste",
      subject: `Venteliste: ${c.courseTitle}`,
      body: `${p("Det er fullt nå. Blir en plass ledig, får du en e-post med lenke til å betale, og plassen holdes en stund for deg. Du betaler ingenting før det.")}${c.myUrl ? button(c.myUrl, "Se påmeldingen") : ""}`,
      text: `Det er fullt nå. Blir en plass ledig, får du en e-post med lenke til å betale. Du betaler ingenting før det.${c.myUrl ? `\n${c.myUrl}` : ""}`,
    },
    tilbud: {
      title: "En plass er ledig til deg",
      subject: `Ledig plass: ${c.courseTitle}`,
      body: `${p(`Vi holder plassen for deg til ${c.offerUntil ? esc(deadline(c.offerUntil)) : "snart"}. Betal innen da, så er den din.`)}${c.payUrl ? button(c.payUrl, `Betal ${kr(c.paidOre)}`) : ""}`,
      text: `Vi holder plassen for deg til ${c.offerUntil ? deadline(c.offerUntil) : "snart"}. Betal innen da, så er den din: ${c.payUrl ?? ""}`,
    },
    avmeldt: {
      title: "Du er meldt av",
      subject: `Du er meldt av: ${c.courseTitle}`,
      body: c.refundOre ? box(esc(`${kr(c.refundOre)} betales tilbake til betalingsmåten du brukte. Det tar vanligvis 3–10 dager.`)) : "",
      text: c.refundOre ? `${kr(c.refundOre)} betales tilbake til betalingsmåten du brukte. Det tar vanligvis 3–10 dager.` : "",
    },
    avlyst: {
      title: "Avlyst",
      subject: `Avlyst: ${c.courseTitle}`,
      body: `${p("Vi må dessverre avlyse.")}${c.refundOre ? box(esc(`${kr(c.refundOre)} betales tilbake til betalingsmåten du brukte. Det tar vanligvis 3–10 dager.`)) : ""}`,
      text: `Vi må dessverre avlyse.${c.refundOre ? ` ${kr(c.refundOre)} betales tilbake. Det tar vanligvis 3–10 dager.` : ""}`,
    },
    paminnelse: {
      title: "Snart",
      subject: `Påminnelse: ${c.courseTitle}`,
      body: `${p("Vi gleder oss til å se deg.")}${c.myUrl ? button(c.myUrl, "Se påmeldingen") : ""}`,
      text: `Vi gleder oss til å se deg.${c.myUrl ? `\n${c.myUrl}` : ""}`,
    },
    varsel: {
      title: "Ny påmelding",
      subject: `Ny påmelding: ${c.courseTitle} – ${c.customerName}`,
      body: `${p(`${esc(c.customerName)} har meldt seg på.`)}${box(esc(c.paidOre > 0 ? `Betalt: ${kr(c.paidOre)}` : "Gratis"))}${button(`${base}/admin/kurs`, "Se deltakerne")}`,
      text: `${c.customerName} har meldt seg på. ${c.paidOre > 0 ? `Betalt: ${kr(c.paidOre)}` : "Gratis"}\n${base}/admin/kurs`,
    },
  };
  const x = parts[c.kind];
  const html = layout(site, base, `${h1(x.title)}${p(`<strong>${esc(c.courseTitle)}</strong>`)}${whenHtml}${place}${x.body}${p("Har du spørsmål? Svar på denne e-posten.", "font-size:14px;margin-top:12px;")}`, `${x.title}: ${c.courseTitle}`);
  const text = `${x.title}\n\n${c.courseTitle}\n${when.join("\n")}${c.location ? `\nSted: ${c.location}` : ""}\n\n${x.text}`;
  return { to: c.to, subject: x.subject, html, text, replyTo: site.EMAIL };
}
