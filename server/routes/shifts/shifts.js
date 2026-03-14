// server/routes/shifts.js
import express from "express";
import { query, one } from "../../db.js";

/** Единый способ достать shop_id из контекста/запроса */
function requireShopId(req) {
    const v = req.ctx?.shopId ?? req.query?.shop_id ?? req.body?.shop_id;
    const n = Number(v);
    if (!Number.isInteger(n) || n <= 0) {
        const err = new Error("shop_id обязателен");
        err.status = 400;
        throw err;
    }
    return n;
}

/** Проверка, что смена принадлежит текущему магазину */
async function ensureShiftBelongsToShop(shiftId, shopId) {
    const s = await one(
        `SELECT id, shop_id, is_open FROM shifts WHERE id = $1`,
        [shiftId]
    );
    if (!s || s.shop_id !== shopId) {
        const err = new Error("Смена не найдена в этом магазине");
        err.status = 404;
        throw err;
    }
    return s; // { id, shop_id, is_open }
}

export function makeShiftsRouter() {
    const router = express.Router();

    // ===== helpers внутри роутера =====
    const getCurrentShiftHandler = async (req, res, next) => {
        try {
            const shopId = requireShopId(req);
            const row = await one(
                `SELECT id, shop_id, opened_at, opened_by, opening_cash,
                is_open, closed_at, closed_by, closing_cash
           FROM shifts
          WHERE shop_id = $1 AND is_open = TRUE
          ORDER BY opened_at DESC, id DESC
          LIMIT 1`,
                [shopId]
            );
            res.json(row || null);
        } catch (err) { next(err); }
    };

    async function calcSummaryPayload(shiftId, shopId) {
        await ensureShiftBelongsToShop(shiftId, shopId);

        const sh = (await one(
            `SELECT COALESCE(opening_cash,0)::numeric AS opening_cash
         FROM shifts WHERE id = $1`,
            [shiftId]
        )) || { opening_cash: 0 };

        const mov = (await one(
            `SELECT
           COALESCE(SUM(CASE WHEN type='CASH_IN'  THEN amount END),0)::numeric AS cash_in,
           COALESCE(SUM(CASE WHEN type='CASH_OUT' THEN amount END),0)::numeric AS cash_out
         FROM cash_movements
        WHERE shift_id = $1`,
            [shiftId]
        )) || { cash_in: 0, cash_out: 0 };

        const sales = (await one(
            `WITH pay AS (
           SELECT sp.sale_id,
                  SUM(CASE WHEN sp.method='CASH' THEN sp.amount ELSE 0 END)::numeric AS cash,
                  SUM(CASE WHEN sp.method='CARD' THEN sp.amount ELSE 0 END)::numeric AS card
             FROM sale_payments sp
            GROUP BY sp.sale_id
        )
        SELECT COALESCE(SUM(p.cash),0)::numeric  AS cash,
               COALESCE(SUM(p.card),0)::numeric  AS card,
               COALESCE(SUM(s.totals_total),0)::numeric AS turnover
          FROM sales s
          LEFT JOIN pay p ON p.sale_id = s.id
         WHERE s.shift_id = $1
           AND s.status = 'COMPLETED'`,
            [shiftId]
        )) || { cash: 0, card: 0, turnover: 0 };

        const expectedCash =
            Number(sh.opening_cash || 0) +
            Number(mov.cash_in || 0) -
            Number(mov.cash_out || 0) +
            Number(sales.cash || 0);

        return {
            cash: Number(sales.cash || 0),
            card: Number(sales.card || 0),
            turnover: Number(sales.turnover || 0),
            expectedCash,
        };
    }

    // ---------------------------------------------------------------------------
    // GET /api/shifts
    // ---------------------------------------------------------------------------
    router.get("/", async (req, res, next) => {
        try {
            const shopId = requireShopId(req);
            const limit = Math.min(200, Number(req.query.limit || 50));

            const rows = await query(
                `SELECT id, shop_id, opened_at, opened_by, opening_cash,
                is_open, closed_at, closed_by, closing_cash
           FROM shifts
          WHERE shop_id = $1
          ORDER BY opened_at DESC, id DESC
          LIMIT $2`,
                [shopId, limit]
            );

            res.json(rows);
        } catch (err) { next(err); }
    });

    // ---------------------------------------------------------------------------
    // GET /api/shifts/current   и   POST /api/shifts/current   (алиас для фронта)
    // ---------------------------------------------------------------------------
    router.get("/current", getCurrentShiftHandler);
    router.post("/current", getCurrentShiftHandler);

    // ---------------------------------------------------------------------------
    // POST /api/shifts/open
    // ---------------------------------------------------------------------------
    router.post("/open", async (req, res, next) => {
        try {
            const shopId = requireShopId(req);

            const { opening_cash = 0, opened_by = null } = req.body || {};
            const cash = Number(opening_cash);
            if (!Number.isFinite(cash) || cash < 0) {
                return res.status(400).json({ error: "opening_cash должен быть числом ≥ 0" });
            }

            const openedBy =
                (opened_by != null && String(opened_by).trim()) ||
                (req.ctx?.user?.email && String(req.ctx.user.email).trim()) ||
                (req.ctx?.user?.login && String(req.ctx.user.login).trim()) ||
                (req.ctx?.user?.id != null && String(req.ctx.user.id)) ||
                null;

            if (!openedBy) {
                return res.status(401).json({ error: "Неизвестный пользователь (opened_by)" });
            }

            const exists = await one(
                `SELECT id FROM shifts WHERE shop_id = $1 AND is_open = TRUE LIMIT 1`,
                [shopId]
            );
            if (exists) return res.status(409).json({ error: "Смена уже открыта" });

            const shift = await one(
                `INSERT INTO shifts (shop_id, opened_at, opened_by, opening_cash, is_open)
         VALUES ($1, NOW(), $2, $3, TRUE)
         RETURNING id, shop_id, opened_at, opened_by, opening_cash,
                   is_open, closed_at, closed_by, closing_cash`,
                [shopId, openedBy, cash]
            );

            res.json(shift);
        } catch (err) {
            if (String(err?.code) === "23505") {
                return res.status(409).json({ error: "Смена уже открыта" });
            }
            next(err);
        }
    });

    // ---------------------------------------------------------------------------
    // GET /api/shifts/:id/movements
    // ---------------------------------------------------------------------------
    router.get("/:id/movements", async (req, res, next) => {
        try {
            const shopId = requireShopId(req);
            const id = Number(req.params.id);
            await ensureShiftBelongsToShop(id, shopId);

            const rows = await query(
                `SELECT id, ts, type, amount::numeric, COALESCE(comment,'') AS comment
           FROM cash_movements
          WHERE shift_id = $1
          ORDER BY ts ASC, id ASC`,
                [id]
            );
            res.json(rows);
        } catch (err) { next(err); }
    });

    // ---------------------------------------------------------------------------
    // POST /api/shifts/:id/cash
    // ---------------------------------------------------------------------------
    router.post("/:id/cash", async (req, res, next) => {
        try {
            const shopId = requireShopId(req);
            const id = Number(req.params.id);
            const { type, amount, comment = null } = req.body || {};

            if (!["CASH_IN", "CASH_OUT"].includes(String(type))) {
                return res.status(400).json({ error: "type = CASH_IN | CASH_OUT" });
            }
            const amt = Number(amount);
            if (!Number.isFinite(amt) || amt < 0) {
                return res.status(400).json({ error: "amount должен быть числом ≥ 0" });
            }

            const s = await ensureShiftBelongsToShop(id, shopId);
            if (!s.is_open) return res.status(409).json({ error: "Смена не открыта" });

            await one(
                `INSERT INTO cash_movements(shift_id, type, amount, comment)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
                [id, String(type), amt, comment]
            );
            res.json({ ok: true });
        } catch (err) { next(err); }
    });

    // ---------------------------------------------------------------------------
    // POST /api/shifts/:id/close
    // ---------------------------------------------------------------------------
    router.post("/:id/close", async (req, res, next) => {
        try {
            const shopId = requireShopId(req);
            const id = Number(req.params.id);
            const { closing_cash = 0, closed_by = "" } = req.body || {};

            const cash = Number(closing_cash);
            if (!Number.isFinite(cash) || cash < 0) {
                return res.status(400).json({ error: "closing_cash должен быть числом ≥ 0" });
            }
            const closedBy = String(closed_by || "").trim();
            if (!closedBy) return res.status(400).json({ error: "closed_by обязателен" });

            const s = await ensureShiftBelongsToShop(id, shopId);
            if (!s.is_open) {
                return res.status(409).json({ error: "Смена уже закрыта или не найдена" });
            }

            await one(
                `INSERT INTO cash_movements(shift_id, type, amount, comment)
         VALUES ($1, 'CLOSE', $2, 'Закрытие смены')
         RETURNING id`,
                [id, cash]
            );

            const upd = await one(
                `UPDATE shifts
            SET is_open = FALSE,
                closed_at = NOW(),
                closed_by = $2,
                closing_cash = $3
          WHERE id = $1
      RETURNING id, shop_id, opened_at, opened_by, opening_cash,
                is_open, closed_at, closed_by, closing_cash`,
                [id, closedBy, cash]
            );

            res.json(upd);
        } catch (err) { next(err); }
    });

    // ---------------------------------------------------------------------------
    // GET /api/shifts/:id/summary
    // ---------------------------------------------------------------------------
    router.get("/:id/summary", async (req, res, next) => {
        try {
            const shopId = requireShopId(req);
            const id = Number(req.params.id);
            const payload = await calcSummaryPayload(id, shopId);
            res.json(payload);
        } catch (err) { next(err); }
    });

    // ---------------------------------------------------------------------------
    // POST /api/shifts/summary   (алиас под фронт: { shift_id })
    // ---------------------------------------------------------------------------
    router.post("/summary", async (req, res, next) => {
        try {
            const shopId = requireShopId(req);
            const id = Number(req.body?.shift_id);
            if (!id) return res.status(400).json({ error: "shift_id required" });
            const payload = await calcSummaryPayload(id, shopId);
            res.json(payload);
        } catch (err) { next(err); }
    });

    // ---------------------------------------------------------------------------
    // GET /api/shifts/:id/reconciliations
    // ---------------------------------------------------------------------------
    router.get("/:id/reconciliations", async (req, res, next) => {
        try {
            const shopId = requireShopId(req);
            const id = Number(req.params.id);
            await ensureShiftBelongsToShop(id, shopId);

            const rows = await query(
                `SELECT
                     id,
                     shift_id,
                     expected_cash::numeric,
                         counted_cash::numeric AS actual_cash,
                         discrepancy::numeric  AS diff,
                         comment,
                     created_by_user_id,
                     created_at,
                     NULL::text AS type
                 FROM shift_reconciliations
                 WHERE shift_id = $1
                 ORDER BY id DESC`,
                [id]
            );

            return res.json(
                rows.map((r) => ({
                    ...r,
                    created_by: r.created_by_user_id != null ? String(r.created_by_user_id) : null,
                }))
            );
        } catch (err) {
            return next(err);
        }
    });


    // ---------------------------------------------------------------------------
    // POST /api/shifts/:id/reconcile  (X/Z сверка)
    // ---------------------------------------------------------------------------
    router.post("/:id/reconcile", async (req, res, next) => {
        try {
            const shopId = requireShopId(req);
            const id = Number(req.params.id);
            const { type, actual_cash, comment = null } = req.body || {};

            const kind = String(type || "").toUpperCase();
            if (!["X", "Z"].includes(kind)) {
                return res.status(400).json({ error: "type должен быть 'X' или 'Z'" });
            }

            const s = await ensureShiftBelongsToShop(id, shopId);
            if (!s.is_open) return res.status(409).json({ error: "Смена не открыта" });

            // opening_cash тоже должен участвовать (ты его посчитал выше, но не использовал)
            const sh = (await one(
                `SELECT COALESCE(opening_cash,0)::numeric AS opening_cash FROM shifts WHERE id = $1`,
                [id]
            )) || { opening_cash: 0 };

            const mov = (await one(
                `SELECT
                     COALESCE(SUM(CASE WHEN type='CASH_IN'  THEN amount END),0)::numeric AS cash_in,
                         COALESCE(SUM(CASE WHEN type='CASH_OUT' THEN amount END),0)::numeric AS cash_out
                 FROM cash_movements
                 WHERE shift_id = $1`,
                [id]
            )) || { cash_in: 0, cash_out: 0 };

            const sales = (await one(
                `WITH pay AS (
                    SELECT sp.sale_id,
                           SUM(CASE WHEN sp.method='CASH' THEN sp.amount ELSE 0 END)::numeric AS cash
                    FROM sale_payments sp
                    GROUP BY sp.sale_id
                )
                 SELECT COALESCE(SUM(p.cash),0)::numeric AS cash
                 FROM sales s
                          LEFT JOIN pay p ON p.sale_id = s.id
                 WHERE s.shift_id = $1
                   AND s.status = 'COMPLETED'`,
                [id]
            )) || { cash: 0 };

            const expectedCash =
                Number(sh.opening_cash || 0) +
                Number(mov.cash_in || 0) -
                Number(mov.cash_out || 0) +
                Number(sales.cash || 0);

            const actual = Math.max(0, Number(actual_cash));
            if (!Number.isFinite(actual)) {
                return res.status(400).json({ error: "actual_cash должен быть числом ≥ 0" });
            }

            const diff = Math.round((actual - expectedCash) * 100) / 100;

            // 1) сохраняем сверку
            const ins = await one(
                `INSERT INTO shift_reconciliations
                 (shift_id, counted_cash, expected_cash, discrepancy, comment, created_by_user_id, created_at)
                 VALUES ($1,$2,$3,$4,$5,$6,NOW())
                     RETURNING
               id,
               shift_id,
               expected_cash::numeric,
               counted_cash::numeric AS actual_cash,
               discrepancy::numeric  AS diff,
               comment,
               created_by_user_id,
               created_at`,
                [
                    id,
                    actual,
                    expectedCash,
                    diff,
                    comment,
                    req.ctx?.user?.id ?? null,
                ]
            );

            // 2) Z-автокоррекция (до ответа!)
            if (kind === "Z" && Math.abs(diff) > 1e-9) {
                const ioType = diff > 0 ? "CASH_IN" : "CASH_OUT";
                await one(
                    `INSERT INTO cash_movements(shift_id, type, amount, comment)
                     VALUES ($1,$2,$3,$4)
                         RETURNING id`,
                    [
                        id,
                        ioType,
                        Math.abs(diff),
                        `Автокоррекция по Z-сверке (${diff > 0 ? "излишек" : "недостача"})`,
                    ]
                );
            }

            // 3) один ответ
            return res.json({
                ...ins,
                type: kind,
                created_by: ins.created_by_user_id != null ? String(ins.created_by_user_id) : null,
            });
        } catch (err) {
            return next(err);
        }
    });


    return router;
}

export default makeShiftsRouter;
