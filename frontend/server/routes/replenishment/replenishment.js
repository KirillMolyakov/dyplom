import express from "express";
import { query } from "../../db.js";

export function makeReplenishmentRouter() {
    const router = express.Router();

    // GET /api/replenishment/suggestions
    router.get("/suggestions", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const days = Math.max(7, Math.min(180, Number(req.query.days || 30)));
            const thresholdQty = 2;
            const reorderDefault = 1;

            const base = await query(
                `SELECT
           p.id, p.category, p.name AS model_name,
           p.brand_id, b.name AS brand_name,
           p.flavor_id, f.name AS flavor_name,
           COALESCE(i.qty,0)::numeric AS qty
         FROM products p
         LEFT JOIN inventory i ON i.product_id = p.id AND i.shop_id = p.shop_id
         LEFT JOIN brands   b  ON b.id = p.brand_id  AND b.shop_id = p.shop_id
         LEFT JOIN flavors  f  ON f.id = p.flavor_id AND f.shop_id = p.shop_id
         WHERE p.shop_id=$1
           AND p.active = TRUE
           AND p.category IN ('liquids','vapes','snus','pouches')`,
                [shopId || 1]
            );

            const groups = new Map();
            for (const r of base) {
                const cat = String(r.category);
                let key, displayName;

                if (cat === "liquids") {
                    key = `liquids|${r.brand_id || 0}|${r.flavor_id || 0}`;
                    displayName = `${r.brand_name || "—"} — ${r.flavor_name || "—"}`;
                } else if (cat === "vapes") {
                    key = `vapes|${r.brand_id || 0}|${(r.model_name || "").toLowerCase()}`;
                    displayName = `${r.brand_name || "—"} ${(r.model_name || "Вейп")}`.trim();
                } else if (cat === "snus" || cat === "pouches") {
                    key = `${cat}|${r.flavor_id || 0}`;
                    displayName = `${r.flavor_name || "—"}`;
                } else {
                    continue;
                }

                const g = groups.get(key) || {
                    category: cat,
                    name: displayName,
                    brand_id: r.brand_id || null,
                    flavor_id: r.flavor_id || null,
                    product_ids: [],
                    qty: 0
                };
                g.product_ids.push(Number(r.id));
                g.qty += Number(r.qty || 0);
                if (!g.product_id) g.product_id = Number(r.id);
                groups.set(key, g);
            }

            const allPids = Array.from(groups.values()).flatMap(g => g.product_ids);

            let salesMap = new Map();
            if (allPids.length) {
                const from = new Date(Date.now() - (days - 1) * 864e5).toISOString().slice(0, 10);
                const to   = new Date().toISOString().slice(0, 10);
                const salesRows = await query(
                    `SELECT si.product_id, SUM(si.qty)::numeric AS qty
                     FROM sale_items si
                              JOIN sales s ON s.id = si.sale_id AND s.shop_id = si.shop_id
                     WHERE s.shop_id=$1
                       AND s.status='COMPLETED'
                       AND s.completed_at::date BETWEEN $2::date AND $3::date
                       AND si.product_id = ANY($4)
                     GROUP BY si.product_id`,
                    [shopId || 1, from, to, allPids]
                );
                salesMap = new Map(salesRows.map(r => [Number(r.product_id), Number(r.qty || 0)]));
            }

            let lastSupp = new Map();
            if (allPids.length) {
                const suppRows = await query(
                    `SELECT
                         pi.product_id,
                         p.supplier_id,
                         s.name AS supplier_name,
                         COALESCE(p.confirmed_at, p.submitted_at, p.created_at) AS ts
                     FROM purchase_items pi
                              JOIN purchases p ON p.id = pi.purchase_id
                              LEFT JOIN suppliers s ON s.id = p.supplier_id
                     WHERE p.shop_id=$1
                       AND pi.product_id = ANY($2)
                       AND p.status IN ('CONFIRMED','SUBMITTED','DRAFT')`,
                    [shopId || 1, allPids]
                );
                for (const r of suppRows) {
                    const pid = Number(r.product_id);
                    const ts  = r.ts ? new Date(r.ts).getTime() : 0;
                    const cur = lastSupp.get(pid);
                    if (!cur || ts > cur.ts) {
                        lastSupp.set(pid, {
                            supplier_id: r.supplier_id ? Number(r.supplier_id) : null,
                            supplier_name: r.supplier_name || null,
                            ts
                        });
                    }
                }
            }

            const out = [];
            for (const g of groups.values()) {
                let sold = 0;
                for (const pid of g.product_ids) sold += (salesMap.get(pid) || 0);
                const velocity = days > 0 ? sold / days : 0;

                const deficit = Math.max(0, thresholdQty - g.qty);
                const pack = reorderDefault;
                const suggested = Math.ceil(deficit / pack) * pack;

                let cho = null;
                for (const pid of g.product_ids) {
                    const info = lastSupp.get(pid);
                    if (info && (!cho || info.ts > cho.ts)) cho = info;
                }

                if (suggested > 0) {
                    out.push({
                        product_id: g.product_id,
                        category: g.category,
                        name: g.name,
                        qty: +g.qty.toFixed(2),
                        min_qty: thresholdQty,
                        max_qty: 0,
                        velocity_per_day: +velocity.toFixed(3),
                        suggested_order_qty: suggested,
                        reorder_pack: pack,
                        preferred_supplier_id: cho?.supplier_id || null,
                        preferred_supplier_name: cho?.supplier_name || null
                    });
                }
            }

            out.sort((a,b) => {
                const an = (a.preferred_supplier_name || "—");
                const bn = (b.preferred_supplier_name || "—");
                if (an !== bn) return an.localeCompare(bn, "ru");
                if (a.category !== b.category) return a.category.localeCompare(b.category, "ru");
                return (a.name||"").localeCompare(b.name||"", "ru");
            });

            res.json({ scope: { days, rule: "threshold2" }, items: out });
        } catch (err) { next(err); }
    });

    return router;
}
