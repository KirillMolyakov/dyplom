import express from "express";
import { query, one } from "../../db.js";

export function makeReconciliationsRouter() {
    const router = express.Router();

    // POST /api/shifts/:id/reconcile
    router.post("/shifts/:id/reconcile", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const shiftId = Number(req.params.id);
            const { kind = "X", counted_cash = 0, comment = null, created_by = null } = req.body || {};
            if (!["X", "Z"].includes(String(kind))) return res.status(400).json({ error: "kind = X|Z" });

            // убедимся, что смена принадлежит текущему шопу
            const sh = (await one(
                `SELECT COALESCE(opening_cash,0)::numeric AS opening_cash
                 FROM shifts WHERE id=$1 AND shop_id=$2`,
                [shiftId, shopId || 1]
            )) || null;
            if (!sh) return res.status(404).json({ error: "Смена не найдена" });

            const mov = (await one(
                `SELECT
                     COALESCE(SUM(CASE WHEN type='CASH_IN'  THEN amount END),0)::numeric AS cash_in,
                         COALESCE(SUM(CASE WHEN type='CASH_OUT' THEN amount END),0)::numeric AS cash_out
                 FROM cash_movements WHERE shift_id=$1`,
                [shiftId]
            )) || { cash_in: 0, cash_out: 0 };

            const pay = (await one(
                `SELECT COALESCE(SUM(sp.amount),0)::numeric AS cash
                 FROM sale_payments sp
                          JOIN sales s ON s.id=sp.sale_id AND s.shop_id=sp.shop_id
                 WHERE s.shop_id=$1 AND s.shift_id=$2 AND s.status='COMPLETED' AND sp.method='CASH'`,
                [shopId || 1, shiftId]
            )) || { cash: 0 };

            const expected = Number(sh.opening_cash || 0) + Number(mov.cash_in || 0) - Number(mov.cash_out || 0) + Number(pay.cash || 0);
            const counted = Number(counted_cash || 0);
            const discrepancy = +(counted - expected).toFixed(2);

            const row = await one(
                `INSERT INTO shift_reconciliations(shift_id, kind, counted_cash, expected_cash, discrepancy, comment, created_by)
                 VALUES($1,$2,$3,$4,$5,$6,$7)
                     RETURNING id, shift_id, kind, counted_cash::numeric, expected_cash::numeric, discrepancy::numeric, comment, created_by, created_at`,
                [shiftId, String(kind), counted, expected, discrepancy, comment, created_by || null]
            );

            res.json(row);
        } catch (err) { next(err); }
    });

    // GET /api/shifts/:id/reconciliations
    router.get("/shifts/:id/reconciliations", async (req, res, next) => {
        try {
            const shiftId = Number(req.params.id);
            const rows = await query(
                `SELECT id, kind, counted_cash::numeric, expected_cash::numeric, discrepancy::numeric, comment, created_by, created_at
                 FROM shift_reconciliations
                 WHERE shift_id=$1
                 ORDER BY created_at ASC, id ASC`,
                [shiftId]
            );
            res.json(rows);
        } catch (err) { next(err); }
    });

    return router;
}
