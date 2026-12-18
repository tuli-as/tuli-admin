import "server-only";
import { pushToAdminsLater } from "@/lib/push/admin";
import type { AdminPushKind } from "@/lib/push/kinds";
import type { PushText } from "@/lib/push/text";

// Tilgangen «varsler»: et varsel til telefonene til dem i bedriften som har området (Tuli-appen). Varseltypen står i
// `push` i manifestet. Teksten vises på en låst telefon: aldri navn, hva som er kjøpt eller bestilt, eller beskjeder.
export const pushToTeam = (kind: string, text: PushText): Promise<void> => pushToAdminsLater(kind as AdminPushKind, text);
export type { PushText } from "@/lib/push/text";
