// server/routes/dashboard.js
import express from "express";
import { query, one } from "../../db.js";

export function makeDashboardRouter() {
    const router = express.Router();

    /**
     * Общая функция построения дашборда
     * from/to: 'YYYY-MM-DD'
     * group: 'day' | 'week'
     */
    async function buildDashboard({ shopId, from, to, group }) {
        const sid = shopId || 1;

        const bucketExpr =
            group === "week"
                ? "to_char(date_trunc('week', s.completed_at)::date, 'YYYY-MM-DD')"
                : "to_char(s.completed_at::date, 'YYYY-MM-DD')";

        // Агрегаты за период
        const agg =
            (await one(
                `WITH pay AS (
                     SELECT s.id,
                            SUM(CASE WHEN sp.method='CASH' THEN sp.amount ELSE 0 END)::numeric AS cash,
                            SUM(CASE WHEN sp.method='CARD' THEN sp.amount ELSE 0 END)::numeric AS card
                     FROM sales s
                     LEFT JOIN sale_payments sp ON sp.sale_id = s.id AND sp.shop_id = s.shop_id
                     WHERE s.shop_id=$3
                       AND s.status='COMPLETED'
                       AND s.completed_at::date BETWEEN $1::date AND $2::date
                     GROUP BY s.id
                   ), items AS (
                     SELECT si.sale_id,
                            SUM(si.qty)::numeric                   AS qty,
                            SUM(si.qty*si.cost_at_sale)::numeric   AS cogs
                     FROM sale_items si
                     JOIN sales s ON s.id = si.sale_id AND s.shop_id = si.shop_id
                     WHERE s.shop_id=$3
                       AND s.status='COMPLETED'
                       AND s.completed_at::date BETWEEN $1::date AND $2::date
                     GROUP BY si.sale_id
                   )
                   SELECT
                     COALESCE(SUM(s.totals_total),0)::numeric      AS revenue,
                     COALESCE(SUM(s.totals_discount),0)::numeric   AS discounts,
                     COALESCE(SUM(i.cogs),0)::numeric              AS cogs,
                     COALESCE(SUM(i.qty),0)::numeric               AS items,
                     COUNT(*)::int                                 AS sales_count
                   FROM sales s
                   LEFT JOIN pay   p ON p.id = s.id
                   LEFT JOIN items i ON i.sale_id = s.id
                   WHERE s.shop_id=$3
                     AND s.status='COMPLETED'
                     AND s.completed_at::date BETWEEN $1::date AND $2::date`,
                [from, to, sid]
            )) || { revenue: 0, discounts: 0, cogs: 0, items: 0, sales_count: 0 };

        // Серия по дням/неделям
        const seriesRows = await query(
            `WITH base AS (
                 SELECT ${bucketExpr} AS bucket,
                        SUM(s.totals_total)::numeric    AS revenue,
                        SUM(s.totals_discount)::numeric AS discounts,
                        COUNT(*)::int                   AS sales_count
                 FROM sales s
                 WHERE s.shop_id=$3
                   AND s.status='COMPLETED'
                   AND s.completed_at::date BETWEEN $1::date AND $2::date
                 GROUP BY 1
               ), cogs AS (
                 SELECT ${bucketExpr} AS bucket,
                        SUM(si.qty*si.cost_at_sale)::numeric AS cogs,
                        SUM(si.qty)::numeric                 AS items
                 FROM sale_items si
                 JOIN sales s ON s.id = si.sale_id AND s.shop_id = si.shop_id
                 WHERE s.shop_id=$3
                   AND s.status='COMPLETED'
                   AND s.completed_at::date BETWEEN $1::date AND $2::date
                 GROUP BY 1
               )
               SELECT
                   b.bucket,
                   COALESCE(b.revenue,0)::numeric     AS revenue,
                   COALESCE(c.cogs,0)::numeric        AS cogs,
                   COALESCE(b.discounts,0)::numeric   AS discounts,
                   COALESCE(b.sales_count,0)::int     AS sales_count,
                   COALESCE(c.items,0)::numeric       AS items
               FROM base b
               FULL JOIN cogs c USING(bucket)
               ORDER BY bucket`,
            [from, to, sid]
        );

        const revenue = Number(agg.revenue || 0);
        const cogs = Number(agg.cogs || 0);
        const profit = +(revenue - cogs);
        const discounts = Number(agg.discounts || 0);
        const items = Number(agg.items || 0);
        const salesCount = Number(agg.sales_count || 0);
        const avgCheck = salesCount ? +(revenue / salesCount) : 0;
        const marginPct = revenue ? +(((revenue - cogs) / revenue) * 100) : 0;

        return {
            totals: {
                revenue,
                profit,
                cogs,
                items,
                avg_check: avgCheck,
                sales_count: salesCount,
                discounts,
                margin_pct: marginPct,
            },
            series: seriesRows.map((r) => {
                const rev = Number(r.revenue || 0);
                const cg = Number(r.cogs || 0);
                return {
                    bucket: r.bucket,
                    revenue: rev,
                    profit: +(rev - cg),
                    cogs: cg,
                    discounts: Number(r.discounts || 0),
                    sales_count: Number(r.sales_count || 0),
                    items: Number(r.items || 0),
                };
            }),
        };
    }

    // GET /api/dashboard  — общие показатели + серия (используется верхней частью дашборда)
    router.get("/", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const from =
                String(req.query.from || "").trim() ||
                new Date(Date.now() - 29 * 864e5).toISOString().slice(0, 10);
            const to =
                String(req.query.to || "").trim() ||
                new Date().toISOString().slice(0, 10);
            const groupParam = String(req.query.group || "day").toLowerCase();
            const group = groupParam === "week" ? "week" : "day";

            const data = await buildDashboard({ shopId, from, to, group });

            res.json({
                scope: { from, to, group },
                ...data,
            });
        } catch (err) {
            next(err);
        }
    });

    // GET /api/dashboard/charts  — то же самое, для графиков (фронт сейчас бьёт сюда)
    router.get("/charts", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const from =
                String(req.query.from || "").trim() ||
                new Date(Date.now() - 29 * 864e5).toISOString().slice(0, 10);
            const to =
                String(req.query.to || "").trim() ||
                new Date().toISOString().slice(0, 10);
            const groupParam = String(req.query.group || "day").toLowerCase();
            const group = groupParam === "week" ? "week" : "day";

            const data = await buildDashboard({ shopId, from, to, group });

            // можно вернуть всё (фронт возьмёт только то, что нужно)
            res.json({
                scope: { from, to, group },
                ...data,
            });
        } catch (err) {
            next(err);
        }
    });

    return router;
}