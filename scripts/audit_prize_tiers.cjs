const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

dotenv.config();

const DB_CONFIG = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: parseInt(process.env.DB_PORT || '3306', 10),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'admin',
  database: process.env.DB_NAME || 'dhanlakshmi_local_test'
};

async function auditOtherTiers() {
  const pool = mysql.createPool(DB_CONFIG);
  try {
    const [bsmRules] = await pool.query(
      "SELECT id, zsm_id, tier_level, min_coupons, max_coupons, condition_name, total_gifts, gift_breakdown FROM zsm_draw_rules WHERE tier_level = 'BSM' ORDER BY zsm_id, min_coupons"
    );

    const diamondPrizeIds = new Set([42, 65, 59, 66, 60, 48, 61, 67, 62, 68, 63]);
    const bsmPrizeIds = new Set();

    for (const r of bsmRules) {
      const bd = typeof r.gift_breakdown === 'string' ? JSON.parse(r.gift_breakdown) : r.gift_breakdown;
      for (const g of bd) {
        bsmPrizeIds.add(g.prize_id);
      }
    }

    console.log('BSM Prize IDs in rules:', Array.from(bsmPrizeIds).sort((a,b) => a-b));
    console.log('Diamond ZSM Prize IDs:', Array.from(diamondPrizeIds).sort((a,b) => a-b));

    const overlap = Array.from(bsmPrizeIds).filter(id => diamondPrizeIds.has(id));
    console.log('Overlap between BSM and ZSM Diamond prizes:', overlap);

    // Also check prizes table for BSM, ASM, RSM prizes
    const [allPrizes] = await pool.query("SELECT id, name, tier, total_quantity, drawn_quantity FROM prizes ORDER BY id");
    console.log('\nAll Prizes in database:');
    console.table(allPrizes);

    await pool.end();
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

auditOtherTiers();

