import "server-only";

// Sends push notifications through Expo's push service (docs/mobilapp.md), which passes them on to
// Apple (APNs) and Google (FCM) with the keys Tuli has given Expo. EXPO_ACCESS_TOKEN (the platform's
// own, in Vercel) is sent when it is set («enhanced security» at Expo). Up to 100 a request.
// In development nothing is sent: the notifications are written to the log, without their text.

const URL_SEND = "https://exp.host/--/api/v2/push/send";

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data: Record<string, string>;
  /** The Android channel the app made (mobil/src/push.ts); its sound and importance are the channel's */
  channelId: string;
  /** iOS: how much it may interrupt (src/lib/push/kinds.ts PushUrgency) */
  interruptionLevel?: "active" | "time-sensitive" | "passive";
}

/**
 * Tuli's own notification sound, «Myk synth», in the app (mobil/assets/sounds, Ryan 2026-11-30). iOS plays the
 * phone's own sound if the file is not in the installed app. The reports are quiet (no sound).
 */
export const TULI_SOUND = "tuli.wav";

/** The tokens Expo says are gone (the app deleted, or notifications turned off for it) */
export async function sendExpo(messages: PushMessage[]): Promise<{ gone: string[] }> {
  if (!messages.length) return { gone: [] };
  if (process.env.NODE_ENV !== "production" && process.env.APP_PUSH_SEND_IN_DEV !== "1") {
    console.info("[push] development, not sent", { count: messages.length, kinds: [...new Set(messages.map((m) => m.data.kind))] });
    return { gone: [] };
  }
  const token = process.env.EXPO_ACCESS_TOKEN?.trim();
  const gone: string[] = [];
  for (let i = 0; i < messages.length; i += 100) {
    const batch = messages.slice(i, i + 100).map((m) => ({
      ...m,
      sound: m.interruptionLevel === "passive" ? null : TULI_SOUND,
      priority: m.interruptionLevel === "passive" ? "normal" : "high",
      interruptionLevel: m.interruptionLevel ?? "active",
    }));
    try {
      const res = await fetch(URL_SEND, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(batch),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        console.error("[push] Expo refused", { status: res.status });
        continue;
      }
      const json = (await res.json()) as { data?: { status: string; details?: { error?: string } }[] };
      json.data?.forEach((r, j) => {
        if (r.status === "error" && r.details?.error === "DeviceNotRegistered") gone.push(batch[j].to);
        else if (r.status === "error") console.warn("[push] not sent", { error: r.details?.error ?? "unknown" });
      });
    } catch (error) {
      console.error("[push] could not reach Expo", { error: String(error).slice(0, 200) });
    }
  }
  return { gone };
}
