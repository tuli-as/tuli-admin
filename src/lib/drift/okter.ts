import "server-only";

// Den åpne utgaven har ikke driftspanelet og «Åpne admin» (src/app/api/drift-inn er lukket): ingen økt er åpen.

export async function driftSessionOpen(_okt: string, _email: string, _bedrift: string): Promise<boolean> {
  return false;
}
