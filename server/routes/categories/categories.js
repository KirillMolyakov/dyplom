// server/routes/categories.js
import express from "express";
import { query, one } from "../../db.js";

/**
 * public.categories:
 *   id, key, title, active, flavor_allowed
 */
function normBool(v, def = false) {
    if (v === true || v === 1 || v === "1" || v === "true") return true;
    if (v === false || v === 0 || v === "0" || v === "false") return false;
    return !!def;
}

export function makeCategoriesRouter() {
    const router = express.Router();

    // GET /api/categories?includeArchived=0&onlyFlavor=0
    router.get("/", async (req, res, next) => {
        try {
            const include = normBool(req.query.includeArchived, false);
            const onlyFlavor = normBool(req.query.onlyFlavor, false);

            const rows = await query(
                `
                    SELECT id, key, title, active, flavor_allowed
                    FROM public.categories
                    WHERE ($1::bool OR active = TRUE)
                      AND ($2::bool = FALSE OR flavor_allowed = TRUE)
                    ORDER BY title ASC
                `,
                [include, onlyFlavor]
            );

            res.json(rows || []);
        } catch (e) {
            next(e);
        }
    });

    // POST /api/categories { key, title, active?, flavor_allowed? }
    router.post("/", async (req, res, next) => {
        try {
            const key = String(req.body?.key || "").trim().toLowerCase();
            const title = String(req.body?.title || "").trim();
            const active = req.body?.active == null ? true : !!req.body.active;
            const flavorAllowed = req.body?.flavor_allowed == null ? false : !!req.body.flavor_allowed;

            if (!key || !/^[a-z0-9-]+$/.test(key) || !title) {
                return res.status(400).json({ error: "Нужны валидные key (slug) и title" });
            }

            const row = await one(
                `
                    INSERT INTO public.categories(key, title, active, flavor_allowed)
                    VALUES ($1,$2,$3,$4)
                        ON CONFLICT (key) DO NOTHING
          RETURNING id, key, title, active, flavor_allowed
                `,
                [key, title, active, flavorAllowed]
            );

            if (row) return res.json(row);

            const exist = await one(
                `SELECT id, key, title, active, flavor_allowed FROM public.categories WHERE key = $1`,
                [key]
            );
            return res.status(200).json(exist);
        } catch (e) {
            next(e);
        }
    });

    // PATCH /api/categories/:id
    router.patch("/:id", async (req, res, next) => {
        try {
            const id = Number(req.params.id);
            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).json({ error: "Некорректный id" });
            }

            const sets = [];
            const vals = [];
            let i = 1;

            if (typeof req.body?.key === "string") {
                const k = req.body.key.trim().toLowerCase();
                if (!/^[a-z0-9-]+$/.test(k)) return res.status(400).json({ error: "Неверный key" });
                sets.push(`key = $${i++}`);
                vals.push(k);
            }
            if (typeof req.body?.title === "string") {
                const t = req.body.title.trim();
                if (!t) return res.status(400).json({ error: "Пустой title" });
                sets.push(`title = $${i++}`);
                vals.push(t);
            }
            if (typeof req.body?.active === "boolean") {
                sets.push(`active = $${i++}`);
                vals.push(!!req.body.active);
            }
            if (typeof req.body?.flavor_allowed === "boolean") {
                sets.push(`flavor_allowed = $${i++}`);
                vals.push(!!req.body.flavor_allowed);
            }

            if (!sets.length) return res.status(400).json({ error: "Нет данных для обновления" });

            vals.push(id);
            await query(`UPDATE public.categories SET ${sets.join(", ")} WHERE id = $${i}`, vals);

            const updated = await one(
                `SELECT id, key, title, active, flavor_allowed FROM public.categories WHERE id = $1`,
                [id]
            );
            res.json(updated);
        } catch (e) {
            next(e);
        }
    });

    // DELETE /api/categories/:id
    // Нельзя удалить, если есть связи в category_brands или товары
    router.delete("/:id", async (req, res, next) => {
        try {
            const id = Number(req.params.id);
            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).json({ error: "Некорректный id" });
            }

            const cat = await one(`SELECT id, key FROM public.categories WHERE id = $1`, [id]);
            if (!cat) return res.status(404).json({ error: "Категория не найдена" });

            const inCategoryBrands = await one(
                `SELECT COUNT(*)::int AS c FROM public.category_brands WHERE category_id = $1`,
                [id]
            );

            const inProducts = await one(
                `SELECT COUNT(*)::int AS c FROM public.products WHERE category = $1`,
                [cat.key]
            );

            if ((inCategoryBrands?.c || 0) > 0 || (inProducts?.c || 0) > 0) {
                return res.status(409).json({ error: "Нельзя удалить: есть бренды/товары в этой категории" });
            }

            await query(`DELETE FROM public.categories WHERE id = $1`, [id]);
            res.json({ ok: true });
        } catch (e) {
            next(e);
        }
    });

    return router;
}

export default makeCategoriesRouter;
