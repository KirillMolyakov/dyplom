// server/routes/flavors/flavors.js
import express from "express";
import { query, one } from "../../db.js";

/* ===== helpers ===== */
function normBool(v, def = false) {
    if (v === true || v === 1 || v === "1" || v === "true") return true;
    if (v === false || v === 0 || v === "0" || v === "false") return false;
    return !!def;
}

// нормализация имени (trim + схлоп пробелов + lower)
const NORM = `lower(btrim(regexp_replace(name, '\\s+', ' ', 'g')))`;
const NORM_PARAM = (paramSql) =>
    `lower(btrim(regexp_replace(${paramSql}, '\\\\s+', ' ', 'g')))`;

export function makeFlavorsRouter() {
    const router = express.Router();

    // GET /api/flavors?brand_id=&q=&includeArchived=1
    // GET /api/flavors?brand_id=&q=&includeArchived=1
    router.get("/", async (req, res, next) => {
        try {
            const brandId = req.query.brand_id ? Number(req.query.brand_id) : null;
            const include = normBool(req.query.includeArchived, false);
            const qtext = String(req.query.q || "").trim();

            const rows = await query(
                `
                    SELECT f.id, f.brand_id, f.name, f.active
                    FROM public.flavors f
                    WHERE ($1::bigint IS NULL OR f.brand_id = $1)
                      AND ($2::bool OR f.active = TRUE)
                      AND ($3::text = '' OR lower(f.name) LIKE '%'||lower($3)||'%')
                    ORDER BY ${NORM}
                `,
                [brandId, include, qtext]
            );

            res.json(rows);
        } catch (e) {
            next(e);
        }
    });

    // POST /api/flavors/list
    // { brand_id?: bigint, includeArchived?: bool }
    router.post("/list", async (req, res, next) => {
        try {
            const brandId = req.body?.brand_id ? Number(req.body.brand_id) : null;
            const include = normBool(req.body?.includeArchived, false);

            const rows = await query(
                `
                    SELECT f.id, f.brand_id, f.name, f.active
                    FROM public.flavors f
                    WHERE ($1::bigint IS NULL OR f.brand_id = $1)
                      AND ($2::bool OR f.active = TRUE)
                    ORDER BY ${NORM}
                `,
                [brandId, include]
            );

            res.json(rows);
        } catch (e) {
            next(e);
        }
    });

    // POST /api/flavors/create
    // { brand_id, name, active? }
    router.post("/create", async (req, res, next) => {
        try {
            const brandId = Number(req.body?.brand_id);
            const rawName = String(req.body?.name || "").trim();
            const active = req.body?.active == null ? true : !!req.body.active;

            if (!Number.isInteger(brandId) || brandId <= 0) {
                return res.status(400).json({ error: "Некорректный brand_id" });
            }
            if (!rawName) {
                return res.status(400).json({ error: "Введите название вкуса" });
            }

            // бренд должен существовать
            const brand = await one(
                `SELECT id FROM public.brands WHERE id = $1`,
                [brandId]
            );
            if (!brand) {
                return res.status(404).json({ error: "Бренд не найден" });
            }

            // проверка на дубликат (по brand_id + нормализованному имени)
            const exist = await one(
                `
                    SELECT id, brand_id, name, active
                    FROM public.flavors
                    WHERE brand_id = $1
                      AND ${NORM} = ${NORM_PARAM("$2")}
                        LIMIT 1
                `,
                [brandId, rawName]
            );

            if (exist) {
                // idempotent: если уже есть такой вкус — просто возвращаем его
                return res.status(200).json(exist);
            }

            const inserted = await one(
                `
                    INSERT INTO public.flavors (brand_id, name, active)
                    VALUES ($1, $2, $3)
                        RETURNING id, brand_id, name, active
                `,
                [brandId, rawName, active]
            );

            return res.json(inserted);
        } catch (e) {
            next(e);
        }
    });

    // POST /api/flavors/update
    // { id, name?, active? }
    router.post("/update", async (req, res, next) => {
        try {
            const id = Number(req.body?.id);
            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).json({ error: "Некорректный id" });
            }

            const exist = await one(
                `SELECT id, brand_id, name, active
                 FROM public.flavors
                 WHERE id = $1`,
                [id]
            );
            if (!exist) {
                return res.status(404).json({ error: "Вкус не найден" });
            }

            const sets = [];
            const vals = [];
            let i = 1;

            if (typeof req.body?.name === "string") {
                const nm = req.body.name.trim();
                if (!nm) {
                    return res.status(400).json({ error: "Пустое название" });
                }

                // проверка на дубликат у того же бренда
                const dup = await one(
                    `
                        SELECT id
                        FROM public.flavors
                        WHERE brand_id = $1
                          AND id <> $2
                          AND ${NORM} = ${NORM_PARAM("$3")}
                            LIMIT 1
                    `,
                    [exist.brand_id, id, nm]
                );
                if (dup) {
                    return res
                        .status(409)
                        .json({ error: "Такой вкус уже есть у этого бренда" });
                }

                sets.push(`name = $${i++}`);
                vals.push(nm);
            }

            if (typeof req.body?.active === "boolean") {
                sets.push(`active = $${i++}`);
                vals.push(!!req.body.active);
            }

            if (!sets.length) {
                return res.status(400).json({ error: "Нет данных для обновления" });
            }

            vals.push(id);
            await query(
                `UPDATE public.flavors
                 SET ${sets.join(", ")}
                 WHERE id = $${i}`,
                vals
            );

            const updated = await one(
                `SELECT id, brand_id, name, active
                 FROM public.flavors
                 WHERE id = $1`,
                [id]
            );

            res.json(updated);
        } catch (e) {
            next(e);
        }
    });

    // POST /api/flavors/delete
    // { id }
    router.post("/delete", async (req, res, next) => {
        try {
            const id = Number(req.body?.id);
            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).json({ error: "Некорректный id" });
            }

            const exist = await one(
                `SELECT id FROM public.flavors WHERE id = $1`,
                [id]
            );
            if (!exist) {
                return res.status(404).json({ error: "Вкус не найден" });
            }

            const used = await one(
                `
                    SELECT COUNT(*)::int AS cnt
                    FROM public.products p
                    WHERE p.flavor_id = $1
                `,
                [id]
            );
            if ((used?.cnt || 0) > 0) {
                return res.status(409).json({
                    error: "Нельзя удалить: вкус используется в товарах",
                });
            }

            await query(
                `DELETE FROM public.flavors WHERE id = $1`,
                [id]
            );
            res.json({ ok: true });
        } catch (e) {
            next(e);
        }
    });

    return router;
}

export default makeFlavorsRouter;
