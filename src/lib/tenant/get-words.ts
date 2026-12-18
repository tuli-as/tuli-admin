import "server-only";
import { getSite } from "./context";
import { wordsFor, type Words } from "./words";

/** The words for the business of the request (words.ts) */
export async function getWords(): Promise<Words> {
  return wordsFor(await getSite());
}
