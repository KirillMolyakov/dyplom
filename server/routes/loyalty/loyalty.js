// server/routes/loyalty/loyalty.js
import express from "express";
import * as db from "../../db.js";

/**
 * Роутер лояльности.
 *  - POST   /api/loyalty/cards
 *  - GET    /api/loyalty/cards
 *  - GET    /api/loyalty/cards/next-number
 *  - GET    /api/loyalty/cards/:number
 *  - PATCH  /api/loyalty/cards/:number
 *  - DELETE /api/loyalty/cards/:number
 *  - POST   /api/loyalty/cards/get
 */
export function makeLoyaltyRouter({ requireAuth } = {}) {
    const router = express.Router();
    const { query, one } = db;

    const mustAuth = requireAuth || ((_req, _res, next) => next());
    const getRole = (req) => (req.session?.user?.role || req.user?.role || "").toUpperCase();

    const oneOrNull =
        db.oneOrNull ||
        (async (...args) => {
            try {
                return await one(...args);
            } catch {
                return null;
            }
        });

    /** Унифицированное извлечение shopId. */
    function resolveShopId(req) {
        const role = getRole(req);

        const ctxSid = Number(req?.ctx?.shopId || 0);
        const hdrSid = req.headers["x-shop-id"] != null ? Number(req.headers["x-shop-id"]) : 0;
        const querySid = req.query?.shop_id != null ? Number(req.query.shop_id) : 0;

        const norm = (v) => (Number.isInteger(v) && v > 0 ? v : null);

        const ctx = norm(ctxSid);
        const hdr = norm(hdrSid);
        const q = norm(querySid);

        if (role === "EMPLOYEE") return ctx || null;

        return q || hdr || ctx || null;
    }

    /** Первый свободный «человеческий» номер в рамках магазина. */
    async function getFirstFreeNumber(shopId) {
        const row = await one(
            `
                WITH s AS (
                    SELECT generate_series(
                                   1,
                                   COALESCE((SELECT MAX(number) FROM loyalty_cards WHERE shop_id=$1),0)+1
                           ) AS n
                )
                SELECT s.n
                FROM s
                         LEFT JOIN loyalty_cards lc ON lc.shop_id=$1 AND lc.number=s.n
                WHERE lc.number IS NULL
                ORDER BY s.n
                    LIMIT 1
            `,
            [shopId]
        );
        return Number(row?.n || 1);
    }

    /** user.id для issued_by_user_id */
    function resolveIssuedByUserId(req) {
        const id1 = Number(req.user?.id);
        if (Number.isInteger(id1) && id1 > 0) return id1;

        const id2 = Number(req.session?.user?.id);
        if (Number.isInteger(id2) && id2 > 0) return id2;

        return null;
    }

    /* -------------------- Создать карту (AUTH) -------------------- */
    router.post("/cards", mustAuth, async (req, res, next) => {
        try {
            const shop_id = resolveShopId(req);
            if (!Number.isInteger(shop_id) || shop_id <= 0) {
                return res.status(400).json({ error: "Не определён магазин (shop_id) для выдачи карты" });
            }

            const { issued_to, discount_percent } = req.body || {};
            let { number } = req.body || {};

            if (!String(issued_to || "").trim()) {
                return res.status(400).json({ error: "Поле 'Кому выдали' (issued_to) обязательно" });
            }

            // скидка
            let dp = null;
            if (discount_percent != null && String(discount_percent).trim() !== "") {
                const v = Number(discount_percent);
                if (Number.isFinite(v)) {
                    dp = Math.max(0, Math.min(100, Math.round(v * 100) / 100));
                }
            }
            const defaultDp = 10;

            // номер
            let num = Number(number);
            if (!Number.isInteger(num) || num <= 0) {
                num = await getFirstFreeNumber(shop_id);
            }

            const now = new Date().toISOString();
            const issued_by_user_id = resolveIssuedByUserId(req);

            // максимально простой INSERT + RETURNING
            const rows = await query(
                `
                    INSERT INTO loyalty_cards
                    ("number", discount_percent, is_active, issued_to, issued_at, issued_by_user_id, shop_id)
                    VALUES
                        ($1, COALESCE($2::numeric, $7::numeric), TRUE, $3, $4, $5, $6)
                        ON CONFLICT (shop_id, "number") DO NOTHING
                    RETURNING
                        id,
                        "number",
                        discount_percent,
                        is_active,
                        issued_to,
                        issued_at,
                        shop_id,
                        issued_by_user_id
                `,
                [num, dp, String(issued_to).trim(), now, issued_by_user_id, shop_id, defaultDp]
            );

            if (!rows || rows.length === 0) {
                return res.status(409).json({ error: "Карта с таким номером уже существует в этом магазине" });
            }

            const r = rows[0];

            // для удобства фронта сразу прикладываем email, если он есть
            const issued_by =
                (req.user && (req.user.email || req.user.login || req.user.username)) ||
                (req.session?.user && (req.session.user.email || req.session.user.login)) ||
                null;

            return res.status(201).json({
                ...r,
                issued_by, // НЕ из базы, а из текущего пользователя
            });
        } catch (e) {
            if (e?.code === "23505") {
                return res.status(409).json({ error: "Карта с таким номером уже существует в этом магазине" });
            }
            next(e);
        }
    });

    /* -------------------- Список карт (AUTH, с фильтрами) -------------------- */
    router.get("/cards", mustAuth, async (req, res, next) => {
        try {
            const role = getRole(req);
            const shop_id = resolveShopId(req);
            const limit = Math.min(500, Math.max(1, Number(req.query.limit || 200)));
            const q = String(req.query.q || "").trim();

            const useShopFilter = role === "EMPLOYEE" || (Number.isInteger(shop_id) && shop_id > 0);

            const conds = [];
            const vals = [limit];
            let i = 2;

            if (useShopFilter) {
                conds.push(`lc.shop_id = $${i++}`);
                vals.push(shop_id);
            }

            if (q) {
                conds.push(
                    `(CAST(lc."number" AS TEXT) ILIKE $${i}
                      OR lc.issued_to ILIKE $${i + 1}
                      OR COALESCE(u.email,'') ILIKE $${i + 2})`
                );
                vals.push(`%${q}%`, `%${q}%`, `%${q}%`);
                i += 3;
            }

            const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";

            const rows = await query(
                `
                    SELECT
                        lc.id,
                        lc."number",
                        lc.discount_percent,
                        lc.is_active,
                        lc.issued_to,
                        lc.issued_at,
                        lc.shop_id,
                        lc.issued_by_user_id,
                        u.email AS issued_by
                    FROM loyalty_cards lc
                             LEFT JOIN users u ON u.id = lc.issued_by_user_id
                        ${where}
                    ORDER BY lc.issued_at DESC NULLS LAST, lc."number" DESC
                        LIMIT $1
                `,
                vals
            );

            res.json(rows);
        } catch (e) {
            next(e);
        }
    });

    /* -------------------- Подсказать следующий номер для магазина (AUTH) -------------------- */
    router.get("/cards/next-number", mustAuth, async (req, res, next) => {
        try {
            const shop_id = resolveShopId(req);
            if (!Number.isInteger(shop_id) || shop_id <= 0) {
                return res.status(400).json({ error: "Не определён магазин (shop_id)" });
            }
            const nextNum = await getFirstFreeNumber(shop_id);
            res.json({ next: nextNum, shop_id });
        } catch (e) {
            next(e);
        }
    });

    /* -------------------- Проверить карту по номеру (всем) -------------------- */
    router.get("/cards/:number", async (req, res, next) => {
        try {
            const num = Number(req.params.number);
            if (!Number.isInteger(num) || num <= 0) {
                return res.status(400).json({ error: "Некорректный номер карты" });
            }

            const shop_id = resolveShopId(req);

            const row = await oneOrNull(
                `
                    SELECT "number", discount_percent, is_active, shop_id
                    FROM loyalty_cards
                    WHERE "number" = $1
                        ${shop_id ? "AND shop_id = $2" : ""}
                    ORDER BY issued_at DESC NULLS LAST
                        LIMIT 1
                `,
                shop_id ? [num, shop_id] : [num]
            );

            if (!row || row.is_active === false) {
                return res.status(404).json({ error: "Карта не найдена или неактивна" });
            }

            res.json({
                card_number: Number(row.number),
                discount_percent: Number(row.discount_percent),
                active: !!row.is_active,
                shop_id: row.shop_id ?? null,
            });
        } catch (e) {
            next(e);
        }
    });

    /* -------------------- Обновить карту (AUTH) -------------------- */
    router.patch("/cards/:number", mustAuth, async (req, res, next) => {
        try {
            const num = Number(req.params.number);
            if (!Number.isInteger(num) || num <= 0) {
                return res.status(400).json({ error: "Некорректный номер карты" });
            }

            const role = getRole(req);
            const shop_ctx = resolveShopId(req);

            const sets = [];
            const vals = [];
            let i = 1;

            if (typeof req.body?.issued_to === "string") {
                sets.push(`issued_to = $${i++}`);
                vals.push(req.body.issued_to.trim());
            }
            if (typeof req.body?.is_active === "boolean") {
                sets.push(`is_active = $${i++}`);
                vals.push(!!req.body.is_active);
            }
            if (req.body?.discount_percent != null) {
                const v = Number(req.body.discount_percent);
                if (!Number.isFinite(v)) {
                    return res.status(400).json({ error: "discount_percent должен быть числом" });
                }
                const dp = Math.max(0, Math.min(100, Math.round(v * 100) / 100));
                sets.push(`discount_percent = $${i++}::numeric`);
                vals.push(dp);
            }

            if (req.body?.shop_id != null) {
                if (role !== "OWNER" && role !== "ADMIN") {
                    return res.status(403).json({ error: "Только владелец может менять магазин карты" });
                }
                const sid = Number(req.body.shop_id);
                if (!Number.isInteger(sid) || sid <= 0) {
                    return res.status(400).json({ error: "shop_id должен быть целым > 0" });
                }
                sets.push(`shop_id = $${i++}`);
                vals.push(sid);
            }

            if (req.body?.number != null) {
                const newNum = Number(req.body.number);
                if (!Number.isInteger(newNum) || newNum <= 0) {
                    return res.status(400).json({ error: "number должен быть целым > 0" });
                }
                sets.push(`"number" = $${i++}`);
                vals.push(newNum);
            }

            if (sets.length === 0) {
                return res.status(400).json({ error: "Нет данных для обновления" });
            }

            vals.push(num);
            if (shop_ctx) vals.push(shop_ctx);

            const updated = await oneOrNull(
                `
                    WITH upd AS (
                    UPDATE loyalty_cards
                    SET ${sets.join(", ")}
                    WHERE "number" = $${shop_ctx ? i++ : i}
                        ${shop_ctx ? `AND shop_id = $${i}` : ""}
                        RETURNING id
                    )
                    SELECT
                        lc.id,
                        lc."number",
                        lc.discount_percent,
                        lc.is_active,
                        lc.issued_to,
                        lc.issued_at,
                        lc.shop_id,
                        lc.issued_by_user_id,
                        u.email AS issued_by
                    FROM upd
                             JOIN loyalty_cards lc ON lc.id = upd.id
                             LEFT JOIN users u ON u.id = lc.issued_by_user_id
                `,
                vals
            );

            if (!updated) return res.status(404).json({ error: "Карта не найдена" });
            res.json(updated);
        } catch (e) {
            if (e?.code === "23505") {
                return res
                    .status(409)
                    .json({ error: "Конфликт номера: в целевом магазине уже есть карта с таким номером" });
            }
            next(e);
        }
    });

    /* -------------------- Удалить карту (AUTH) -------------------- */
    router.delete("/cards/:number", mustAuth, async (req, res, next) => {
        try {
            const num = Number(req.params.number);
            if (!Number.isInteger(num) || num <= 0) {
                return res.status(400).json({ error: "Некорректный номер карты" });
            }

            const shop_ctx = resolveShopId(req);
            const params = [num];
            if (shop_ctx) params.push(shop_ctx);

            const row = await oneOrNull(
                `
                    DELETE FROM loyalty_cards
                    WHERE "number" = $1
                        ${shop_ctx ? "AND shop_id = $2" : ""}
                    RETURNING "number", shop_id
                `,
                params
            );

            if (!row) return res.status(404).json({ error: "Карта не найдена" });
            res.json({ ok: true, number: Number(row.number), shop_id: row.shop_id ?? null });
        } catch (e) {
            next(e);
        }
    });

    /* -------------------- Проверить карту (POST, без auth) -------------------- */
    router.post("/cards/get", async (req, res, next) => {
        try {
            const num = Number(req.body?.number);
            if (!Number.isInteger(num) || num <= 0) {
                return res.status(400).json({ error: "Некорректный номер карты" });
            }

            const shop_id = resolveShopId(req);

            const row = await oneOrNull(
                `
                    SELECT "number", discount_percent, is_active, shop_id
                    FROM loyalty_cards
                    WHERE "number" = $1
                        ${shop_id ? "AND shop_id = $2" : ""}
                    ORDER BY issued_at DESC NULLS LAST
                        LIMIT 1
                `,
                shop_id ? [num, shop_id] : [num]
            );

            if (!row || row.is_active === false) {
                return res.status(404).json({ error: "Карта не найдена или неактивна" });
            }

            res.json({
                card_number: Number(row.number),
                discount_percent: Number(row.discount_percent),
                active: !!row.is_active,
                shop_id: row.shop_id ?? null,
            });
        } catch (e) {
            next(e);
        }
    });

    // DEBUG
    router.get("/_whoami", (req, res) => {
        res.json({
            seen_user: req.user || null,
            role: getRole(req) || null,
            version: "loyalty-vA-issued_by_user_id-simplified-insert",
            now: new Date().toISOString(),
            ctx_shop_id: req?.ctx?.shopId ?? null,
            query_shop_id: req?.query?.shop_id ?? null,
            header_shop_id: req.headers["x-shop-id"] ?? null,
        });
    });

    return router;
}

export default makeLoyaltyRouter;
