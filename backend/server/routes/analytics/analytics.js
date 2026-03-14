// server/routes/analytics.js
import express from "express";
import { query } from "../../db.js";

export function makeAnalyticsRouter() {
    const router = express.Router();

    // GET /api/analytics/abcxyz
    router.get("/abcxyz", async (req, res, next) => {
        try {
            const from = String(req.query.from || "").trim() || new Date(Date.now() - 89 * 864e5).toISOString().slice(0, 10);
            const to   = String(req.query.to   || "").trim() || new Date().toISOString().slice(0, 10);
            const metric = (String(req.query.metric || "revenue").toLowerCase() === "profit") ? "profit" : "revenue";
            const weeks = Math.max(4, Math.min(52, Number(req.query.weeks || 12)));

            const weekly = await query(
                `WITH base AS (
                    SELECT si.product_id,
                           date_trunc('week', s.completed_at)::date AS wk,
                            SUM(si.qty)::numeric AS qty,
                            SUM(si.price*si.qty - si.discount_abs)::numeric AS revenue,
                            SUM(si.qty*si.cost_at_sale)::numeric AS cogs
                    FROM sale_items si
                             JOIN sales s ON s.id=si.sale_id
                    WHERE s.status='COMPLETED'
                      AND s.completed_at::date BETWEEN $1::date AND $2::date
                 GROUP BY 1,2
                     )
                SELECT product_id, wk, qty, revenue, (revenue - cogs) AS profit
                FROM base
                ORDER BY product_id, wk`,
                [from, to]
            );

            const agg = new Map();
            const weeksByProduct = new Map();
            for (const r of weekly) {
                const pid = Number(r.product_id);
                const a = agg.get(pid) || { qty: 0, revenue: 0, profit: 0 };
                a.qty     += Number(r.qty || 0);
                a.revenue += Number(r.revenue || 0);
                a.profit  += Number(r.profit || 0);
                agg.set(pid, a);

                const arr = weeksByProduct.get(pid) || [];
                arr.push({ wk: r.wk, qty: Number(r.qty || 0) });
                weeksByProduct.set(pid, arr);
            }

            const items = Array.from(agg.entries()).map(([product_id, a]) => ({
                product_id: Number(product_id),
                qty: a.qty,
                revenue: +a.revenue.toFixed(2),
                profit:  +a.profit.toFixed(2),
            }));
            items.sort((x, y) => (y[metric] - x[metric]));

            let cumulative = 0;
            const totalMetric = items.reduce((s, it) => s + it[metric], 0) || 1;
            for (const it of items) {
                cumulative += it[metric];
                const share = cumulative / totalMetric;
                it.abc = share <= 0.80 ? "A" : share <= 0.95 ? "B" : "C";
            }

            for (const it of items) {
                const arr = (weeksByProduct.get(it.product_id) || []).map(o => o.qty);
                const n = arr.length;
                const mean = n ? arr.reduce((s, v) => s + v, 0) / n : 0;
                const variance = n ? arr.reduce((s, v) => s + (v - mean) * (v - mean), 0) / n : 0;
                const stdev = Math.sqrt(variance);
                const cov = mean ? (stdev / mean) : 1;
                it.xyz = cov <= 0.10 ? "X" : cov <= 0.25 ? "Y" : "Z";
                it.cov = +cov.toFixed(3);
            }

            const matrix = {};
            for (const it of items) {
                const key = it.abc + it.xyz;
                if (!matrix[key]) matrix[key] = { count: 0, qty: 0, revenue: 0, profit: 0 };
                matrix[key].count++;
                matrix[key].qty     += it.qty;
                matrix[key].revenue += it.revenue;
                matrix[key].profit  += it.profit;
            }

            // подтягиваем имена/sku
            const ids = items.map(it => it.product_id);
            if (ids.length) {
                const meta = await query(
                    `SELECT p.id, p.sku,
                  (CASE
                     WHEN p.category = 'liquids' THEN trim(both ' ' from concat_ws(' ', b.name, f.name,
                       CASE WHEN p.volume_ml  IS NOT NULL THEN p.volume_ml  || 'мл' END,
                       CASE WHEN p.strength_mg IS NOT NULL THEN p.strength_mg || 'мг' END))
                     WHEN p.category = 'disposables' THEN trim(both ' ' from concat_ws(' ', COALESCE(p.name,'Одноразка'), '—', f.name,
                       CASE WHEN p.puff_count  IS NOT NULL THEN p.puff_count  || ' затяжек' END,
                       CASE WHEN p.strength_mg IS NOT NULL THEN p.strength_mg || 'мг' END))
                     WHEN p.category IN ('pouches','snus') THEN trim(both ' ' from concat_ws(' ', b.name, '—', f.name,
                       CASE WHEN p.strength_mg IS NOT NULL THEN p.strength_mg || 'мг' END))
                     WHEN p.category = 'coils' THEN trim(both ' ' from concat_ws(' ', b.name, 'Испаритель', p.resistance_ohm))
                     WHEN p.category = 'cartridges' THEN trim(both ' ' from concat_ws(' ', b.name, 'Картридж', p.model))
                     WHEN p.category = 'vapes' THEN trim(both ' ' from concat_ws(' ', b.name, COALESCE(p.name,'Вейп'),
                       CASE WHEN p.color IS NOT NULL AND p.color <> '' THEN '(' || p.color || ')' END))
                     ELSE COALESCE(p.name, COALESCE(b.name,'Товар'))
                   END) AS display_name
           FROM products p
           LEFT JOIN brands  b ON b.id = p.brand_id
           LEFT JOIN flavors f ON f.id = p.flavor_id
           WHERE p.id = ANY($1)`,
                    [ids]
                );
                const nm = new Map(meta.map(m => [Number(m.id), { name: m.display_name || m.sku || `#${m.id}`, sku: m.sku || null }]));
                for (const it of items) {
                    const m = nm.get(it.product_id);
                    it.name = m ? m.name : `#${it.product_id}`;
                    it.sku  = m ? m.sku  : null;
                }
            }

            res.json({ scope: { from, to, metric, weeks }, matrix, items });
        } catch (err) { next(err); }
    });

    return router;
}
