# Dhanlakshmi Mahaevents - Lucky Draw Workflow Documentation

This document outlines the comprehensive frontend and backend implementation strategy for the Lucky Draw system. It is designed to strictly adhere to the business rules regarding prize distribution among retailers and customers.

## 1. Prize Inventory Management (Prerequisite)

Before any lucky draw can be executed, a robust Prize Inventory Management system must be established. The Lucky Draw modules will strictly depend on this inventory for prize availability and constraints.

### Admin Prize Management Interface
*   **UI/UX:** A dedicated admin page (e.g., `/admin/prizes`) to manage all prizes.
*   **Capabilities:**
    *   Add new prizes with their Name and Image.
    *   Assign each prize to a specific **Tier** (1, 2, or 3) which dictates its distribution rules.
    *   Set the **Total Quantity** available for each prize.
    *   View **Drawn Quantity** and **Remaining Quantity** in real-time.

### Database Architecture (`Prizes` Table)
The database must hold the single source of truth for the inventory:
*   `id`: Unique identifier.
*   `name`: Name of the prize (e.g., "Royal Enfield Bullet").
*   `image_url`: Path or URL to the prize's image.
*   `tier`: The category tier (1, 2, or 3).
*   `total_quantity`: Total items to be given away.
*   `drawn_quantity`: Number of items already won.
*   `remaining_quantity`: `total_quantity - drawn_quantity`. If this reaches 0, the draw is locked for this prize.

---

## 2. Prize Categories & Distribution Rules

The prizes are divided into three distinct tiers, each with its own strict distribution rules to ensure fairness and prevent any single retailer from monopolizing the prizes.

### Tier 1: Major Prizes (Quantity: 1)
*   **Prizes:** Thar, Kwid, Alto 800, Bullet.
*   **Rule:** Strictly **one winner per prize**.
*   **Retailer Constraint:** **Max 1 winner per retailer across Tier 1 & Tier 2**. If a retailer's customer wins a Bullet, no other customer from that same retailer can win a Thar, Kwid, or Alto 800.

### Tier 2: Mid-Tier Prizes (Quantity: 5 to 40)
*   **Prizes:** Electric Bike (40), Cooler (15), Fridge (5), TV (5), Washing Machine (5), Gold (5), etc.
*   **Rule:** Multiple winners, exact quantity defined per prize.
*   **Retailer Constraint:** **Max 1 winner per retailer across Tier 1 & Tier 2**. Even though there are 40 Electric Bikes, no two bikes can go to customers of the same retailer. Furthermore, if a retailer wins an Electric Bike, they cannot win a Fridge or a Bullet.

### Tier 3: Mass Prizes (Quantity: 100 to 5000)
*   **Prizes:** Wall Clock (5000), Iron (1655), Dinner Set (201), Silver Coin (201), etc.
*   **Rule:** Huge quantities.
*   **Retailer Constraint:** **Multiple winners per retailer ARE ALLOWED.** Since the quantity is so large, multiple customers from the same retailer can win these prizes. 
*   **Customer Constraint:** A single customer (coupon) can still only win a maximum of ONE prize overall.

---

## 2. Frontend Implementation Strategy

The Lucky Draw process will be transformed into a step-by-step workflow.

### Step 1: Prize Selection Dashboard (`/admin/draws`)
Instead of directly opening the spin wheel, clicking "Lucky Draw" in the sidebar will open a grid dashboard (matching the provided UI design).
*   **Display:** A grid of cards for every prize.
*   **Data:** Each card shows the Prize Name, Total Quantity, and **Remaining Quantity** (fetched from the backend).
*   **Action:** Clicking on a prize card navigates to the Draw Execution page for that specific prize.

### Step 2: Single Draw Interface (For Tier 1 & Tier 2 Prizes)
*   **URL:** `/admin/draws/spin/:prizeId`
*   **UI:** The Golden Spin Wheel.
*   **Process:** 
    1. Admin clicks "Start Draw".
    2. Frontend makes a `POST /api/draw/execute { prizeId }` request.
    3. Backend securely determines the winner and returns the winner's data.
    4. Frontend animates the spin wheel for 10 seconds.
    5. Wheel stops, and the returned winner's details are displayed with Confetti and sound.

### Step 3: Batch Draw Interface (For Tier 3 Prizes)
Since drawing 5000 Wall Clocks one-by-one is impossible, Tier 3 prizes will use a Batch Draw UI.
*   **URL:** `/admin/draws/batch/:prizeId`
*   **UI:** A control panel to select batch size (e.g., Draw 10, 50, 100, or Custom).
*   **Process:**
    1. Admin enters "100" and clicks "Draw Winners".
    2. Frontend calls `POST /api/draw/batch { prizeId, count: 100 }`.
    3. Backend processes 100 winners at once and returns a list.
    4. Frontend displays the 100 winners in a paginated, searchable Data Table.

---

## 3. Backend Implementation Strategy
 
The backend acts as the source of truth, ensuring no manipulation is possible and strict rules are enforced.

### A. Database Schema Updates
Ensure the database has the following structure (abstracted):
*   `Prizes`: `id`, `name`, `total_qty`, `drawn_qty`, `tier` (1, 2, or 3).
*   `Retailers`: `id`, `name`, `shop_name`.
*   `Customers`: `id`, `name`, `phone`, `retailer_id`.
*   `Coupons`: `id`, `coupon_code`, `customer_id`, `is_winner` (boolean), `prize_id` (foreign key).

### B. Core Draw Algorithm (`/api/draw/execute`)

When a draw is requested for a specific `Prize X`:

**1. Validation:**
*   Check if `Prize X` has remaining quantity (`drawn_qty < total_qty`). If false, return error.

**2. Fetch Eligible Coupons based on Prize Tier:**
*   **If `Prize X` is Tier 1 or Tier 2:**
    *   Find all `retailer_ids` who already have a winning customer for ANY Tier 1 or Tier 2 prize. (These retailers are blacklisted from big prizes).
    *   Query: `SELECT coupon_id FROM Coupons JOIN Customers ... WHERE Coupons.is_winner = false AND Customers.retailer_id NOT IN (blacklisted_retailers)`.
*   **If `Prize X` is Tier 3:**
    *   Query: `SELECT coupon_id FROM Coupons JOIN Customers ... WHERE Coupons.is_winner = false`. (No retailer blacklist needed, just ensure the coupon hasn't won before).

**3. Random Selection:**
*   From the returned list of eligible coupons, randomly select ONE (for single draw) or N (for batch draw). (e.g., using secure randomized sorting or array shuffling).
*   *Safety Check:* If the eligible list is smaller than the requested draw count, return an error or draw only the maximum available.

**4. Database Transaction:**
*   Start SQL Transaction.
*   Update the selected `Coupons`: SET `is_winner = true`, `prize_id = X`.
*   Update `Prizes`: SET `drawn_qty = drawn_qty + 1` (or +N).
*   Commit Transaction. (Ensures race conditions don't cause duplicate winners).

### C. API Endpoints
1.  `GET /api/prizes`: Returns all prizes with their current `total_qty` and `drawn_qty` to populate the Selection Dashboard.
2.  `POST /api/draw/execute`: Takes `prizeId`. Executes the single-draw algorithm. Returns 1 Winner object.
3.  `POST /api/draw/batch`: Takes `prizeId` and `count`. Executes the batch-draw algorithm. Returns an array of Winner objects.
