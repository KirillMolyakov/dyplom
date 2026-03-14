// server/routes/suppliers.js
import express from "express";
import { query, one } from "../../db.js";

export function makeSuppliersRouter() {
    const router = express.Router();

    /* --- helpers --- */
    const normBool = (v, def = false) => {
        if (v === true || v === 1 || v === "1" || v === "true") return true;
        if (v === false || v === 0 || v === "0" || v === "false") return false;
        return !!def;
    };

    /* ===================== ОРИГИНАЛЬНЫЕ REST МАРШРУТЫ (оставляем) ===================== */

    // GET /api/suppliers?q=&includeArchived=1
    router.get("/", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const q = String(req.query.q || "").trim();
            const include = req.query.includeArchived === "1";

            const rows = await query(
                `SELECT id, name, phone, notes, active
           FROM suppliers
          WHERE shop_id = $1
            AND ($2::bool OR active = TRUE)
            AND (
                  $3::text = ''
               OR lower(name) LIKE '%' || lower($3) || '%'
               OR lower(COALESCE(phone,'')) LIKE '%' || lower($3) || '%'
               OR lower(COALESCE(notes,'')) LIKE '%' || lower($3) || '%'
            )
          ORDER BY name`,
                [shopId || 1, include, q]
            );
            res.json(rows);
        } catch (e) { next(e); }
    });

    // POST /api/suppliers  (создать)
    router.post("/", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const { name, phone, notes, active = true } = req.body || {};
            const nm = String(name || "").trim();
            if (!nm) return res.status(400).json({ error: "name обязателен" });

            const row = await one(
                `INSERT INTO suppliers(shop_id, name, phone, notes, active)
         VALUES($1,$2,$3,$4,$5)
         RETURNING id`,
                [shopId || 1, nm, phone ?? null, notes ?? null, !!active]
            );
            res.json(row);
        } catch (e) { next(e); }
    });

    // PATCH /api/suppliers/:id  (обновить частично)
    router.patch("/:id", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const id = Number(req.params.id);
            if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "Некорректный id" });

            const { name, phone, notes, active } = req.body || {};

            const upd = await one(
                `UPDATE suppliers
            SET name   = COALESCE($1, name),
                phone  = COALESCE($2, phone),
                notes  = COALESCE($3, notes),
                active = COALESCE($4, active)
          WHERE id = $5 AND shop_id = $6
          RETURNING id`,
                [name ?? null, phone ?? null, notes ?? null, active == null ? null : !!active, id, shopId || 1]
            );

            if (!upd) return res.status(404).json({ error: "Поставщик не найден" });
            res.json({ ok: true });
        } catch (e) { next(e); }
    });

    // DELETE /api/suppliers/:id
    router.delete("/:id", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const id = Number(req.params.id);
            if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "Некорректный id" });

            const cnt = await one(
                `SELECT COUNT(*)::int AS c
           FROM purchases
          WHERE supplier_id = $1
            AND ($2::int IS NULL OR shop_id = $2)`,
                [id, shopId || 1]
            );
            if ((cnt?.c || 0) > 0) {
                return res.status(409).json({ error: "Нельзя удалить: есть приёмки с этим поставщиком" });
            }

            const del = await one(
                `DELETE FROM suppliers
          WHERE id = $1 AND shop_id = $2
          RETURNING id`,
                [id, shopId || 1]
            );
            if (!del) return res.status(404).json({ error: "Поставщик не найден" });
            res.json({ ok: true });
        } catch (e) { next(e); }
    });

    /* ===================== BODY-BASED POST МАРШРУТЫ (для фронта) ===================== */

    // POST /api/suppliers/list  { q: string, includeArchived: 0|1|true|false }
    router.post("/list", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const { q = "", includeArchived = 0 } = req.body || {};
            const qStr = String(q || "").trim();
            const include = normBool(includeArchived, false);

            const rows = await query(
                `SELECT id, name, phone, notes, active
           FROM suppliers
          WHERE shop_id = $1
            AND ($2::bool OR active = TRUE)
            AND (
                  $3::text = ''
               OR lower(name) LIKE '%' || lower($3) || '%'
               OR lower(COALESCE(phone,'')) LIKE '%' || lower($3) || '%'
               OR lower(COALESCE(notes,'')) LIKE '%' || lower($3) || '%'
            )
          ORDER BY name`,
                [shopId || 1, include, qStr]
            );
            res.json(rows);
        } catch (e) { next(e); }
    });

    // POST /api/suppliers/create  { name, phone?, notes?, active? }
    router.post("/create", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const { name, phone, notes, active = true } = req.body || {};
            const nm = String(name || "").trim();
            if (!nm) return res.status(400).json({ error: "name обязателен" });

            const row = await one(
                `INSERT INTO suppliers(shop_id, name, phone, notes, active)
         VALUES($1,$2,$3,$4,$5)
         RETURNING id`,
                [shopId || 1, nm, phone ?? null, notes ?? null, !!active]
            );
            res.json(row); // { id }
        } catch (e) { next(e); }
    });

    // POST /api/suppliers/update  { id, name?, phone?, notes?, active? }
    router.post("/update", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const { id, name, phone, notes } = req.body || {};
            let { active } = req.body || {};
            const nid = Number(id);
            if (!Number.isInteger(nid) || nid <= 0) return res.status(400).json({ error: "Некорректный id" });

            if (active !== undefined) active = !!normBool(active);

            const upd = await one(
                `UPDATE suppliers
            SET name   = COALESCE($1, name),
                phone  = COALESCE($2, phone),
                notes  = COALESCE($3, notes),
                active = COALESCE($4, active)
          WHERE id = $5 AND shop_id = $6
          RETURNING id`,
                [name ?? null, phone ?? null, notes ?? null, active == null ? null : !!active, nid, shopId || 1]
            );

            if (!upd) return res.status(404).json({ error: "Поставщик не найден" });
            res.json({ ok: true });
        } catch (e) { next(e); }
    });

    // POST /api/suppliers/delete  { id }
    router.post("/delete", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const { id } = req.body || {};
            const nid = Number(id);
            if (!Number.isInteger(nid) || nid <= 0) return res.status(400).json({ error: "Некорректный id" });

            const cnt = await one(
                `SELECT COUNT(*)::int AS c
           FROM purchases
          WHERE supplier_id = $1
            AND ($2::int IS NULL OR shop_id = $2)`,
                [nid, shopId || 1]
            );
            if ((cnt?.c || 0) > 0) {
                return res.status(409).json({ error: "Нельзя удалить: есть приёмки с этим поставщиком" });
            }

            const del = await one(
                `DELETE FROM suppliers
          WHERE id = $1 AND shop_id = $2
          RETURNING id`,
                [nid, shopId || 1]
            );
            if (!del) return res.status(404).json({ error: "Поставщик не найден" });
            res.json({ ok: true });
        } catch (e) { next(e); }
    });

    return router;
}
