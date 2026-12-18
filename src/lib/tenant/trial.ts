// How long a business has left of its free trial. Pure code.

export function trialDaysLeft(trialEndsAt: Date | null, now = new Date()): number | null {
  if (!trialEndsAt) return null;
  return Math.max(0, Math.ceil((trialEndsAt.getTime() - now.getTime()) / 86_400_000));
}
