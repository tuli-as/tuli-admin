// Den åpne utgaven har ingen mobilapp. Ingen økt fra en app er gyldig, uansett hva som står i informasjonskapselen, og
// ingen side er vist i en app.

export const APP_COOKIE = "tuli-app";
export const APP_START_COOKIE = "tuli-app-start";

export function verifyAppSession(_value: string | undefined | null, _key: string | undefined, _expect: { bedrift: string }): null {
  return null;
}

export const isAppUserAgent = (_ua: string | null | undefined): boolean => false;
