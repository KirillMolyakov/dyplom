// server/routes/reports.js
import express from "express";
import { query, one } from "../../db.js";

export function makeReportsRouter() {
    const router = express.Router();

    /* =========================================================================
     *  GET /api/reports/shift/:id — подробный отчёт по смене
     * ========================================================================= */
    router.get("/shift/:id", async (req, res, next) => {
        try {
            const id = Number(req.params.id);

            // 1) Достаём смену по id (без фильтра по shop_id из ctx)
            const shiftRow = await one(
                `SELECT
                     id,
                     shop_id,
                     opened_at,
                     closed_at,
                     opened_by,
                     closed_by,
                     COALESCE(opening_cash,0)::numeric AS opening_cash,
                     COALESCE(closing_cash,0)::numeric AS closing_cash
                 FROM shifts
                 WHERE id = $1`,
                [id]
            );

            if (!shiftRow) {
                return res.status(404).json({ error: "Смена не найдена" });
            }

            const sid = Number(shiftRow.shop_id); // реальный магазин смены
            const sh = shiftRow;

            /* ---------- Платежи ---------- */
            const pay =
                (await one(
                    `SELECT
                         COALESCE(SUM(CASE WHEN sp.method='CASH' THEN sp.amount END),0)::numeric AS cash,
                         COALESCE(SUM(CASE WHEN sp.method='CARD' THEN sp.amount END),0)::numeric AS card
                     FROM sales s
                     LEFT JOIN sale_payments sp
                       ON sp.sale_id = s.id AND sp.shop_id = s.shop_id
                     WHERE s.shop_id=$2
                       AND s.shift_id = $1
                       AND s.status = 'COMPLETED'`,
                    [id, sid]
                )) || { cash: 0, card: 0 };

            /* ---------- Итоги смены (оборот, скидки, количество чеков) ---------- */
            const sums =
                (await one(
                    `SELECT
                         COALESCE(SUM(s.totals_total),0)::numeric    AS turnover,
                             COALESCE(SUM(s.totals_discount),0)::numeric AS discounts,
                             COUNT(*)::int                               AS sales_count
                     FROM sales s
                     WHERE s.shop_id=$2
                       AND s.shift_id = $1
                       AND s.status = 'COMPLETED'`,
                    [id, sid]
                )) || { turnover: 0, discounts: 0, sales_count: 0 };

            /* ---------- Агрегаты по позициям ---------- */
            const itemsAgg =
                (await one(
                    `SELECT
                         COALESCE(SUM(si.qty),0)::numeric                   AS items_count,
                             COALESCE(SUM(si.qty * si.cost_at_sale),0)::numeric AS cogs
                     FROM sale_items si
                              JOIN sales s ON s.id = si.sale_id AND s.shop_id = si.shop_id
                     WHERE s.shop_id=$2
                       AND s.shift_id = $1
                       AND s.status = 'COMPLETED'`,
                    [id, sid]
                )) || { items_count: 0, cogs: 0 };

            /* ---------- Распределение по категориям ---------- */
            const byCatRows = await query(
                `SELECT
                     split_part(si.product_key, ':', 1)              AS category,
                     SUM(si.qty)::numeric                            AS qty,
                     SUM(si.price*si.qty - si.discount_abs)::numeric AS revenue,
                     SUM(si.qty*si.cost_at_sale)::numeric            AS cogs
                 FROM sale_items si
                 JOIN sales s ON s.id = si.sale_id AND s.shop_id = si.shop_id
                 WHERE s.shop_id=$2
                   AND s.shift_id = $1
                   AND s.status = 'COMPLETED'
                 GROUP BY 1
                 ORDER BY 1`,
                [id, sid]
            );

            /* ---------- Движения наличных ---------- */
            const movementsDb = await query(
                `SELECT id, ts, type, amount::numeric AS amount, comment
                 FROM cash_movements
                 WHERE shift_id=$1
                 ORDER BY ts ASC, id ASC`,
                [id]
            );

            const mvAgg =
                (await one(
                    `SELECT
                         COALESCE(SUM(CASE WHEN type='CASH_IN'  THEN amount END),0)::numeric AS cash_in_total,
                         COALESCE(SUM(CASE WHEN type='CASH_OUT' THEN amount END),0)::numeric AS cash_out_total,
                         COALESCE(SUM(CASE WHEN type='CLOSE'    THEN amount END),0)::numeric AS close_total
                     FROM cash_movements
                     WHERE shift_id=$1`,
                    [id]
                )) || { cash_in_total: 0, cash_out_total: 0, close_total: 0 };

            const openRow = await one(
                `SELECT amount::numeric AS amount
                 FROM cash_movements
                 WHERE shift_id=$1 AND type='OPEN'
                 ORDER BY ts ASC, id ASC
                 LIMIT 1`,
                [id]
            );
            const firstCashInRow = await one(
                `SELECT id, ts, amount::numeric AS amount
                 FROM cash_movements
                 WHERE shift_id=$1 AND type='CASH_IN'
                 ORDER BY ts ASC, id ASC
                     LIMIT 1`,
                [id]
            );

            const openingCash =
                Number(sh.opening_cash || 0) ||
                Number(openRow?.amount || 0) ||
                Number(firstCashInRow?.amount || 0);

            const openingFromCashIn =
                !Number(sh.opening_cash || 0) && !openRow?.amount
                    ? Number(firstCashInRow?.amount || 0)
                    : 0;

            const cashInNet = Number(mvAgg.cash_in_total || 0) - Number(openingFromCashIn || 0);
            const cashOut = Number(mvAgg.cash_out_total || 0);
            const cashSales = Number(pay.cash || 0);

            const expectedCash = +(
                (openingCash || 0) + (cashInNet || 0) - (cashOut || 0) + (cashSales || 0)
            ).toFixed(2);

            const closingCash = Number(sh.closing_cash || 0) || Number(mvAgg.close_total || 0);

            // синтетические OPEN/CLOSE если их нет в movements
            const haveOpen = movementsDb.some((m) => m.type === "OPEN");
            const haveClose = movementsDb.some((m) => m.type === "CLOSE");
            const synthetic = [];

            if (!haveOpen && sh.opened_at) {
                synthetic.push({
                    id: null,
                    ts: sh.opened_at,
                    type: "OPEN",
                    amount: openingCash,
                    comment: "Открытие (из shifts/эвристики)",
                });
            }
            if (!haveClose && sh.closed_at) {
                synthetic.push({
                    id: null,
                    ts: sh.closed_at,
                    type: "CLOSE",
                    amount: closingCash,
                    comment: "Закрытие (из shifts/агрегатов)",
                });
            }

            const movements = [...synthetic, ...movementsDb].sort((a, b) => {
                const ta = new Date(a.ts).getTime() || 0;
                const tb = new Date(b.ts).getTime() || 0;
                return ta === tb ? (a.id || 0) - (b.id || 0) : ta - tb;
            });

            /* ---------- Продажи и позиции по чекам ---------- */
            const sales = await query(
                `SELECT id,
                        completed_at,
                        totals_subtotal::numeric    AS subtotal,
                         totals_discount::numeric    AS discount,
                         totals_total::numeric       AS total,
                         order_discount_abs::numeric AS order_discount
                 FROM sales
                 WHERE shop_id=$2
                   AND shift_id=$1
                   AND status='COMPLETED'
                 ORDER BY id ASC`,
                [id, sid]
            );
            const saleIds = sales.map((s) => Number(s.id));

            let items = [];
            let pays = [];
            if (saleIds.length) {
                items = await query(
                    `SELECT id, sale_id, product_id, product_key, name,
                            price::numeric, qty::numeric, discount_abs::numeric, cost_at_sale::numeric
                     FROM sale_items
                     WHERE shop_id=$2
                       AND sale_id = ANY($1)
                     ORDER BY sale_id ASC, id ASC`,
                    [saleIds, sid]
                );
                pays = await query(
                    `SELECT id, sale_id, method, amount::numeric
                     FROM sale_payments
                     WHERE shop_id=$2
                       AND sale_id = ANY($1)
                     ORDER BY sale_id ASC, id ASC`,
                    [saleIds, sid]
                );
            }

            const salesOut = sales.map((s) => {
                const its = items.filter((i) => Number(i.sale_id) === Number(s.id));
                const paym = pays.filter((p) => Number(p.sale_id) === Number(s.id));

                const itemsDiscount = its.reduce(
                    (a, it) => a + Number(it.discount_abs || 0),
                    0
                );
                const orderDiscount = Number(s.order_discount) || 0;
                const totalDiscount = itemsDiscount + orderDiscount;

                const baseSum =
                    its.reduce(
                        (a, it) => a + Number(it.price || 0) * Number(it.qty || 0),
                        0
                    ) || 0;

                const itemsOut = its.map((it) => {
                    const qty = Number(it.qty) || 0;
                    const price = Number(it.price) || 0;
                    const base = price * qty;

                    let share = baseSum > 0 ? orderDiscount * (base / baseSum) : 0;
                    share = +share.toFixed(2);

                    const itemDisc = Number(it.discount_abs || 0);
                    const revenue = +(base - itemDisc - share).toFixed(2);
                    const cogs = +(Number(it.cost_at_sale || 0) * qty).toFixed(2);
                    const [cat] = String(it.product_key || "").split(":");

                    return {
                        id: Number(it.id),
                        product_id: it.product_id,
                        name: it.name || null,
                        category: cat || null,
                        qty,
                        price,
                        discount_abs: itemDisc,
                        order_discount_share: share,
                        total: revenue,
                        cost_at_sale: Number(it.cost_at_sale) || 0,
                        margin: +(revenue - cogs).toFixed(2),
                    };
                });

                return {
                    id: Number(s.id),
                    completed_at: s.completed_at,
                    totals: {
                        subtotal: Number(s.subtotal) || 0,
                        discount: Number(s.discount) || 0,
                        total: Number(s.total) || 0,
                        order_discount: orderDiscount,
                    },
                    discounts: {
                        items: +itemsDiscount.toFixed(2),
                        order: +orderDiscount.toFixed(2),
                        total: +totalDiscount.toFixed(2),
                    },
                    payments: paym.map((p) => ({
                        id: Number(p.id),
                        method: p.method,
                        amount: Number(p.amount) || 0,
                    })),
                    items: itemsOut,
                };
            });

            /* ---------- Ответ ---------- */
            res.json({
                scope: { type: "SHIFT", shift_id: id },

                shift: {
                    opened_at: sh.opened_at,
                    closed_at: sh.closed_at,
                    opened_by: sh.opened_by,
                    closed_by: sh.closed_by,
                },

                opening_cash: openingCash,
                closing_cash: closingCash,

                payments: {
                    cash: Number(pay.cash || 0),
                    card: Number(pay.card || 0),
                    turnover: Number(sums.turnover || 0),
                    expectedCash,
                },

                cash: {
                    opening: openingCash,
                    cash_in: +cashInNet.toFixed(2),
                    cash_out: +cashOut.toFixed(2),
                    cash_sales: +cashSales.toFixed(2),
                    expected: expectedCash,
                    closing: closingCash,
                    movements: movements.map((m) => ({
                        id: m.id ? Number(m.id) : null,
                        ts: m.ts,
                        type: m.type,
                        amount: Number(m.amount || 0),
                        comment: m.comment || null,
                    })),
                },

                cash_movements: movements,
                cash_movements_totals: {
                    open: openingCash,
                    cash_in: +cashInNet.toFixed(2),
                    cash_out: +cashOut.toFixed(2),
                    close: closingCash,
                },

                discounts: Number(sums.discounts || 0),
                sales_count: Number(sums.sales_count || 0),
                items_count: Number(itemsAgg.items_count || 0),
                cogs: Number(itemsAgg.cogs || 0),
                profit: Number((sums.turnover || 0) - (itemsAgg.cogs || 0)),

                by_category: byCatRows.map((r) => ({
                    category: r.category,
                    qty: Number(r.qty || 0),
                    revenue: Number(r.revenue || 0),
                    cogs: Number(r.cogs || 0),
                    margin: Number((r.revenue || 0) - (r.cogs || 0)),
                })),

                sales: salesOut,
            });
        } catch (err) {
            next(err);
        }
    });

    /* =========================================================================
     *  GET /api/reports/day?date=YYYY-MM-DD — сводка за день
     * ========================================================================= */
    router.get("/day", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const date =
                String(req.query.date || "").trim() ||
                new Date().toISOString().slice(0, 10);

            const pay =
                (await one(
                    `SELECT
                         COALESCE(SUM(CASE WHEN sp.method='CASH' THEN sp.amount END),0)::numeric AS cash,
                             COALESCE(SUM(CASE WHEN sp.method='CARD' THEN sp.amount END),0)::numeric AS card
                     FROM sales s
                              LEFT JOIN sale_payments sp ON sp.sale_id = s.id AND sp.shop_id = s.shop_id
                     WHERE s.shop_id=$2
                       AND s.status='COMPLETED'
                       AND s.completed_at::date = $1::date`,
                    [date, shopId || 1]
                )) || { cash: 0, card: 0 };

            const sums =
                (await one(
                    `SELECT
                         COALESCE(SUM(s.totals_total),0)::numeric    AS turnover,
                             COALESCE(SUM(s.totals_discount),0)::numeric AS discounts,
                             COUNT(*)::int                               AS sales_count
                     FROM sales s
                     WHERE s.shop_id=$2
                       AND s.status='COMPLETED'
                       AND s.completed_at::date = $1::date`,
                    [date, shopId || 1]
                )) || { turnover: 0, discounts: 0, sales_count: 0 };

            const itemsAgg =
                (await one(
                    `SELECT
                         COALESCE(SUM(si.qty),0)::numeric                   AS items_count,
                             COALESCE(SUM(si.qty * si.cost_at_sale),0)::numeric AS cogs
                     FROM sale_items si
                              JOIN sales s ON s.id = si.sale_id AND s.shop_id = si.shop_id
                     WHERE s.shop_id=$2
                       AND s.status='COMPLETED'
                       AND s.completed_at::date = $1::date`,
                    [date, shopId || 1]
                )) || { items_count: 0, cogs: 0 };

            const byCatRows = await query(
                `SELECT
                     split_part(si.product_key, ':', 1)              AS category,
                     SUM(si.qty)::numeric                            AS qty,
                         SUM(si.price*si.qty - si.discount_abs)::numeric AS revenue,
                         SUM(si.qty*si.cost_at_sale)::numeric            AS cogs
                 FROM sale_items si
                          JOIN sales s ON s.id = si.sale_id AND s.shop_id = si.shop_id
                 WHERE s.shop_id=$2
                   AND s.status='COMPLETED'
                   AND s.completed_at::date = $1::date
                 GROUP BY 1
                 ORDER BY 1`,
                [date, shopId || 1]
            );

            const out = {
                scope: { type: "DAY", date },
                payments: {
                    cash: Number(pay.cash || 0),
                    card: Number(pay.card || 0),
                    turnover: Number(sums.turnover || 0),
                    expectedCash: Number(pay.cash || 0),
                },
                discounts: Number(sums.discounts || 0),
                sales_count: Number(sums.sales_count || 0),
                items_count: Number(itemsAgg.items_count || 0),
                cogs: Number(itemsAgg.cogs || 0),
                profit: Number((sums.turnover || 0) - (itemsAgg.cogs || 0)),
                by_category: byCatRows.map((r) => ({
                    category: r.category,
                    qty: Number(r.qty || 0),
                    revenue: Number(r.revenue || 0),
                    cogs: Number(r.cogs || 0),
                    margin: Number((r.revenue || 0) - (r.cogs || 0)),
                })),
            };

            res.json(out);
        } catch (err) {
            next(err);
        }
    });

    /* =========================================================================
     *  GET /api/reports/stock — отчёт по остаткам
     * ========================================================================= */
    router.get("/stock", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const sid = shopId || 1;

            const rows = await query(
                `
                    SELECT
                        p.id,
                        p.category                                   AS category_key,
                        COALESCE(c.title, p.category)                AS category_title,
                        p.sku,
                        p.price::numeric                             AS price,
                            COALESCE(i.qty, 0)::numeric                  AS qty,
                            COALESCE(i.avg_cost, 0)::numeric             AS avg_cost,
                            b.id                                         AS brand_id,
                        COALESCE(b.name, 'Без бренда')               AS brand_name,
                        f.name                                       AS flavor_name,
                        TRIM(BOTH ' ' FROM
                             CASE
                                 WHEN p.category = 'liquids' THEN
                                     CONCAT_WS(' ', COALESCE(b.name,'Без бренда'), COALESCE(f.name,''),
                                               CASE WHEN p.volume_ml   IS NOT NULL THEN p.volume_ml  || 'мл' END,
                                               CASE WHEN p.strength_mg IS NOT NULL THEN p.strength_mg|| 'мг' END)
                                 WHEN p.category = 'disposables' THEN
                                     CONCAT_WS(' ', COALESCE(p.name,'Одноразка'), '—', COALESCE(f.name,''),
                                               CASE WHEN p.puff_count  IS NOT NULL THEN p.puff_count  || ' затяжек' END,
                                               CASE WHEN p.strength_mg IS NOT NULL THEN p.strength_mg || 'мг' END)
                                 WHEN p.category IN ('pouches','snus') THEN
                                     CONCAT_WS(' ', COALESCE(b.name,'Без бренда'), '—', COALESCE(f.name,''),
                                               CASE WHEN p.strength_mg IS NOT NULL THEN p.strength_mg || 'мг' END)
                                 WHEN p.category = 'coils' THEN
                                     CONCAT_WS(' ', COALESCE(b.name,'Без бренда'), 'Испаритель', NULLIF(p.resistance_ohm,''))
                                 WHEN p.category = 'cartridges' THEN
                                     CONCAT_WS(' ', COALESCE(b.name,'Без бренда'), 'Картридж', NULLIF(p.model,''))
                                 WHEN p.category = 'vapes' THEN
                                     CONCAT_WS(' ', COALESCE(b.name,'Без бренда'),
                                               COALESCE(p.name,'Вейп'),
                                               CASE WHEN p.color IS NOT NULL AND p.color <> '' THEN '(' || p.color || ')' END)
                                 ELSE COALESCE(p.name, COALESCE(b.name,'Товар'))
                                 END
                        ) AS display_name
                    FROM products p
                             LEFT JOIN inventory  i ON i.product_id = p.id AND i.shop_id = p.shop_id
                             LEFT JOIN brands     b ON b.id = p.brand_id  AND b.shop_id = p.shop_id
                             LEFT JOIN flavors    f ON f.id = p.flavor_id AND f.shop_id = p.shop_id
                             LEFT JOIN categories c ON c.key = p.category
                    WHERE p.shop_id = $1 AND COALESCE(i.qty,0) > 0
                    ORDER BY category_title, COALESCE(b.name, 'Без бренда'),
                             LOWER(TRIM(BOTH ' ' FROM COALESCE(p.name,''))), p.id
                `,
                [sid]
            );

            const items = rows.map((r) => {
                const qty = Number(r.qty) || 0;
                const avg_cost = Number(r.avg_cost) || 0;
                const price = Number(r.price) || 0;
                const inventory_cost = +(qty * avg_cost).toFixed(2);
                const if_sold_revenue = +(qty * price).toFixed(2);
                const if_sold_profit = +(
                    if_sold_revenue - inventory_cost
                ).toFixed(2);

                return {
                    product_id: Number(r.id),
                    sku: r.sku || null,
                    name: r.display_name || r.sku || `#${r.id}`,
                    category: r.category_key,
                    category_title: r.category_title,
                    brand_id: r.brand_id ? Number(r.brand_id) : null,
                    brand: r.brand_name,
                    qty: Number(r.qty) || 0,
                    avg_cost: Number(r.avg_cost) || 0,
                    price: Number(r.price) || 0,
                    inventory_cost,
                    if_sold_revenue,
                    if_sold_profit,
                };
            });

            const byCat = new Map();
            for (const it of items) {
                const key = it.category;
                const acc =
                    byCat.get(key) || {
                        category_key: key,
                        category_title: it.category_title || key,
                        qty: 0,
                        inventory_cost: 0,
                        if_sold_revenue: 0,
                        if_sold_profit: 0,
                        items: [],
                    };
                acc.qty += it.qty;
                acc.inventory_cost += it.inventory_cost;
                acc.if_sold_revenue += it.if_sold_revenue;
                acc.if_sold_profit += it.if_sold_profit;
                acc.items.push(it);
                byCat.set(key, acc);
            }

            const by_category = Array.from(byCat.values())
                .map((c) => ({
                    ...c,
                    qty: +c.qty.toFixed(2),
                    inventory_cost: +c.inventory_cost.toFixed(2),
                    if_sold_revenue: +c.if_sold_revenue.toFixed(2),
                    if_sold_profit: +c.if_sold_profit.toFixed(2),
                }))
                .sort((a, b) =>
                    a.category_title.localeCompare(b.category_title, "ru")
                );

            const totals = items.reduce(
                (a, it) => {
                    a.inventory_cost += it.inventory_cost;
                    a.if_sold_revenue += it.if_sold_revenue;
                    a.if_sold_profit += it.if_sold_profit;
                    return a;
                },
                { inventory_cost: 0, if_sold_revenue: 0, if_sold_profit: 0 }
            );

            res.json({
                categories_count: by_category.length,
                positions_count: items.length,
                total_inventory_cost: +totals.inventory_cost.toFixed(2),
                total_if_sold_revenue: +totals.if_sold_revenue.toFixed(2),
                total_if_sold_profit: +totals.if_sold_profit.toFixed(2),
                by_category,
            });
        } catch (err) {
            next(err);
        }
    });

    /* =========================================================================
     *  GET /api/reports/day/:date/shifts — список смен за день
     * ========================================================================= */
    router.get("/day/:date/shifts", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const date = String(req.params.date || "").slice(0, 10);

            const rows = await query(
                `
                    WITH s AS (
                        SELECT id, opened_at, closed_at
                        FROM shifts
                        WHERE shop_id=$2
                          AND (
                            opened_at::date = $1::date
                                OR closed_at::date = $1::date
                                OR EXISTS (
                                SELECT 1 FROM sales x
                                WHERE x.shop_id=$2 AND x.shift_id = shifts.id
                                AND x.status='COMPLETED'
                                AND x.completed_at::date = $1::date
                                )
                            )
                    )
                    SELECT s.id,
                           s.opened_at,
                           s.closed_at,
                           COALESCE(SUM(sa.totals_total),0)::numeric      AS turnover,
                            COALESCE(SUM(sa.totals_discount),0)::numeric   AS discounts,
                            COUNT(sa.*)::int                               AS sales_count,
                            COALESCE(SUM(si.qty*si.cost_at_sale),0)::numeric AS cogs
                    FROM s
                             LEFT JOIN sales sa ON sa.shift_id = s.id AND sa.shop_id=$2
                        AND sa.status='COMPLETED'
                        AND sa.completed_at::date = $1::date
                        LEFT JOIN sale_items si ON si.sale_id = sa.id AND si.shop_id=$2
                    GROUP BY s.id, s.opened_at, s.closed_at
                    ORDER BY s.id DESC
                `,
                [date, shopId || 1]
            );

            res.json({
                date,
                shifts: rows.map((r) => ({
                    id: Number(r.id),
                    opened_at: r.opened_at,
                    closed_at: r.closed_at,
                    turnover: Number(r.turnover || 0),
                    discounts: Number(r.discounts || 0),
                    cogs: Number(r.cogs || 0),
                    profit: Number((r.turnover || 0) - (r.cogs || 0)),
                    sales_count: Number(r.sales_count || 0),
                })),
            });
        } catch (e) {
            next(e);
        }
    });

    return router;
}