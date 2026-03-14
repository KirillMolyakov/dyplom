// server/routes/sales/sales.js
import express from "express";
import { Pool } from "pg";

class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

const round2 = (n) => Math.round(Number(n || 0) * 100) / 100;
const EPS = 0.01;
const MAX_TOTAL_DISCOUNT_PERCENT = 100;

/* ====== Смена ====== */
async function resolveShiftId(client, shopId, explicitShiftId) {
    if (explicitShiftId) {
        const { rows } = await client.query(
            `SELECT id
             FROM public.shifts
             WHERE id = $1 AND shop_id = $2 AND closed_at IS NULL
                 LIMIT 1`,
            [explicitShiftId, shopId || 1],
        );
        if (!rows.length) throw new HttpError(400, "Смена не найдена или уже закрыта");
        return Number(explicitShiftId);
    }
    const { rows } = await client.query(
        `SELECT id
         FROM public.shifts
         WHERE shop_id = $1 AND closed_at IS NULL
         ORDER BY opened_at DESC
             LIMIT 1`,
        [shopId || 1],
    );
    if (!rows.length) throw new HttpError(400, "Нет открытой смены: откройте смену");
    return Number(rows[0].id);
}

/* ====== Списание остатков ====== */
async function applyInventoryDeltaOnSale(client, saleId, shopId) {
    const { rows: sum } = await client.query(
        `SELECT product_id, SUM(qty)::numeric AS qty
         FROM public.sale_items
         WHERE sale_id = $1::int AND shop_id = $2::int
         GROUP BY product_id`,
        [Number(saleId), Number(shopId) || 1],
    );
    if (!sum.length) return;

    await client.query(
        `INSERT INTO public.inventory (shop_id, product_id, qty, avg_cost)
         SELECT DISTINCT $2::int, si.product_id, 0, 0
         FROM public.sale_items si
         WHERE si.sale_id = $1::int
           AND si.shop_id = $2::int
           AND NOT EXISTS (
             SELECT 1
             FROM public.inventory i
             WHERE i.shop_id = $2::int AND i.product_id = si.product_id
             )`,
        [Number(saleId), Number(shopId) || 1],
    );

    const productIds = sum.map((r) => Number(r.product_id));
    await client.query(
        `SELECT product_id
         FROM public.inventory
         WHERE shop_id = $2::int
           AND product_id = ANY($1::int[])
             FOR UPDATE`,
        [productIds, Number(shopId) || 1],
    );

    const { rows: cur } = await client.query(
        `SELECT product_id, qty::numeric AS qty
         FROM public.inventory
         WHERE shop_id = $2::int
           AND product_id = ANY($1::int[])`,
        [productIds, Number(shopId) || 1],
    );

    const curMap = new Map(cur.map((r) => [Number(r.product_id), Number(r.qty)]));
    for (const r of sum) {
        const have = curMap.get(Number(r.product_id)) ?? 0;
        const need = Number(r.qty) || 0;
        if (have + EPS < need) {
            throw new HttpError(
                409,
                `Недостаточно остатка по товару ${r.product_id}: есть ${have}, нужно ${need}`,
            );
        }
    }

    await client.query(
        `UPDATE public.inventory i
         SET qty = i.qty - s.qty
             FROM (
            SELECT product_id, SUM(qty)::numeric AS qty
            FROM public.sale_items
            WHERE sale_id = $1::int AND shop_id = $2::int
             GROUP BY product_id
             ) s
         WHERE i.shop_id = $2::int
           AND i.product_id = s.product_id`,
        [Number(saleId), Number(shopId) || 1],
    );

    await client.query(
        `INSERT INTO public.stock_ledger (product_id, ts, type, qty_change, ref_table, ref_id)
         SELECT product_id, NOW(), 'SALE', -qty, 'sales', $1::int
         FROM (
                  SELECT product_id, SUM(qty)::numeric AS qty
                  FROM public.sale_items
                  WHERE sale_id = $1::int AND shop_id = $2::int
                  GROUP BY product_id
              ) x
             ON CONFLICT (ref_table, ref_id, product_id) DO NOTHING`,
        [Number(saleId), Number(shopId) || 1],
    );
}

/* ====== Лояльность ====== */
async function applyLoyaltyIfAny(client, saleId, shopId, cardNumber) {
    if (!cardNumber) return null;

    const { rows } = await client.query(
        `SELECT number, discount_percent, is_active
         FROM public.loyalty_cards
         WHERE shop_id = $1 AND number = $2
         ORDER BY issued_at DESC NULLS LAST
             LIMIT 1`,
        [Number(shopId) || 1, Number(cardNumber)],
    );
    const card = rows[0];
    if (!card || !card.is_active) throw new HttpError(400, "Карта не найдена или неактивна");

    const { rows: aggRows } = await client.query(
        `SELECT
             COALESCE(SUM(si.price * si.qty), 0)::numeric    AS subtotal,
                 COALESCE(SUM(si.discount_abs), 0)::numeric      AS lineDisc,
                 COALESCE(MAX(s.order_discount_abs), 0)::numeric AS orderDisc
         FROM public.sales s
                  LEFT JOIN public.sale_items si ON si.sale_id = s.id
         WHERE s.id = $1
         GROUP BY s.id`,
        [saleId],
    );
    const agg = aggRows[0] || {};
    const subtotal = Number(agg.subtotal || 0);
    const lineDisc = Number(agg.lineDisc || 0);
    const orderDisc = Number(agg.orderDisc || 0);

    const nominalAbs = Math.max(0, round2(subtotal * Number(card.discount_percent) / 100));
    const capAbs = round2(subtotal * MAX_TOTAL_DISCOUNT_PERCENT / 100);
    const already = round2(lineDisc + orderDisc);
    const allowed = Math.max(0, round2(capAbs - already));
    const appliedAbs = Math.min(nominalAbs, allowed);
    if (appliedAbs <= 0) return null;

    await client.query(
        `UPDATE public.sales
         SET loyalty_card_number = $2,
             order_discount_abs  = COALESCE(order_discount_abs, 0) + $3
         WHERE id = $1`,
        [saleId, Number(card.number), appliedAbs],
    );
    return {
        card_number: Number(card.number),
        percent: Number(card.discount_percent),
        applied_abs: appliedAbs,
    };
}

/* ====== Итоги ====== */
async function computeTotals(client, saleId) {
    const { rows } = await client.query(
        `SELECT price, qty, discount_abs
         FROM public.sale_items
         WHERE sale_id = $1`,
        [saleId],
    );
    const subtotal = rows.reduce(
        (s, r) => s + Number(r.price) * Number(r.qty),
        0,
    );
    const lineDisc = rows.reduce(
        (s, r) => s + Number(r.discount_abs || 0),
        0,
    );
    const { rows: srow } = await client.query(
        `SELECT order_discount_abs
         FROM public.sales
         WHERE id = $1`,
        [saleId],
    );
    const orderDisc = Number(srow[0]?.order_discount_abs || 0);
    const discount = Math.min(subtotal, lineDisc + orderDisc);
    const total = Math.max(0, subtotal - discount);
    return {
        subtotal: round2(subtotal),
        discount: round2(discount),
        total: round2(total),
    };
}

/* ====== Промо ====== */
async function applyCampaignIfAny(client, saleId, shopId, promoPayload) {
    if (!promoPayload?.campaign_id) {
        return {
            applied: false,
            reason: "не выбиралась",
            appliedAbs: 0,
            campaign: null,
        };
    }

    const { rows: agg } = await client.query(
        `SELECT
             COALESCE(SUM(si.price * si.qty), 0)::numeric    AS subtotal,
                 COALESCE(SUM(si.discount_abs), 0)::numeric      AS lineDisc,
                 COALESCE(MAX(s.order_discount_abs), 0)::numeric AS orderDisc
         FROM public.sales s
                  LEFT JOIN public.sale_items si ON si.sale_id = s.id
         WHERE s.id = $1
         GROUP BY s.id`,
        [saleId],
    );
    const subtotal = Number(agg?.[0]?.subtotal || 0);
    const lineDisc = Number(agg?.[0]?.lineDisc || 0);
    const orderDisc = Number(agg?.[0]?.orderDisc || 0);

    const { rows: crow } = await client.query(
        `SELECT id,
                partner_id,
                discount_type,
                discount_value,
                is_active,
                date_start::date AS ds,
                 date_end::date   AS de
         FROM public.collab_campaigns
         WHERE id = $1 AND shop_id = $2
             LIMIT 1`,
        [Number(promoPayload.campaign_id), Number(shopId) || 1],
    );
    const camp = crow[0];
    if (!camp) {
        return {
            applied: false,
            reason: "кампания не найдена",
            appliedAbs: 0,
            campaign: null,
        };
    }

    const today = (await client.query(`SELECT CURRENT_DATE::date AS d`)).rows[0].d;
    const activeByDate = (!camp.ds || today >= camp.ds) && (!camp.de || today <= camp.de);
    if (!camp.is_active || !activeByDate) {
        return {
            applied: false,
            reason: "вне дат/выключена",
            appliedAbs: 0,
            campaign: camp,
        };
    }

    let nominal = 0;
    if (String(camp.discount_type).toUpperCase() === "PERCENT") {
        nominal = round2(subtotal * Number(camp.discount_value) / 100);
    } else if (String(camp.discount_type).toUpperCase() === "ABS") {
        nominal = round2(Number(camp.discount_value) || 0);
    }

    const capAbs = round2(subtotal * MAX_TOTAL_DISCOUNT_PERCENT / 100);
    const already = round2(lineDisc + orderDisc);
    const allowed = Math.max(0, round2(capAbs - already));
    const appliedAbs = Math.min(Math.max(0, nominal), allowed);

    if (appliedAbs <= 0) {
        return {
            applied: false,
            reason: "лимит скидок достигнут",
            appliedAbs: 0,
            campaign: camp,
        };
    }

    await client.query(
        `UPDATE public.sales
         SET order_discount_abs = COALESCE(order_discount_abs, 0) + $2,
             collab_campaign_id = $3,
             collab_partner_id  = $4
         WHERE id = $1`,
        [saleId, appliedAbs, camp.id, camp.partner_id ?? null],
    );

    return { applied: true, reason: null, appliedAbs, campaign: camp };
}

/* ====== Провести чек ====== */
async function chargeSaleById(client, saleId, shopId) {
    const { rows: srows } = await client.query(
        `SELECT *
         FROM public.sales
         WHERE id = $1
             FOR UPDATE`,
        [saleId],
    );
    if (!srows.length) throw new HttpError(404, "Чек не найден");
    const sale = srows[0];
    if (sale.status !== "DRAFT") throw new HttpError(409, "Чек уже проведён");
    if (Number(sale.shop_id) !== Number(shopId || 1)) {
        throw new HttpError(403, "Другой магазин");
    }

    const totals = await computeTotals(client, saleId);
    const { rows: pays } = await client.query(
        `SELECT id, method, amount::numeric AS amount
         FROM public.sale_payments
         WHERE sale_id = $1 AND shop_id = $2
         ORDER BY id ASC`,
        [saleId, shopId || 1],
    );
    let totalPaid = round2(
        pays.reduce((s, p) => s + Number(p.amount || 0), 0),
    );

    if (totalPaid + EPS < totals.total) {
        const need = round2(totals.total - totalPaid);
        const cash = pays.find(
            (p) => String(p.method).toUpperCase() === "CASH",
        );
        if (cash) {
            const newAmt = round2(Number(cash.amount || 0) + need);
            await client.query(
                `UPDATE public.sale_payments
                 SET amount = $1
                 WHERE id = $2`,
                [newAmt, cash.id],
            );
            totalPaid = round2(totalPaid + need);
        }
    }

    if (totalPaid + EPS < totals.total) {
        throw new HttpError(400, "Недостаточно оплаты");
    }

    const changeAbs = round2(Math.max(0, totalPaid - totals.total));
    await applyInventoryDeltaOnSale(client, saleId, shopId);

    await client.query(
        `UPDATE public.sales
         SET status          = 'COMPLETED',
             completed_at    = NOW(),
             totals_subtotal = $1,
             totals_discount = $2,
             totals_total    = $3,
             change_abs      = $4
         WHERE id = $5`,
        [totals.subtotal, totals.discount, totals.total, changeAbs, saleId],
    );

    return { totals, changeAbs };
}

/* ====== Router ====== */
export function makeSalesRouter(pool /** @type {Pool} */) {
    const router = express.Router();

    /* ---------- Добавление позиции в уже существующий чек ---------- */
    router.post("/:id/items", async (req, res, next) => {
        const { shopId } = req.ctx || {};
        const saleId = Number(req.params.id);
        const { product_id, price, qty = 1, discount_abs = 0 } = req.body || {};
        if (!product_id) {
            return res.status(400).json({ error: "product_id required" });
        }

        const client = await pool.connect();
        try {
            await client.query("BEGIN");

            const unitCost = await (async () => {
                const { rows: inv } = await client.query(
                    `SELECT avg_cost::numeric AS cost
                     FROM public.inventory
                     WHERE shop_id = $2 AND product_id = $1
                         LIMIT 1`,
                    [product_id, shopId || 1],
                );
                if (inv.length && inv[0].cost != null) {
                    return Number(inv[0].cost) || 0;
                }

                const { rows: last } = await client.query(
                    `SELECT pi.purchase_price::numeric AS cost
                     FROM public.purchase_items pi
                              JOIN public.purchases p ON p.id = pi.purchase_id
                     WHERE pi.product_id = $1
                       AND p.shop_id      = $2
                       AND p.status IN ('CONFIRMED','SUBMITTED')
                     ORDER BY COALESCE(p.confirmed_at, p.submitted_at, p.created_at) DESC
                         LIMIT 1`,
                    [product_id, shopId || 1],
                );
                return last.length ? Number(last[0].cost) || 0 : 0;
            })();

            const { rows: prow } = await client.query(
                `SELECT name FROM public.products WHERE id = $1`,
                [product_id],
            );
            const productName = (prow[0]?.name || "").toString().trim() || "Товар";

            await client.query(
                `INSERT INTO public.sale_items
                 (sale_id, shop_id, product_id, product_name, price, qty, discount_abs, cost_at_sale)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
                [
                    saleId,
                    shopId || 1,
                    product_id,
                    productName,
                    price || 0,
                    qty,
                    discount_abs,
                    unitCost,
                ],
            );

            await client.query("COMMIT");
            res.json({ ok: true });
        } catch (e) {
            await client.query("ROLLBACK");
            next(e);
        } finally {
            client.release();
        }
    });

    /* ---------- Создать и провести чек ---------- */
    router.post("/charge", async (req, res, next) => {
        const { shopId } = req.ctx || {};
        const b = req.body || {};
        const client = await pool.connect();
        try {
            await client.query("BEGIN");

            const shiftId = await resolveShiftId(
                client,
                shopId || 1,
                Number(b.shift_id) || null,
            );

            let createdByUserId = Number(req.ctx?.user?.id);
            if (!Number.isInteger(createdByUserId) || createdByUserId <= 0) {
                createdByUserId = null;
            }

            const { rows: srows } = await client.query(
                `INSERT INTO public.sales
                     (shift_id, shop_id, status, created_by_user_id, loyalty_card_number)
                 VALUES ($1,$2,'DRAFT',$3,$4)
                     RETURNING id`,
                [shiftId, shopId || 1, createdByUserId, b.loyalty_card_number ?? null],
            );
            const saleId = srows[0].id;

            const incomingItems = Array.isArray(b.items)
                ? b.items
                : Array.isArray(b?.cart?.items)
                    ? b.cart.items
                    : [];

            for (const it of incomingItems) {
                const pid = Number(it.product_id);
                if (!pid) continue;

                const unitCost = await (async () => {
                    const { rows: inv } = await client.query(
                        `SELECT avg_cost::numeric AS cost
                         FROM public.inventory
                         WHERE shop_id = $2 AND product_id = $1
                             LIMIT 1`,
                        [pid, shopId || 1],
                    );
                    if (inv.length && inv[0].cost != null) {
                        return Number(inv[0].cost) || 0;
                    }

                    const { rows: last } = await client.query(
                        `SELECT pi.purchase_price::numeric AS cost
                         FROM public.purchase_items pi
                                  JOIN public.purchases p ON p.id = pi.purchase_id
                         WHERE pi.product_id = $1
                           AND p.shop_id      = $2
                           AND p.status IN ('CONFIRMED','SUBMITTED')
                         ORDER BY COALESCE(p.confirmed_at, p.submitted_at, p.created_at) DESC
                             LIMIT 1`,
                        [pid, shopId || 1],
                    );
                    return last.length ? Number(last[0].cost) || 0 : 0;
                })();

                let productName = (it.name || "").toString().trim();
                if (!productName) {
                    const { rows: prow } = await client.query(
                        `SELECT name FROM public.products WHERE id = $1`,
                        [pid],
                    );
                    productName = (prow[0]?.name || "").toString().trim() || "Товар";
                }

                await client.query(
                    `INSERT INTO public.sale_items
                     (sale_id, shop_id, product_id, product_name, price, qty, discount_abs, cost_at_sale)
                     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
                    [
                        saleId,
                        shopId || 1,
                        pid,
                        productName,
                        Number(it.price) || 0,
                        Number(it.qty) || 0,
                        Number(it.discount_abs) || 0,
                        unitCost,
                    ],
                );
            }

            const { rows: cntRows } = await client.query(
                `SELECT COUNT(*)::int AS c
                 FROM public.sale_items
                 WHERE sale_id = $1`,
                [saleId],
            );
            if ((cntRows?.[0]?.c || 0) === 0) {
                await client.query("ROLLBACK");
                return res.status(400).json({ error: "items required" });
            }

            try {
                await applyLoyaltyIfAny(
                    client,
                    saleId,
                    shopId || 1,
                    b.loyalty_card_number ?? null,
                );
            } catch (e) {
                if (e instanceof HttpError) throw e;
            }

            let promoInfo = {
                applied: false,
                reason: "не выбиралась",
                appliedAbs: 0,
                campaign: null,
            };
            try {
                promoInfo = await applyCampaignIfAny(
                    client,
                    saleId,
                    shopId || 1,
                    b.promo || null,
                );
            } catch (_e) {
                promoInfo = {
                    applied: false,
                    reason: "ошибка применения",
                    appliedAbs: 0,
                    campaign: null,
                };
            }

            const pays = Array.isArray(b.payments) ? b.payments : [];
            for (const p of pays) {
                await client.query(
                    `INSERT INTO public.sale_payments (sale_id, shop_id, method, amount)
                     VALUES ($1,$2,$3,$4)`,
                    [
                        saleId,
                        shopId || 1,
                        String(p.method || "").toUpperCase(),
                        Number(p.amount || 0),
                    ],
                );
            }

            const { totals, changeAbs } = await chargeSaleById(
                client,
                saleId,
                shopId || 1,
            );

            if (promoInfo.applied && promoInfo.campaign) {
                await client.query(
                    `INSERT INTO public.sale_promos
                     (sale_id, shop_id, partner_id, campaign_id, scope, discount_type, discount_value)
                     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
                    [
                        saleId,
                        shopId || 1,
                        promoInfo.campaign.partner_id ?? null,
                        promoInfo.campaign.id,
                        "ORDER",
                        promoInfo.campaign.discount_type,
                        promoInfo.campaign.discount_value,
                    ],
                );
            }

            await client.query("COMMIT");
            res.json({
                ok: true,
                sale_id: saleId,
                totals,
                change_abs: changeAbs,
                promo: {
                    applied: promoInfo.applied,
                    reason: promoInfo.reason,
                    applied_abs: round2(promoInfo.appliedAbs || 0),
                },
            });
        } catch (e) {
            await client.query("ROLLBACK");
            if (e instanceof HttpError) {
                return res.status(e.status).json({ error: e.message });
            }
            next(e);
        } finally {
            client.release();
        }
    });

    /* ---------- Список чеков по смене ---------- */
    router.get("/", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const shiftId = Number(req.query.shift_id);
            if (!shiftId) {
                return res.status(400).json({ error: "shift_id required" });
            }
            const limit = Math.min(Number(req.query.limit) || 200, 500);

            const { rows } = await pool.query(
                `SELECT
                     s.id,
                     s.shift_id,
                     s.shop_id,
                     s.created_at,
                     s.completed_at,
                     s.created_by_user_id,
                     COALESCE(u.name, u.email, '#' || u.id::text) AS seller_name,
                     COALESCE(s.totals_discount,0)::numeric AS totals_discount,
                         COALESCE(s.totals_total,0)::numeric    AS totals_total,
                         COALESCE(s.change_abs,0)::numeric      AS change_abs,
                         COALESCE(SUM(CASE WHEN sp.method = 'CASH' THEN sp.amount ELSE 0 END),0)::numeric AS paid_cash,
                         COALESCE(SUM(CASE WHEN sp.method = 'CARD' THEN sp.amount ELSE 0 END),0)::numeric AS paid_card
                 FROM public.sales s
                          LEFT JOIN public.sale_payments sp ON sp.sale_id = s.id
                          LEFT JOIN public.users u ON u.id = s.created_by_user_id
                 WHERE s.shift_id = $1
                   AND s.shop_id  = $2
                   AND s.status   = 'COMPLETED'
                 GROUP BY
                     s.id,
                     s.shift_id,
                     s.shop_id,
                     s.created_at,
                     s.completed_at,
                     s.created_by_user_id,
                     seller_name
                 ORDER BY s.id DESC
                     LIMIT $3`,
                [shiftId, shopId || 1, limit],
            );
            res.json(rows);
        } catch (e) {
            next(e);
        }
    });

    /* ---------- Детали чека ---------- */
    router.get("/:id", async (req, res, next) => {
        try {
            const id = Number(req.params.id);
            if (!id) {
                return res.status(400).json({ error: "bad id" });
            }

            const { rows: srows } = await pool.query(
                `SELECT
                     s.id,
                     s.shift_id,
                     s.shop_id,
                     s.status,
                     s.created_at,
                     s.completed_at,
                     s.created_by_user_id,
                     COALESCE(u.name, u.email, '#' || u.id::text) AS seller_name,
                     COALESCE(s.totals_subtotal, 0)::numeric    AS totals_subtotal,
                         COALESCE(s.totals_discount, 0)::numeric    AS totals_discount,
                         COALESCE(s.totals_total,    0)::numeric    AS totals_total,
                         COALESCE(s.order_discount_abs,0)::numeric  AS order_discount_abs,
                         COALESCE(s.change_abs,0)::numeric          AS change_abs
                 FROM public.sales s
                          LEFT JOIN public.users u ON u.id = s.created_by_user_id
                 WHERE s.id = $1`,
                [id],
            );
            if (!srows.length) {
                return res.status(404).json({ error: "not found" });
            }
            const sale = srows[0];

            const { rows: items } = await pool.query(
                `SELECT
                     si.id,
                     si.product_id,
                     p.name AS product_name,
                     si.price::numeric          AS price,
                         si.qty::numeric            AS qty,
                         COALESCE(si.discount_abs,0)::numeric AS discount_abs
                 FROM public.sale_items si
                          LEFT JOIN public.products p ON p.id = si.product_id
                 WHERE si.sale_id = $1
                 ORDER BY si.id ASC`,
                [id],
            );
            const { rows: pays } = await pool.query(
                `SELECT method, amount::numeric AS amount
                 FROM public.sale_payments
                 WHERE sale_id = $1
                 ORDER BY id ASC`,
                [id],
            );
            res.json({ ...sale, items, payments: pays });
        } catch (e) {
            next(e);
        }
    });

    /* ---------- Удаление чека ---------- */
    router.delete("/:id", async (req, res, next) => {
        try {
            const id = Number(req.params.id);
            await pool.query(
                `DELETE FROM public.sale_promos
                 WHERE sale_id = $1`,
                [id],
            );
            await pool.query(
                `DELETE FROM public.sale_payments
                 WHERE sale_id = $1`,
                [id],
            );
            await pool.query(
                `DELETE FROM public.sale_items
                 WHERE sale_id = $1`,
                [id],
            );
            await pool.query(
                `DELETE FROM public.sales
                 WHERE id = $1`,
                [id],
            );
            res.json({ ok: true });
        } catch (e) {
            next(e);
        }
    });

    return router;
}