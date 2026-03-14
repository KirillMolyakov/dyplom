// server/routes/users.js
import express from "express";
import { query, one } from "../../db.js";

export function makeUsersRouter() {
    const router = express.Router();

    // Справочник магазинов (для формы)
    router.get("/shops", async (req, res, next) => {
        try {
            const rows = await query(`SELECT id, name FROM public.shops ORDER BY id`);
            res.json(rows);
        } catch (e) { next(e); }
    });

    // GET /api/users
    router.get("/", async (req, res, next) => {
        try {
            const inc = req.query.includeArchived === "1";
            const rows = await query(
                `SELECT u.id, u.name, u.email, u.role, u.active, u.created_at,
                        u.shop_id, s.name AS shop_name
                 FROM public.users u
                          LEFT JOIN public.shops s ON s.id = u.shop_id
                 WHERE ($1::bool OR u.active = TRUE)
                 ORDER BY u.id DESC`,
                [inc]
            );
            res.json(rows);
        } catch (e) { next(e); }
    });

    // POST /api/users
    router.post("/", async (req, res, next) => {
        try {
            const { name, email, role = "EMPLOYEE", pin, active = true, shop_id } = req.body || {};
            if (!name || !email || !pin) {
                return res.status(400).json({ error: "name, email, pin обязательны" });
            }
            // Для EMPLOYEE — shop_id обязателен
            if (role === "EMPLOYEE" && !shop_id) {
                return res.status(400).json({ error: "Для продавца нужно выбрать магазин (shop_id)" });
            }
            if (shop_id) {
                const exists = await one(`SELECT id FROM public.shops WHERE id=$1`, [shop_id]).catch(() => null);
                if (!exists) return res.status(400).json({ error: "Некорректный shop_id" });
            }

            const r = await one(
                `INSERT INTO public.users(name, email, role, pin, active, shop_id, created_at)
         VALUES($1,$2,$3,$4,$5,$6,NOW())
         RETURNING id`,
                [name, email, role, String(pin), !!active, shop_id ?? null]
            );
            res.json(r);
        } catch (e) {
            if (String(e?.code) === "23505") {
                return res.status(409).json({ error: "Пользователь с таким email уже существует" });
            }
            next(e);
        }
    });

    // PATCH /api/users/:id
    router.patch("/:id", async (req, res, next) => {
        try {
            const { name, email, role, pin, active, shop_id } = req.body || {};

            if (shop_id !== undefined && shop_id !== null) {
                const exists = await one(`SELECT id FROM public.shops WHERE id=$1`, [shop_id]).catch(() => null);
                if (!exists) return res.status(400).json({ error: "Некорректный shop_id" });
            }

            await query(
                `UPDATE public.users SET
           name   = COALESCE($1, name),
           email  = COALESCE($2, email),
           role   = COALESCE($3, role),
           pin    = COALESCE($4, pin),
           active = COALESCE($5, active),
           shop_id= COALESCE($6, shop_id)
         WHERE id = $7`,
                [
                    name ?? null,
                    email ?? null,
                    role ?? null,
                    pin ?? null,
                    active == null ? null : !!active,
                    shop_id === undefined ? null : shop_id, // разрешим убираť у OWNER
                    req.params.id,
                ]
            );
            res.json({ ok: true });
        } catch (e) { next(e); }
    });

    // DELETE /api/users/:id
    router.delete("/:id", async (req, res, next) => {
        try {
            await query("DELETE FROM public.users WHERE id = $1", [req.params.id]);
            res.json({ ok: true });
        } catch (e) { next(e); }
    });

    return router;
}
