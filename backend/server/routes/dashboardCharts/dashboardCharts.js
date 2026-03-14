// server/routes/dashboardCharts/dashboardCharts.js
import express from "express";
import { query } from "../../db.js";

const router = express.Router();

/**
 * GET /api/dashboard/charts?from=2025-11-01&to=2025-11-30&shop_id=1
 *
 * Ответ:
 * {
 *   categories: [{
 *     name,               // slug категории, как раньше (liquids, snus и т.п.)
 *     value,              // % выручки по категории (для графика)
 *     total_revenue,      // общая выручка категории
 *     total_qty,          // проданное количество
 *     share_qty,          // доля по количеству, %
 *     share_revenue       // доля по выручке, %
 *   }],
 *   finance:    [{ label, revenue, cost, profit }], // деньги по дням
 *   top_products: [{ id, name, category, total_qty, total_revenue, total_profit }]
 * }
 */
router.get("/", async (req, res) => {
    try {
        const { from, to, shop_id } = req.query;
        const { ctx } = req;

        const fromDate = from || new Date().toISOString().slice(0, 10);
        const toDate = to || new Date().toISOString().slice(0, 10);

        const sid = ctx?.shopId || (shop_id ? Number(shop_id) : null);

        if (!sid) {
            return res.status(400).json({ error: "shop_id is required" });
        }

        /* ---------- 1) Продажи по категориям ---------- */
        // считаем и количество, и выручку, и доли
        const categoriesRows = await query(
            `
                WITH sold AS (
                    SELECT
                        p.category                           AS category,
                        SUM(si.qty)                          AS total_qty,
                        SUM(si.qty * si.price)              AS total_revenue
                    FROM sale_items si
                             JOIN sales    s ON s.id = si.sale_id
                             JOIN products p ON p.id = si.product_id
                    WHERE s.created_at::date BETWEEN $1::date AND $2::date
                    AND s.shop_id = $3
                GROUP BY p.category
                    ),
                    agg AS (
                SELECT
                    SUM(total_qty)     AS sum_qty,
                    SUM(total_revenue) AS sum_revenue
                FROM sold
                    )
                SELECT
                    category AS name,
                    total_qty,
                    total_revenue,
                    ROUND(
                            (total_qty / NULLIF((SELECT sum_qty FROM agg), 0)) * 100,
                            2
                    ) AS share_qty,
                    ROUND(
                            (total_revenue / NULLIF((SELECT sum_revenue FROM agg), 0)) * 100,
                            2
                    ) AS share_revenue
                FROM sold
                ORDER BY total_revenue DESC;
            `,
            [fromDate, toDate, sid]
        );

        const categories = categoriesRows.map((r) => {
            const totalRevenue = Number(r.total_revenue) || 0;
            const totalQty = Number(r.total_qty) || 0;
            const shareQty = Number(r.share_qty) || 0;
            const shareRevenue = Number(r.share_revenue) || 0;

            return {
                // имя категории (slug) как раньше — для маппинга на русском в фронте
                name: r.name || "Без категории",
                // value — что рисуем на бар-чарте: доля по выручке
                value: shareRevenue,
                // доп. поля на будущее
                total_revenue: totalRevenue,
                total_qty: totalQty,
                share_qty: shareQty,
                share_revenue: shareRevenue,
            };
        });

        /* ---------- 2) Выручка / себестоимость / прибыль по дням ---------- */
        const financeRows = await query(
            `
                SELECT
                    TO_CHAR(s.created_at::date, 'DD.MM')   AS label,
                    SUM(si.price * si.qty)                 AS revenue,
                    SUM(si.cost_at_sale * si.qty)          AS cost,
                    SUM((si.price - si.cost_at_sale) * si.qty) AS profit
                FROM sale_items si
                         JOIN sales s ON s.id = si.sale_id
                WHERE s.created_at::date BETWEEN $1::date AND $2::date
                  AND s.shop_id = $3
                GROUP BY s.created_at::date
                ORDER BY s.created_at::date;
            `,
            [fromDate, toDate, sid]
        );

        const finance = financeRows.map((r) => ({
            label: r.label,
            revenue: Number(r.revenue) || 0,
            cost: Number(r.cost) || 0,
            profit: Number(r.profit) || 0,
        }));

        /* ---------- 3) Топ-товары по выручке ---------- */
        const topProductsRows = await query(
            `
            SELECT
                p.id,
                p.name,
                p.category,
                SUM(si.qty)                          AS total_qty,
                SUM(si.qty * si.price)              AS total_revenue,
                SUM((si.price - si.cost_at_sale) * si.qty) AS total_profit
            FROM sale_items si
            JOIN sales    s ON s.id = si.sale_id
            JOIN products p ON p.id = si.product_id
            WHERE s.created_at::date BETWEEN $1::date AND $2::date
              AND s.shop_id = $3
            GROUP BY p.id, p.name, p.category
            ORDER BY total_revenue DESC
            LIMIT 10;
            `,
            [fromDate, toDate, sid]
        );

        const top_products = topProductsRows.map((r) => ({
            id: r.id,
            name: r.name,
            category: r.category,
            total_qty: Number(r.total_qty) || 0,
            total_revenue: Number(r.total_revenue) || 0,
            total_profit: Number(r.total_profit) || 0,
        }));

        res.json({ categories, finance, top_products });
    } catch (err) {
        console.error("[/api/dashboard/charts] ERROR:", err);
        res.status(500).json({ error: "Ошибка загрузки диаграмм" });
    }
});

export default router;
