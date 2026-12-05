/**
 * Draw batches whose Winners Declared screen was left with NEXT (or cleared by the server).
 *
 * A screen never re-enters the winners screen for a batch in this list: a late or replayed
 * SYNC_LIVE_STATE / BATCH_DRAW_COMPLETED / BATCH_WINNER_REVEALED for that batch is ignored.
 * Kept in localStorage so a page reload and every window of the same browser agree.
 * Batch ids are unique per draw, so a NEW draw is never blocked.
 */
const STORAGE_KEY = 'draw_acknowledged_batch_ids';
const MAX_ENTRIES = 100;

// This tab's own list: still protects the tab when localStorage is full or disabled
const local = new Set<string>();

function readStored(): string[] {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string' && x) : [];
  } catch {
    return [];
  }
}

export function isBatchAcknowledged(batchId?: string | null): boolean {
  if (!batchId) return false;
  const id = String(batchId);
  // Storage is re-read: another window of this browser may have acknowledged it
  return local.has(id) || readStored().includes(id);
}

export function acknowledgeBatch(batchId?: string | null): void {
  if (!batchId) return;
  const id = String(batchId);
  local.add(id);
  const list = readStored().filter((x) => x !== id);
  list.push(id);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(-MAX_ENTRIES)));
    }
  } catch {
    // storage full / disabled: `local` still protects this tab
  }
}
