**DHANLAKSHMI MAHAEVENTS**

LUCKY DRAW RULES  
& PRIZE ALLOCATION

Draw hierarchy • Customer-assigned coupon eligibility • ZSM gift
structure

| CORE RULE: BSM is drawn location-wise. ASM, RSM and ZSM are each drawn as one combined draw for the relevant hierarchy member. Every level draws on UNIQUE loan_number values derived from eligible customer-assigned records—not on coupon numbers and not on preassigned coupons. |
|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|

# 1. Purpose and scope

This document records the Dhanlakshmi Mahaevents lucky-draw procedure
and the ZSM gift information previously discussed. It distinguishes the
BSM location-wise process from the combined ASM, RSM and ZSM draws, and
defines the customer-assigned coupon pool.

# 2. Draw hierarchy and method

| **Level** | **Draw method**                                                                         | **Eligible coupon pool**                                                                                                                    |
|-----------|-----------------------------------------------------------------------------------------|---------------------------------------------------------------------------------------------------------------------------------------------|
| BSM       | Separate draw for each BSM location.                                                    | Unique eligible loan_number values belonging to customers within that BSM/location. Validate eligibility through customer-assigned records. |
| ASM       | One combined draw for each ASM. No location-wise split.                                 | All unique eligible loan_number values belonging to customers mapped under that ASM, across its BSMs and locations.                         |
| RSM       | One combined draw for each RSM. No location-wise or ASM-wise split.                     | All unique eligible loan_number values belonging to customers mapped under that RSM, across its ASMs, BSMs and locations.                   |
| ZSM       | One combined draw for each ZSM. No location-wise, BSM-wise, ASM-wise or RSM-wise split. | All unique eligible loan_number values belonging to customers mapped under that ZSM, across its complete hierarchy.                         |

# 3. BSM location-wise draw procedure

1.  Display the pending BSM location list.

2.  The operator selects one BSM location.

3.  Build the eligible draw pool from UNIQUE loan_number values
    belonging to customers in that BSM/location. Use customer-assigned
    records to validate eligibility.

4.  Conduct the draw for that location and declare its allocated
    winners.

5.  Display the complete winner list for the location.

6.  Return to the BSM location selection screen and continue with the
    next pending location.

7.  Repeat until all BSM locations included in the draw schedule are
    completed.

# 4. ASM, RSM and ZSM combined draw procedure

These levels are not location-wise. Each relevant hierarchy member has
one combined draw using its full eligible customer-assigned coupon pool.

8.  Select or open the relevant ASM, RSM or ZSM draw.

9.  Resolve the member's complete hierarchy scope from the campaign's
    retailer/customer hierarchy mapping.

10. Collect all eligible customer-assigned records within that scope,
    then form the draw pool using DISTINCT loan_number values.

11. Run one combined draw for that hierarchy member; do not split it
    into separate location, BSM, ASM or RSM draws.

12. Display and save the winners with their customer, coupon, retailer
    and hierarchy details.

# 5. Mandatory coupon eligibility rules

- Use actual customer-assigned records to establish eligibility, but use
  the UNIQUE loan_number as the draw entry. Do not use coupon number as
  the draw entry.

- Each selected loan_number must resolve to its actual customer and
  retailer through the customer-assigned records.

- Validate that the customer/loan_number belongs to the correct
  BSM/ASM/RSM/ZSM hierarchy scope for the draw being run.

- Exclude loan_number values that have no eligible customer-assigned
  record.

- Exclude loan_number values whose underlying customer-assigned records
  are cancelled, invalid or otherwise ineligible under campaign rules.

- Apply the campaign's repeat-win restriction at the correct
  loan_number/customer level; do not treat different coupon numbers for
  the same loan_number as separate draw entries.

- Do not use preassigned coupons or a preassigned-winner list as the
  source for winner selection.

- Do not create dummy customer assignments or artificial winners to fill
  a prize quantity.

# 6. Winner record and display information

For every declared winner, retain the following information wherever
available:

- Prize name and prize ID

- Customer name and customer ID

- Winning loan_number (the unique draw entry); associated coupon
  number(s) may be retained for reference/audit only

- Retailer/shop name and retailer ID

- BSM, ASM, RSM and ZSM hierarchy mapping

- Draw level and draw/batch reference

- Winner declaration date and time

Public-facing screens should mask customer mobile numbers.

# 7. ZSM coupon-threshold gift eligibility

The following threshold quantities were recorded in the prior
discussion. The threshold gift totals are separate from the 117-gift
prize breakdown in Section 8.

| **Coupon threshold** | **ZSM Diamond (#472)** | **ZSM Diamond1 (#589)**   |
|----------------------|------------------------|---------------------------|
| Below 250            | Not eligible           | Not eligible              |
| 250–499              | 25 gifts               | 25 gifts                  |
| 500–999              | 51 gifts               | 51 gifts                  |
| 1,000–1,999          | 71 gifts               | 71 gifts                  |
| 2,000–2,999          | 141 gifts              | 141 gifts                 |
| 3,000 and above      | 201 gifts              | No 201-gift tier recorded |

**Important:** ZSM Diamond (#472) has the recorded 3,000+ coupon /
201-gift tier. ZSM Diamond1 (#589) does not have that 201-gift tier; its
highest recorded tier is 2,000–2,999 coupons / 141 gifts.

# 8. Separate ZSM 117-gift prize allocation

A separate ZSM allocation of 117 gifts was previously recorded as
follows. This table is not the prize-by-prize breakdown for the 25, 51,
71, 141 or 201 gift thresholds.

| **Prize**         | **Quantity** |
|-------------------|--------------|
| Thar              | 1            |
| Mobile            | 5            |
| RO Water Purifier | 5            |
| Washing Machine   | 5            |
| Sewing Machine    | 5            |
| Fridge            | 5            |
| Infrared Chulha   | 10           |
| 43-inch TV        | 5            |
| Spray Pump        | 15           |
| 1 Gram Gold       | 5            |
| OTG Oven          | 56           |
| **TOTAL**         | **117**      |

# 9. Draw integrity and implementation safeguards

- Do not apply the BSM location-wise workflow to ASM, RSM or ZSM.

- Do not split ASM, RSM or ZSM draws into location-wise or lower-level
  draws.

- Do not use preassigned coupons for winner selection at any of these
  levels. Draw entries are UNIQUE loan_number values, not coupon
  numbers.

- Do not select coupons outside the relevant hierarchy member's scope.

- Preserve the actual customer-to-coupon and retailer-to-hierarchy
  relationships.

- Preserve approved prize quantities, draw history and audit records.

- Prevent duplicate use of a winning coupon according to campaign rules.

- Any test-draw reversal must use the authorized revert process and
  preserve its audit trail.

# 10. Details that still require the approved allocation source

The prior discussion establishes the threshold gift totals and the
separate 117-gift list, but does not establish the complete
prize-by-prize composition and draw order for every threshold.

- Exact prize names and quantities for the 25-gift tier.

- Exact prize names and quantities for the 51-gift tier.

- Exact prize names and quantities for the 71-gift tier.

- Exact prize names and quantities for the 141-gift tier.

- Exact prize names and quantities for the 201-gift tier.

- Whether the separate 117-gift list applies identically to both ZSMs in
  the final approved schedule.

**Source-of-truth rule:** The approved campaign gift allocation
PDF/Excel must be used to confirm these missing details. Do not infer or
invent prize compositions or draw order.

# 11. Final rule summary

| **Rule area**       | **Final rule**                                                                                           |
|---------------------|----------------------------------------------------------------------------------------------------------|
| BSM                 | Location-wise draw.                                                                                      |
| ASM                 | One combined draw per ASM.                                                                               |
| RSM                 | One combined draw per RSM.                                                                               |
| ZSM                 | One combined draw per ZSM.                                                                               |
| Coupon source       | Unique loan_number values from eligible customer-assigned records only.                                  |
| Preassigned coupons | Not permitted as the winner-selection source.                                                            |
| Hierarchy scope     | Only unique loan_number values mapped to eligible customers under the relevant draw member are eligible. |

**DOCUMENT STATUS:** Consolidated rulebook based on the previously
discussed rules. Threshold-wise prize composition and exact draw order
remain subject to confirmation from the approved allocation sheet.

# 12. BSM location dropdown – eligibility filtering

**The BSM location dropdown must show ONLY locations eligible for a BSM
location-wise draw.**

- Build the dropdown from the campaign's approved BSM location
  eligibility rules and the actual eligible customer-assigned coupon
  data.

- Show each eligible BSM location once; do not show duplicate location
  entries.

- Do not show locations that are not eligible for a separate BSM
  location-wise draw.

- Do not show locations merely because they exist in the retailer or
  hierarchy master. They must satisfy the BSM draw eligibility
  conditions.

- Do not hide an otherwise eligible location because it has already
  completed a draw; show its correct completed/pending status if the
  existing workflow requires it.

- ASM, RSM and ZSM draws must not use this BSM dropdown filter. Their
  combined coupon pools must still include eligible customer-assigned
  coupons from ALL locations within the relevant hierarchy, including
  locations omitted from the BSM dropdown.

**Implementation check:** The BSM dropdown's eligibility filter must be
separate from the ASM/RSM/ZSM hierarchy coupon-pool query. Excluding a
location from the BSM dropdown must never exclude its eligible
customer-assigned coupons from a higher-level combined draw.

# 13. Critical draw unit – UNIQUE loan_number (not coupon number)

**The draw must select winners using UNIQUE loan_number values. Coupon
number is NOT the draw unit.**

- Create the eligible draw-entry set from actual customer-assigned
  records, then deduplicate it by loan_number (equivalent to selecting
  DISTINCT loan_number).

- If one loan_number has multiple coupon numbers assigned to it, that
  loan_number must appear only ONCE in the draw pool.

- Never create multiple chances for the same loan_number merely because
  it has multiple coupon numbers.

- The selected winning entry is the loan_number. Resolve and display the
  associated customer and retailer from the valid customer-assigned
  records.

- Coupon number(s), if retained, are supporting reference/audit
  information only; they must not create extra draw entries or determine
  the random selection.

- Apply the same unique-loan_number rule to BSM location-wise draws and
  to the combined ASM, RSM and ZSM draws.

- Apply the relevant hierarchy scope before or while deduplicating, so
  each draw includes only loan_number values belonging to that BSM
  location, ASM, RSM or ZSM as applicable.

- If a loan_number has conflicting customer or hierarchy mappings, do
  not silently choose one. Flag it for data validation before the draw.

**Implementation acceptance test:** If loan_number LN-100 has three
different assigned coupon numbers, the draw pool must contain LN-100
exactly once—not three times. This test must pass independently for BSM,
ASM, RSM and ZSM draw scopes.
