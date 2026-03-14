// server/routes/admin.js
import express from "express";
import { query, one } from "../db.js";

async function recalcSaleTotals(saleId) {
    // subtotal = сумма price*qty
    // discounts = сумма скидок по позициям + скидка на чек
    // total = subtotal - discounts
    const agg = await one(
        `
    SELECT
      COALESCE(SUM(si.price*si.qty),0)::numeric   AS subtotal,
      COALESCE(SUM(si.discount_abs),0)::numeric   AS items_discount
    FROM sale_items si
    WHERE si.sale_id=$1
    `, [saleId]
    );
    const sale = await one(
        `SELECT COALESCE(order_discount_abs,0)::numeric AS order_discount FROM sales WHERE id=$1`,
        [saleId]
    );

    const subtotal = Number(agg?.subtotal || 0);
    const discounts = Number(agg?.items_discount || 0) + Number(sale?.order_discount || 0);
    const total = subtotal - discounts;

    await query(
        `UPDATE sales
       SET totals_subtotal = $2,
           totals_discount = $3,
           totals_total    = $4
     WHERE id=$1`,
        [saleId, subtotal, discounts, total]
    );
}

export function makeAdminRouter() {
    const router = express.Router();

    // === Sales ===
    router.patch("/sales/:id", async (req, res, next) => {
        try {
            const id = Number(req.params.id);
            const { order_discount_abs, completed_at } = req.body || {};
            await query(
                `UPDATE sales
           SET order_discount_abs = COALESCE($2, order_discount_abs),
               completed_at = COALESCE($3, completed_at)
         WHERE id=$1`,
                [id, order_discount_abs, completed_at]
            );
            await recalcSaleTotals(id);
            res.json({ ok: true });
        } catch (e) { next(e); }
    });

    // === Sale items ===
    router.patch("/sale-items/:id", async (req, res, next) => {
        try {
            const id = Number(req.params.id);
            const { price, qty, discount_abs } = req.body || {};
            const row = await one(`SELECT sale_id FROM sale_items WHERE id=$1`, [id]);
            await query(
                `UPDATE sale_items
           SET price = COALESCE($2, price),
               qty   = COALESCE($3, qty),
               discount_abs = COALESCE($4, discount_abs)
         WHERE id=$1`,
                [id, price, qty, discount_abs]
            );
            await recalcSaleTotals(row.sale_id);
            res.json({ ok: true });
        } catch (e) { next(e); }
    });

    // === Payments ===
    router.patch("/sale-payments/:id", async (req, res, next) => {
        try {
            const id = Number(req.params.id);
            const { amount, method } = req.body || {};
            const row = await one(`SELECT sale_id FROM sale_payments WHERE id=$1`, [id]);
            await query(
                `UPDATE sale_payments
           SET amount = COALESCE($2, amount),
               method = COALESCE($3, method)
         WHERE id=$1`,
                [id, amount, method]
            );
            res.json({ ok: true, sale_id: row.sale_id });
        } catch (e) { next(e); }
    });

    router.post("/sale-payments", async (req, res, next) => {
        try {
            const { sale_id, amount, method } = req.body || {};
            await query(
                `INSERT INTO sale_payments (sale_id, amount, method) VALUES ($1,$2,$3)`,
                [sale_id, amount, method]
            );
            res.json({ ok: true });
        } catch (e) { next(e); }
    });

    router.delete("/sale-payments/:id", async (req, res, next) => {
        try {
            const id = Number(req.params.id);
            await query(`DELETE FROM sale_payments WHERE id=$1`, [id]);
            res.json({ ok: true });
        } catch (e) { next(e); }
    });

    // === Shifts / cash ===
    router.patch("/shifts/:id", async (req, res, next) => {
        try {
            const id = Number(req.params.id);
            const { opening_cash, closing_cash, opened_at, closed_at } = req.body || {};
            await query(
                `UPDATE shifts
           SET opening_cash = COALESCE($2, opening_cash),
               closing_cash = COALESCE($3, closing_cash),
               opened_at    = COALESCE($4, opened_at),
               closed_at    = COALESCE($5, closed_at)
         WHERE id=$1`,
                [id, opening_cash, closing_cash, opened_at, closed_at]
            );
            res.json({ ok: true });
        } catch (e) { next(e); }
    });

    router.post("/cash-movements", async (req, res, next) => {
        try {
            const { shift_id, type, amount, comment } = req.body || {};
            await query(
                `INSERT INTO cash_movements (shift_id, type, amount, comment)
         VALUES ($1,$2,$3,$4)`,
                [shift_id, type, amount, comment || null]
            );
            res.json({ ok: true });
        } catch (e) { next(e); }
    });

    return router;
}
