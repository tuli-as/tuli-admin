// «Tjenesten er levert med Tuli.no» with the pixel flower at the bottom of every e-mail a business sends
// (Ryan 2026-11-28). Added in one place, when the e-mail is sent (send.ts), so order, booking, gift card,
// newsletter and login e-mails all get it. The templates' layout leaves a mark (TULI_FOOTER_MARK) where it
// goes, under the business's own footer; an e-mail without the mark gets it before </body>, or last.
// Pure, so it can be tested.

/** Where the layout wants the line */
export const TULI_FOOTER_MARK = "<!--tuli-levert-av-->";

/** The flower as a PNG (e-mail programs do not show SVG): 114 px, shown at 19 px, so it is sharp on retina */
const FLOWER = "https://app.tuli.no/tuli/blomst-e-post.png";

const TEXT = "Tjenesten er levert med Tuli.no";

export const tuliFooterText = `\n\n—\n${TEXT} (https://tuli.no)`;

export const tuliFooterHtml = `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:18px auto 0;"><tr>
<td style="padding-right:7px;vertical-align:middle;line-height:0;"><a href="https://tuli.no" style="text-decoration:none;"><img src="${FLOWER}" width="19" height="19" alt="" style="display:block;border:0;width:19px;height:19px;"></a></td>
<td style="vertical-align:middle;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;font-size:12px;line-height:1.4;color:#6E665C;"><a href="https://tuli.no" style="color:#6E665C;text-decoration:none;">${TEXT}</a></td>
</tr></table>`;

/** The e-mail with the line added once, in HTML and text */
export function withTuliFooter<T extends { html: string; text: string }>(email: T): T {
  if (email.html.includes("blomst-e-post.png")) return email;
  let html: string;
  if (email.html.includes(TULI_FOOTER_MARK)) html = email.html.replace(TULI_FOOTER_MARK, tuliFooterHtml);
  else if (/<\/body>/i.test(email.html)) html = email.html.replace(/<\/body>/i, `${tuliFooterHtml}</body>`);
  else html = `${email.html}${tuliFooterHtml}`;
  return { ...email, html, text: `${email.text.trimEnd()}${tuliFooterText}` };
}
