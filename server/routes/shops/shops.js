import express from "express";
import { query, one } from "../../db.js";

/** Роутер каталога шопов: /api/shops */
export function makeShopsRouter() {
    const r = express.Router();

    // GET /api/shops
    r.get("/", async (_req, res, next) => {
        try {
            // без поля active (его нет в схеме)
            const rows = await query(
                `SELECT id, code, name
                 FROM public.shops
                 ORDER BY id ASC`,
                []
            );
            // для совместимости можно добавить active=true на уровне API
            res.json((rows || []).map(s => ({ ...s, active: true })));
        } catch (e) { next(e); }
    });

    // GET /api/shops/current — текущий из контекста (req.ctx.shopId)
    r.get("/current", async (req, res, next) => {
        try {
            const sid = Number(req.ctx?.shopId || 1);
            const row = await one(
                `SELECT id, code, name
                 FROM public.shops
                 WHERE id = $1`,
                [sid]
            );
            if (!row) return res.status(404).json({ error: "shop not found" });
            res.json({ ...row, active: true });
        } catch (e) { next(e); }
    });

    return r;
}

/** Роутер выбора шопа: /api/pos/shop/select */
export function makePosShopRouter() {
    const r = express.Router();

    r.post("/select", async (req, res, next) => {
        try {
            const id = Number(req.body?.shop_id);
            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).json({ error: "invalid shop_id" });
            }

            const exists = await one(`SELECT 1 FROM public.shops WHERE id=$1`, [id]);
            if (!exists) return res.status(404).json({ error: "shop not found" });

            res.cookie("shop_id", String(id), {
                httpOnly: false,
                sameSite: "lax",
                maxAge: 7 * 24 * 3600 * 1000,
            });

            res.json({ ok: true, shop_id: id });
        } catch (e) { next(e); }
    });

    return r;
}
