const HOLD_MS = 600;
const GRACE_MS = 350;

export function createSummonCharge() {
  let heldMs = 0;
  let lastSeen: number | null = null;
  let wasSeen = false;

  const reset = (): void => {
    heldMs = 0;
    lastSeen = null;
    wasSeen = false;
  };

  return {
    reset,
    update(now: number, seen: boolean, enabled: boolean) {
      if (!enabled || (lastSeen !== null && now - lastSeen > GRACE_MS)) reset();
      const acquired = enabled && seen && lastSeen === null;
      if (enabled && seen) {
        if (wasSeen && lastSeen !== null) heldMs += now - lastSeen;
        lastSeen = now;
      }
      wasSeen = enabled && seen;
      return {
        acquired,
        charging: lastSeen !== null,
        progress: Math.min(1, heldMs / HOLD_MS),
        completed: wasSeen && heldMs >= HOLD_MS,
      };
    },
  };
}
