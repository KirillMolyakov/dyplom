import express from "express";
import { one } from "../../db.js";

export function makeAuthRouter() {
    const router = express.Router();

    // POST /api/auth/login
    router.post("/login", async (req, res, next) => {
        try {
            const email = String(req.body?.email ?? "").trim();
            const pin   = String(req.body?.pin ?? "").trim();

            if (!email || !pin) {
                return res.status(400).json({ error: "email и pin обязательны" });
            }

            const u = await one(
                `SELECT id, name, email, role, active, created_at, shop_id
                 FROM users
                 WHERE active = TRUE
                   AND lower(email) = lower($1)
                   AND pin = $2
                     LIMIT 1`,
                [email, pin]
            );

            if (!u) {
                return res.status(401).json({ error: "Неверный e-mail или PIN, либо пользователь в архиве" });
            }

            // Сессия — кто вошёл
            try {
                if (req.session) {
                    req.session.user = {
                        id: u.id,
                        name: u.name,
                        email: u.email,
                        role: u.role,      // 'EMPLOYEE' | 'OWNER'
                        shop_id: u.shop_id // null для OWNER
                    };
                }
            } catch (e) {
                console.warn("[auth] session set error:", e?.message);
            }

            // Продавцу фиксируем магазин в cookie — чтобы injectShopId видел его и на первом же запросе
            if (u.role === "EMPLOYEE" && u.shop_id) {
                res.cookie("shop_id", String(u.shop_id), {
                    httpOnly: false, sameSite: "lax", maxAge: 365*24*3600*1000
                });
            }

            res.json({
                ok: true,
                user: {
                    id: u.id, name: u.name, email: u.email, role: u.role,
                    active: u.active, created_at: u.created_at, shop_id: u.shop_id,
                },
            });
        } catch (e) { next(e); }
    });

    // POST /api/auth/logout
    router.post("/logout", (req, res) => {
        try {
            if (req.session) {
                req.session.destroy(() => {
                    res.clearCookie("shop_id");
                    res.json({ ok: true });
                });
            } else {
                res.clearCookie("shop_id");
                res.json({ ok: true });
            }
        } catch {
            res.clearCookie("shop_id");
            res.json({ ok: true });
        }
    });

    // GET /api/auth/me
    router.get("/me", (req, res) => {
        res.json({ user: req.session?.user || null });
    });

    // POST /api/auth/approve-owner (без смены текущей сессии)
    router.post("/approve-owner", async (req, res, next) => {
        try {
            const email = String(req.body?.email ?? "").trim();
            const pin   = String(req.body?.pin ?? "").trim();
            const u = await one(
                `SELECT id
                 FROM users
                 WHERE role = 'OWNER'
                   AND active = TRUE
                   AND lower(email) = lower($1)
                   AND pin = $2
                     LIMIT 1`,
                [email, pin]
            );
            res.json({ ok: !!u });
        } catch (e) { next(e); }
    });

    return router;
}

export default makeAuthRouter;
