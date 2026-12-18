import "server-only";
import type { DriftPushKind, PushUrgency } from "@/lib/push/kinds";
import type { PushText } from "@/lib/push/text";

// Den åpne utgaven har ikke noe driftspanel: ingen der får varsler om bedriftene.

export async function pushToDrift(_kind: DriftPushKind, _text: PushText, _urgency?: PushUrgency): Promise<void> {}

export function pushToDriftLater(_kind: DriftPushKind, _text: PushText, _urgency?: PushUrgency): void {}
