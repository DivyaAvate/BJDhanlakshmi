/**
 * Stock rules for per-Diamond (ZSM) prize allocations (business rule, final):
 *
 *   - Each Diamond has its OWN prize stock: zsm_prize_inventory.allocated_quantity per (zsm_id, prize_id).
 *     A Diamond's draws only ever read and consume its own rows.
 *   - prizes.total_quantity is just the sum of all Diamonds' allocations. It must never block one
 *     Diamond because of another, so an import RAISES it to that sum instead of rejecting.
 *     It is never lowered (and prizes.drawn_quantity is never touched).
 *   - The only per-row stock rule: a Diamond's allocation can't go below what that Diamond already drew.
 *
 * Pure function: used by scripts/import-zsm-allocation.ts and tested in tests/diamond_independent_stock.test.ts.
 */

export type InventoryRow = { zsm_id: number; prize_id: number; allocated_quantity: number; drawn_quantity: number };
export type AllocationInput = { line: number; zsm_id: number; prize_id: number; qty: number };
export type PrizeRow = { id: number; name: string; total_quantity: number };
export type TotalRaise = { prize_id: number; name: string; from: number; to: number };

export function planZsmStock(
  current: InventoryRow[],
  toApply: AllocationInput[],
  prizes: PrizeRow[]
): { errors: string[]; finalAlloc: Map<string, number>; totalRaises: TotalRaise[] } {
  const errors: string[] = [];
  const key = (z: number, p: number) => `${z}:${p}`;
  const drawn = new Map<string, number>();
  const finalAlloc = new Map<string, number>();
  for (const r of current) {
    drawn.set(key(Number(r.zsm_id), Number(r.prize_id)), Number(r.drawn_quantity) || 0);
    finalAlloc.set(key(Number(r.zsm_id), Number(r.prize_id)), Number(r.allocated_quantity) || 0);
  }

  // Per Diamond: never below what THIS Diamond already drew. Other Diamonds play no part.
  for (const r of toApply) {
    const d = drawn.get(key(r.zsm_id, r.prize_id)) || 0;
    if (r.qty < d) {
      errors.push(`line ${r.line}: allocated_quantity ${r.qty} is below the ${d} already drawn for ZSM ${r.zsm_id} / prize ${r.prize_id}`);
    }
    finalAlloc.set(key(r.zsm_id, r.prize_id), r.qty);
  }

  // prizes.total_quantity := max(current, sum of all Diamonds' allocations). Raise only.
  const sumByPrize = new Map<number, number>();
  for (const [k, v] of finalAlloc) {
    const p = Number(k.split(':')[1]);
    sumByPrize.set(p, (sumByPrize.get(p) || 0) + v);
  }
  const totalRaises: TotalRaise[] = [];
  for (const p of prizes) {
    const sum = sumByPrize.get(Number(p.id)) || 0;
    const cur = Number(p.total_quantity) || 0;
    if (sum > cur) totalRaises.push({ prize_id: Number(p.id), name: String(p.name), from: cur, to: sum });
  }
  totalRaises.sort((a, b) => a.prize_id - b.prize_id);
  return { errors, finalAlloc, totalRaises };
}
