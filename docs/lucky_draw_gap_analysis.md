# Prize Inventory & Lucky Draw: Gap Analysis & Issues

This document outlines the gaps, missing validations, potential edge cases, and severe performance bottlenecks in the current **Prize Inventory** and **Lucky Draw** modules. **No code changes have been made yet.**

---

## 1. Prize Inventory Module Issues

### 1.1. Missing Validations on Quantity Updates
- **Gap**: When updating an existing prize in `AdminPrizes.tsx` or `/api/admin/prizes`, an admin can accidentally set `total_quantity` to a number **lower** than `drawn_quantity`.
- **Impact**: This results in `remaining_quantity` becoming negative, which breaks the frontend logic and draw execution logic.
- **Fix Needed**: The backend API must reject updates where `new_total_quantity < drawn_quantity`.

### 1.2. Negative Numbers and Tier Limits
- **Gap**: There is no backend validation preventing negative values for `total_quantity`. 
- **Fix Needed**: Add strict `min: 0` checks on backend.

### 1.3. Orphaned Image Files (Storage Leak)
- **Gap**: When a prize is deleted or its image is updated, the old image file remains in the server's `uploads/` folder.
- **Impact**: Over time, disk space will fill up with unused images.
- **Fix Needed**: Implement `fs.unlinkSync()` to delete the old image file when a prize is deleted or its image URL changes.

---

## 2. Lucky Draw Execution Issues (Critical)

### 2.1. The 5000 Winners Edge Case (Event Loop Freezing)
- **Gap**: In `/api/draw/batch`, to select winners, the system pulls **all eligible coupons** into a Node.js array. It then runs a loop picking a random index and removing it using `availableCoupons.splice(rIndex, 1)`.
- **Impact (Severe)**: `Array.prototype.splice` is an $O(N)$ operation. If there are 50,000 eligible coupons and you draw 5,000 winners, doing 5,000 splices on a massive array will consume enormous CPU cycles. Because Node.js is single-threaded, **this will freeze the server** completely for several seconds or minutes. No other API requests (or WhatsApp messages) will process.
- **Fix Needed**: Use the **Fisher-Yates Shuffle algorithm** (swapping indices instead of splicing) or offload the randomized selection entirely to the SQL database using optimized queries (e.g., temporary tables with `ORDER BY RAND() LIMIT X`).

### 2.2. Winner Duplication (Concurrency / Race Condition)
- **Gap**: Two admins (or two browser tabs) could trigger draws simultaneously. Both processes query `cc.coupon_id NOT IN (SELECT coupon_id FROM winners)` before either transaction commits.
- **Impact**: Both draws might select the **exact same coupon**, meaning a single coupon wins two different prizes simultaneously.
- **Fix Needed**: The `winners` table must have a `UNIQUE(coupon_id)` constraint in the database schema. The backend should use a `try/catch` to handle `ER_DUP_ENTRY` gracefully, or lock the coupon rows during the transaction.

### 2.3. Tier 1 & Tier 2 Duplication Risks (Customer & Retailer Levels)
- **Gap 1 (Customer Uniqueness across Retailers)**: For Tier 1 and Tier 2, the system ensures a **Retailer** doesn't win multiple high-value prizes (using blacklists and `usedRetailers` Sets). However, it does **not** check customer uniqueness. If a customer bought coupons from two different retailers (Retailer A and Retailer B), the customer could potentially win a Tier 1/2 prize under Retailer A, and then win another Tier 1/2 prize under Retailer B.
- **Gap 2 (Concurrency / Race Condition)**: As mentioned in 2.2, if two admins trigger draws (e.g., one Tier 1 and one Tier 2) at the exact same millisecond, the database blacklist (`SELECT DISTINCT w.retailer_id FROM winners...`) is read before either transaction commits. This completely bypasses the retailer blacklist, allowing a single retailer to win multiple Tier 1/2 prizes across simultaneous draws.
- **Fix Needed**:
  - Clarify business logic: Should a **Customer** be limited to one Tier 1/2 prize across all retailers? If so, we need to add `customer_id` to the blacklists.
  - Fix the race condition by using database-level locking or distributed locks when executing high-tier draws to ensure the blacklist is always up-to-date.

### 2.4. LiveScreen Crash on 5000 Winners (WebSocket Payload)
- **Gap**: When the batch draw completes, the backend emits `DRAW_TRIGGERED` with an array of 5,000 winner objects over WebSocket to the `LiveScreen`.
- **Impact**: 
  1. The JSON payload will be massive (1MB+), potentially crashing the WebSocket.
  2. `LiveScreen.tsx` tries to render 5,000 HTML nodes instantly in the Right Panel's `winners.map(...)`. This will cause the browser UI to freeze/crash.
- **Fix Needed**: 
  - Do not send all 5000 winners in the WebSocket payload. Instead, send `{ type: 'BATCH', count: 5000 }` and let the UI fetch paginated data via a REST API.
  - Implement a "Virtualized List" (e.g., `react-window`) in `LiveScreen.tsx` to handle rendering thousands of list items without freezing the browser.
thi
---

## Next Steps
Please review these findings. Once you confirm, we can proceed to implement the fixes step-by-step, starting with the critical performance bottlenecks and concurrency issues.
