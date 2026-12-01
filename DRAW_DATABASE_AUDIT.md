# B.J. Dhanlakshmi Mahaevents — Database Structure & Data Integrity Audit

**Audit Date:** October 24, 2026  
**Auditor:** Antigravity AI Engineering Team  
**Database Evaluated:** `dhanlakshmi_local_test` (MySQL 8.0)  
**Production Migration Target:** AWS RDS MySQL / Standalone MySQL Instance  

---

## 1. Entity-Relationship & Schema Diagram

```mermaid
erDiagram
    LOCATIONS ||--o{ RETAILERS : "hosts"
    LOCATIONS ||--o{ DRAW_BATCHES : "scoped in"
    RETAILERS ||--o{ COUPONS : "assigned stock"
    CUSTOMERS ||--o{ CUSTOMER_COUPONS : "owns"
    COUPONS ||--o| CUSTOMER_COUPONS : "assigned to"
    DRAW_BATCHES ||--o{ WINNERS : "commits"
    PRIZES ||--o{ WINNERS : "awarded in"
    CUSTOMERS ||--o{ WINNERS : "selected as"
    COUPONS ||--o{ WINNERS : "winning ticket"
    ZSM_DRAW_RULES ||--o{ DRAW_BATCHES : "rule snapshot"
    DRAW_BATCHES ||--o{ DRAW_AUDITS : "audit trail"

    LOCATIONS {
        int id PK
        string location_name
        int zsm_id FK
        int display_order
    }
    CUSTOMERS {
        int id PK
        string name
        string mobile
        string loan_number "Indexed"
        boolean is_disqualified
    }
    COUPONS {
        string id PK
        int retailer_id FK
        int location_id FK
        string status
    }
    CUSTOMER_COUPONS {
        int id PK
        int customer_id FK
        string coupon_id FK "Unique"
        string loan_number
    }
    PRIZES {
        int id PK
        string name
        int total_quantity
        int drawn_quantity
        int tier
        int draw_level
    }
    DRAW_BATCHES {
        int id PK
        string batch_id UK
        string draw_level
        int zsm_id
        int scope_id
        string scope_name
        int total_winners_count
        int revealed_winners_count
        string status "IN_PROGRESS, COMPLETED, FAILED"
        json rule_snapshot
        timestamp created_at
        timestamp completed_at
    }
    WINNERS {
        int id PK
        int customer_id FK
        int retailer_id FK
        string coupon_id FK
        int prize_id FK
        string batch_id "Indexed"
        string loan_number "Indexed"
        int reveal_order
        boolean announced
        timestamp created_at
    }
    DRAW_AUDITS {
        int id PK
        string draw_type
        int admin_user_id
        string audit_hash
        json details
        timestamp created_at
    }
```

---

## 2. Table-by-Table Schema Audit

### 1. `winners`
- **Primary Key:** `id` (`INT AUTO_INCREMENT`).
- **Core Columns:**
  - `customer_id` (`INT`, NOT NULL, FK -> `customers.id`): Identity of the customer.
  - `retailer_id` (`INT`, NOT NULL, FK -> `retailers.id`): Issuing retailer.
  - `coupon_id` (`VARCHAR(64)`, NOT NULL): Winning coupon code.
  - `prize_id` (`INT`, NOT NULL, FK -> `prizes.id`): Configured prize item.
  - `batch_id` (`VARCHAR(128)`, NOT NULL, Indexed): Strict linkage to the exact draw batch.
  - `loan_number` (`VARCHAR(100)`, NULLABLE, Indexed): Authoritative loan number captured at selection time.
  - `reveal_order` (`INT`, NOT NULL): Sequential reveal position (1..N).
  - `announced` (`TINYINT(1)`, DEFAULT 0): Spin reveal state (0 = queued, 1 = announced).
- **Index Health:**
  - `idx_winners_batch_id` (`batch_id`): Fast batch winner queries.
  - `idx_winners_loan_number` (`loan_number`): O(1) global exclusion of prior winning loan numbers.
  - `idx_winners_customer_id` (`customer_id`): Fast customer exclusion checks.

### 2. `draw_batches`
- **Primary Key:** `id` (`INT AUTO_INCREMENT`).
- **Unique Constraint:** `batch_id` (`VARCHAR(128) UNIQUE`).
- **Columns:** `draw_level` (`ENUM('BSM','ASM','RSM','ZSM')`), `zsm_id` (`INT`), `scope_id` (`INT`), `scope_name` (`VARCHAR(255)`), `total_winners_count` (`INT`), `revealed_winners_count` (`INT`), `status` (`ENUM('IN_PROGRESS','COMPLETED','FAILED')`), `rule_snapshot` (`JSON`), `created_at` (`TIMESTAMP`), `completed_at` (`DATETIME`).
- **Data Integrity:** `rule_snapshot` captures the exact condition, coupon boundaries, and itemized gift breakdown at draw creation time, ensuring historical draws remain self-describing even if global rules change later.

### 3. `draw_audits`
- **Primary Key:** `id` (`INT AUTO_INCREMENT`).
- **Columns:** `draw_type` (`VARCHAR(50)`), `admin_user_id` (`INT`), `audit_hash` (`VARCHAR(255)`), `details` (`JSON`), `created_at` (`TIMESTAMP`).
- **Integrity Role:** Immutable append-only audit trail logging draw batch creations, winner reveals, complete batch runs, and draw reverts.

### 4. `zsm_draw_rules`
- **Primary Key:** `id` (`INT AUTO_INCREMENT`).
- **Columns:** `zsm_id` (`INT`), `draw_level` (`ENUM`), `condition_name` (`VARCHAR(100)`), `min_coupons` (`INT`), `max_coupons` (`INT`), `total_gifts` (`INT`), `gift_breakdown` (`JSON`), `is_active` (`TINYINT(1)`).
- **Audit Findings:**
  - ZSM 472 contains 5 rows for BSM draws: 250 (25 gifts), 500 (51 gifts), 1000 (71 gifts), 2000 (141 gifts), 3000 (201 gifts).
  - ZSM 589 contains 1 row: 2000 (141 gifts cap).

### 5. `prizes`
- **Primary Key:** `id` (`INT AUTO_INCREMENT`).
- **Columns:** `name` (`VARCHAR(150)`), `total_quantity` (`INT`), `drawn_quantity` (`INT DEFAULT 0`), `tier` (`INT DEFAULT 3`), `draw_level` (`ENUM`).
- **Integrity Rule:** `drawn_quantity <= total_quantity` enforced via `SELECT ... FOR UPDATE` row locks during transactions.

### 6. `customers` & `customer_coupons`
- **Identity Field:** `customers.loan_number` (`VARCHAR(100)`).
- **Mapping:** One customer can hold multiple records in `customer_coupons`.
- **Query Logic:** `COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), ''))` resolves authoritative loan numbers safely across legacy and migrated records.

---

## 3. Transaction Boundaries & Concurrency Isolation

```
Request 1 (Scope 10) ────► GET_LOCK('dhanlakshmi_draw_batch_BSM_10', 15) ──► Acquired (Proceeds)
                                                                                   │
Request 2 (Scope 10) ────► GET_LOCK('dhanlakshmi_draw_batch_BSM_10', 15) ──► Blocks on lock
                                                                                   │
                             ┌─────────────────────────────────────────────────────┘
                             ▼
              [START TRANSACTION (SERIALIZABLE READ)]
                             │
                             ├─► SELECT ... FROM prizes WHERE id IN (?) FOR UPDATE
                             ├─► Validate inventory remaining_quantity >= needed
                             ├─► SELECT eligible participants (exclude winners)
                             ├─► INSERT INTO draw_batches (batch_id, status='IN_PROGRESS')
                             ├─► INSERT INTO winners (...) VALUES (...)
                             ├─► UPDATE prizes SET drawn_quantity = drawn_quantity + qty
                             ├─► INSERT INTO draw_audits (...)
                             │
              [COMMIT TRANSACTION]
                             │
                             ▼
              [RELEASE_LOCK('dhanlakshmi_draw_batch_BSM_10')]
                             │
Request 2 Unblocks ──────────┘
      │
      ▼
Checks DB for existing 'IN_PROGRESS' batch ──► Finds Batch 1 ──► Idempotently returns Batch 1 (Zero Duplicates!)
```

### Transaction Boundaries Summary
1. **Application-Level Lock:** Handled via MySQL `GET_LOCK(lockKey, 15)`. Prevents parallel cold-start batch creation across web server processes.
2. **Database-Level Row Locks:** Prize inventory rows are locked with `FOR UPDATE`. Prevents concurrent draws from over-allocating physical inventory.
3. **Atomic Rollback:** If any error occurs (insufficient participants, database timeout, network disconnect), `connection.rollback()` cleans up all uncommitted state without creating orphaned winner or batch records.

---

## 4. Revert Behavior & Historical Integrity Analysis

### Current Behavior (Hard Delete + Audit Log)
When `revertDrawBatch(batchId)` is executed:
1. Validates that the batch exists and records an immutable log entry in `draw_audits` with `draw_type = 'REVERT_BATCH'` and complete details.
2. Restores prize inventory via `UPDATE prizes SET drawn_quantity = drawn_quantity - quantity`.
3. Deletes winners: `DELETE FROM winners WHERE batch_id = :batchId`.
4. Deletes batch: `DELETE FROM draw_batches WHERE batch_id = :batchId`.

### Architectural Recommendation (Soft Revert Migration)
While the audit trail in `draw_audits` preserves who reverted the draw and when, `draw_batches` status enum (`'IN_PROGRESS'`, `'COMPLETED'`, `'FAILED'`) lacks `'REVERTED'`.
- **Current Mitigation:** Reverting cleanly restores eligibility and prize inventory without database corruption.
- **Future Backward-Compatible Migration (Optional):**
  ```sql
  ALTER TABLE draw_batches MODIFY COLUMN status ENUM('IN_PROGRESS', 'COMPLETED', 'FAILED', 'REVERTED') NOT NULL DEFAULT 'IN_PROGRESS';
  ALTER TABLE draw_batches ADD COLUMN reverted_at DATETIME NULL DEFAULT NULL;
  ALTER TABLE draw_batches ADD COLUMN reverted_by INT NULL DEFAULT NULL;
  ```
  *(Note: Per user instructions, migrations should only be applied with explicit approval.)*
