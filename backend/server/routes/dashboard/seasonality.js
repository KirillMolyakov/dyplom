// server/routes/dashboard/seasonality.js
import express from "express";
import { query } from "../../db.js";

const router = express.Router();

/**
 * GET /api/dashboard/seasonality?from=YYYY-MM-DD&to=YYYY-MM-DD&shop_id=1
 *
 * Ответ:
 * {
 *   byDow:   [{ dow, label, value }],   // 0..6, Вс..Сб
 *   byHour:  [{ hour, label, value }],  // 0..23
 *   byMonth: [{ month, label, value }]  // 1..12
 * }
 */
router.get("/", async (req, res) => {
    try {
        const { from, to, shop_id } = req.query;
        const { ctx } = req;

        const fromDate = from || "2000-01-01"; // на всякий случай
        const toDate   = to   || new Date().toISOString().slice(0, 10);

        const sid = ctx?.shopId || (shop_id ? Number(shop_id) : null);
        if (!sid) {
            return res.status(400).json({ error: "shop_id is required" });
        }

        // 1) по дням недели
        const dowRows = await query(
            `
                SELECT
                    EXTRACT(DOW FROM s.created_at) AS dow,
                    SUM(si.price * si.qty)         AS revenue
                FROM sale_items si
                         JOIN sales s ON s.id = si.sale_id
                WHERE s.created_at::date BETWEEN $1::date AND $2::date
                  AND s.shop_id = $3
                GROUP BY EXTRACT(DOW FROM s.created_at)
                ORDER BY dow;
            `,
            [fromDate, toDate, sid]
        );

        // 2) по часам
        const hourRows = await query(
            `
            SELECT
              EXTRACT(HOUR FROM s.created_at) AS hour,
              SUM(si.price * si.qty)          AS revenue
            FROM sale_items si
              JOIN sales s ON s.id = si.sale_id
            WHERE s.created_at::date BETWEEN $1::date AND $2::date
              AND s.shop_id = $3
            GROUP BY EXTRACT(HOUR FROM s.created_at)
            ORDER BY hour;
            `,
            [fromDate, toDate, sid]
        );

        // 3) по месяцам (за весь период, не только from–to, чтобы не было пусто)
        const monthRows = await query(
            `
            SELECT
              EXTRACT(MONTH FROM s.created_at) AS month,
              SUM(si.price * si.qty)           AS revenue
            FROM sale_items si
              JOIN sales s ON s.id = si.sale_id
            WHERE s.shop_id = $1
            GROUP BY EXTRACT(MONTH FROM s.created_at)
            ORDER BY month;
            `,
            [sid]
        );

        // Нормализация 0..1 с минимальной видимой яркостью
        function normalize(rows, key = "revenue") {
            if (!rows.length) return [];
            const max = Math.max(...rows.map(r => Number(r[key]) || 0));
            if (max <= 0) return rows.map(r => ({ ...r, value: 0 }));

            return rows.map(r => {
                const raw = (Number(r[key]) || 0) / max;
                // если есть хоть что-то >0 – не даём сильнее 0.15
                const value = raw > 0 ? Math.max(raw, 0.15) : 0;
                return { ...r, value };
            });
        }

        const DOW_LABELS = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
        const MONTH_LABELS = ["Янв","Фев","Мар","Апр","Май","Июн","Июл","Авг","Сен","Окт","Ноя","Дек"];

        const byDow = normalize(dowRows).map(r => ({
            dow: Number(r.dow),
            label: DOW_LABELS[Number(r.dow)] ?? String(r.dow),
            value: r.value,
        }));

        const byHour = normalize(hourRows).map(r => ({
            hour: Number(r.hour),
            label: String(r.hour).padStart(2, "0"),
            value: r.value,
        }));

        const byMonth = normalize(monthRows).map(r => ({
            month: Number(r.month),
            label: MONTH_LABELS[Number(r.month) - 1] ?? String(r.month),
            value: r.value,
        }));

        res.json({ byDow, byHour, byMonth });
    } catch (err) {
        console.error("[/api/dashboard/seasonality] ERROR:", err);
        res.status(500).json({ error: "Ошибка загрузки сезонности" });
    }
});

export default router;
