// server/routes/brands.js
import express from "express";
import { query, one } from "../../db.js";

/**
 * Path B: brands (global) + category_brands (M:N)
 *
 * public.brands: (id bigserial, name text unique, active boolean)
 * public.category_brands: (category_id int, brand_id bigint, PK(category_id, brand_id))
 * public.categories: (id serial, key text unique, ...)
 */
export function makeBrandsRouter() {
    const router = express.Router();

    const normBool = (v, def = false) => {
        if (v === true || v === 1 || v === "1" || v === "true") return true;
        if (v === false || v === 0 || v === "0" || v === "false") return false;
        return !!def;
    };

    const shape = (row) => ({
        id: row.id,
        name: row.name,
        active: row.active,
        // category будет только если делали выборку с join (для совместимости фронта)
        ...(row.category ? { category: row.category } : {}),
    });

    async function getCategoryIdByKey(categoryKey) {
        if (!categoryKey) return null;
        const key = String(categoryKey).trim().toLowerCase();
        if (!key) return null;
        const cat = await one(`SELECT id, key FROM public.categories WHERE key = $1`, [key]);
        return cat?.id || null;
    }

    async function bindBrandToCategory({ brandId, categoryKey }) {
        const categoryId = await getCategoryIdByKey(categoryKey);
        if (!categoryId) {
            throw Object.assign(new Error("Категория не найдена"), { statusCode: 400 });
        }
        await query(
            `
        INSERT INTO public.category_brands (category_id, brand_id)
        VALUES ($1, $2)
        ON CONFLICT DO NOTHING
      `,
            [categoryId, brandId]
        );
    }

    /* ------------ REST (обратная совместимость) ------------ */

    // GET /api/brands?includeArchived=1&category=liquids
    router.get("/", async (req, res, next) => {
        try {
            const includeArchived = req.query.includeArchived === "1";
            const categoryKey = (req.query.category ?? "").toString().trim().toLowerCase();
            const hasCategory = !!categoryKey;

            // Если категория передана — вернём бренды этой категории (через category_brands)
            if (hasCategory) {
                const rows = await query(
                    `
            SELECT b.id, b.name, b.active, c.key AS category
            FROM public.brands b
            JOIN public.category_brands cb ON cb.brand_id = b.id
            JOIN public.categories c ON c.id = cb.category_id
            WHERE c.key = $1
              AND ($2::bool OR b.active = TRUE)
            ORDER BY b.name
          `,
                    [categoryKey, includeArchived]
                );
                return res.json((rows || []).map(shape));
            }

            // Иначе — все бренды
            const rows = await query(
                `
          SELECT id, name, active
          FROM public.brands
          WHERE ($1::bool OR active = TRUE)
          ORDER BY name
        `,
                [includeArchived]
            );
            res.json((rows || []).map(shape));
        } catch (e) {
            next(e);
        }
    });

    // POST /api/brands  { name, active?, category? }
    // category — опционально (key), чтобы сразу привязать бренд к категории
    router.post("/", async (req, res, next) => {
        try {
            const name = String(req.body?.name || "").trim();
            const active = req.body?.active == null ? true : !!req.body.active;
            const categoryKey = (req.body?.category ?? "").toString().trim().toLowerCase();

            if (!name) return res.status(400).json({ error: "name обязателен" });

            // 1) создаём/берём бренд
            // Чтобы не падать на unique — вставка через ON CONFLICT + селект
            const inserted = await one(
                `
          INSERT INTO public.brands (name, active)
          VALUES ($1, $2)
          ON CONFLICT (name) DO UPDATE SET active = EXCLUDED.active
          RETURNING id, name, active
        `,
                [name, active]
            );

            // 2) если есть категория — бинд
            if (categoryKey) {
                await bindBrandToCategory({ brandId: inserted.id, categoryKey });
            }

            res.json(shape(inserted));
        } catch (e) {
            if (e?.statusCode) return res.status(e.statusCode).json({ error: e.message });
            next(e);
        }
    });

    // PATCH /api/brands/:id  { name?, active? }
    router.patch("/:id", async (req, res, next) => {
        try {
            const id = Number(req.params.id);
            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).json({ error: "Некорректный id" });
            }

            const sets = [];
            const vals = [];
            let i = 1;

            if (typeof req.body?.name === "string") {
                const n = req.body.name.trim();
                if (!n) return res.status(400).json({ error: "Пустое имя" });
                sets.push(`name = $${i++}`);
                vals.push(n);
            }

            let activeWasProvided = false;
            let activeVal = null;
            if (req.body?.active !== undefined) {
                activeWasProvided = true;
                activeVal = !!req.body.active;
                sets.push(`active = $${i++}`);
                vals.push(activeVal);
            }

            if (sets.length === 0) {
                return res.status(400).json({ error: "Нет данных для обновления" });
            }

            const before = await one(`SELECT active FROM public.brands WHERE id = $1`, [id]);

            vals.push(id);
            await query(
                `
          UPDATE public.brands
          SET ${sets.join(", ")}
          WHERE id = $${i}
        `,
                vals
            );

            // каскад активности на flavors/products (они глобальные/магазинные — как у тебя)
            if (activeWasProvided && before && before.active !== activeVal) {
                await query(`UPDATE public.flavors  SET active = $1 WHERE brand_id = $2`, [activeVal, id]);
                await query(`UPDATE public.products SET active = $1 WHERE brand_id = $2`, [activeVal, id]);
            }

            res.json({ ok: true });
        } catch (e) {
            next(e);
        }
    });

    // DELETE /api/brands/:id
    router.delete("/:id", async (req, res, next) => {
        try {
            const id = Number(req.params.id);
            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).json({ error: "Некорректный id" });
            }

            const cnt = await one(
                `
          SELECT COUNT(*)::int AS c
          FROM public.products
          WHERE brand_id = $1
        `,
                [id]
            );
            if ((cnt?.c || 0) > 0) {
                return res.status(409).json({ error: "Нельзя удалить бренд: есть товары с этим брендом" });
            }

            // сначала удаляем связи
            await query(`DELETE FROM public.category_brands WHERE brand_id = $1`, [id]);
            await query(`DELETE FROM public.brands WHERE id = $1`, [id]);

            res.json({ ok: true });
        } catch (e) {
            next(e);
        }
    });

    /* --------------- BODY-based (для фронта) --------------- */

    // POST /api/brands/list { includeArchived?, category? }
    router.post("/list", async (req, res, next) => {
        try {
            const include = normBool(req.body?.includeArchived, false);
            const categoryKey = (req.body?.category ?? "").toString().trim().toLowerCase();
            const hasCategory = !!categoryKey;

            if (hasCategory) {
                const rows = await query(
                    `
            SELECT b.id, b.name, b.active, c.key AS category
            FROM public.brands b
            JOIN public.category_brands cb ON cb.brand_id = b.id
            JOIN public.categories c ON c.id = cb.category_id
            WHERE c.key = $1
              AND ($2::bool OR b.active = TRUE)
            ORDER BY b.name
          `,
                    [categoryKey, include]
                );
                return res.json((rows || []).map(shape));
            }

            const rows = await query(
                `
                    SELECT id, name, active
                    FROM public.brands
                    WHERE ($1::bool OR active = TRUE)
                    ORDER BY name
                `,
                [include]
            );
            res.json((rows || []).map(shape));
        } catch (e) {
            next(e);
        }
    });

    // POST /api/brands/create { name, active?, category? }
    router.post("/create", async (req, res, next) => {
        try {
            const name = String(req.body?.name || "").trim();
            const active = req.body?.active == null ? true : !!normBool(req.body?.active, true);
            const categoryKey = (req.body?.category ?? "").toString().trim().toLowerCase();

            if (!name) return res.status(400).json({ error: "name обязателен" });

            const row = await one(
                `
          INSERT INTO public.brands (name, active)
          VALUES ($1, $2)
          ON CONFLICT (name) DO UPDATE SET active = EXCLUDED.active
          RETURNING id, name, active
        `,
                [name, active]
            );

            if (categoryKey) {
                await bindBrandToCategory({ brandId: row.id, categoryKey });
            }

            res.json(shape(row));
        } catch (e) {
            if (e?.statusCode) return res.status(e.statusCode).json({ error: e.message });
            next(e);
        }
    });

    // POST /api/brands/update { id, name?, active? }
    router.post("/update", async (req, res, next) => {
        try {
            const nid = Number(req.body?.id);
            if (!Number.isInteger(nid) || nid <= 0) {
                return res.status(400).json({ error: "Некорректный id" });
            }

            const sets = [];
            const vals = [];
            let i = 1;

            if (typeof req.body?.name === "string") {
                const n = req.body.name.trim();
                if (!n) return res.status(400).json({ error: "Пустое имя" });
                sets.push(`name = $${i++}`);
                vals.push(n);
            }

            let activeWasProvided = false;
            let activeVal = null;
            if (req.body?.active !== undefined) {
                activeWasProvided = true;
                activeVal = !!normBool(req.body.active);
                sets.push(`active = $${i++}`);
                vals.push(activeVal);
            }

            if (sets.length === 0) {
                return res.status(400).json({ error: "Нет данных для обновления" });
            }

            const before = await one(`SELECT active FROM public.brands WHERE id = $1`, [nid]);

            vals.push(nid);
            await query(
                `
          UPDATE public.brands
          SET ${sets.join(", ")}
          WHERE id = $${i}
        `,
                vals
            );

            if (activeWasProvided && before && before.active !== activeVal) {
                await query(`UPDATE public.flavors  SET active = $1 WHERE brand_id = $2`, [activeVal, nid]);
                await query(`UPDATE public.products SET active = $1 WHERE brand_id = $2`, [activeVal, nid]);
            }

            res.json({ ok: true });
        } catch (e) {
            next(e);
        }
    });

    // POST /api/brands/delete { id }
    router.post("/delete", async (req, res, next) => {
        try {
            const nid = Number(req.body?.id);
            if (!Number.isInteger(nid) || nid <= 0) {
                return res.status(400).json({ error: "Некорректный id" });
            }

            const cnt = await one(
                `
          SELECT COUNT(*)::int AS c
          FROM public.products
          WHERE brand_id = $1
        `,
                [nid]
            );
            if ((cnt?.c || 0) > 0) {
                return res.status(409).json({ error: "Нельзя удалить бренд: есть товары с этим брендом" });
            }

            await query(`DELETE FROM public.category_brands WHERE brand_id = $1`, [nid]);
            await query(`DELETE FROM public.brands WHERE id = $1`, [nid]);

            res.json({ ok: true });
        } catch (e) {
            next(e);
        }
    });

    // (опционально) POST /api/brands/bind { brand_id, category }
    // удобно, если в UI будет кнопка "привязать бренд к категории"
    router.post("/bind", async (req, res, next) => {
        try {
            const brandId = Number(req.body?.brand_id);
            const categoryKey = (req.body?.category ?? "").toString().trim().toLowerCase();

            if (!Number.isInteger(brandId) || brandId <= 0) {
                return res.status(400).json({ error: "Некорректный brand_id" });
            }
            if (!categoryKey) return res.status(400).json({ error: "category обязательна" });

            const b = await one(`SELECT id FROM public.brands WHERE id = $1`, [brandId]);
            if (!b) return res.status(404).json({ error: "Бренд не найден" });

            await bindBrandToCategory({ brandId, categoryKey });
            res.json({ ok: true });
        } catch (e) {
            if (e?.statusCode) return res.status(e.statusCode).json({ error: e.message });
            next(e);
        }
    });

    // (опционально) POST /api/brands/unbind { brand_id, category }
    router.post("/unbind", async (req, res, next) => {
        try {
            const brandId = Number(req.body?.brand_id);
            const categoryKey = (req.body?.category ?? "").toString().trim().toLowerCase();

            if (!Number.isInteger(brandId) || brandId <= 0) {
                return res.status(400).json({ error: "Некорректный brand_id" });
            }
            if (!categoryKey) return res.status(400).json({ error: "category обязательна" });

            const categoryId = await getCategoryIdByKey(categoryKey);
            if (!categoryId) return res.status(400).json({ error: "Категория не найдена" });

            await query(
                `DELETE FROM public.category_brands WHERE category_id = $1 AND brand_id = $2`,
                [categoryId, brandId]
            );
            res.json({ ok: true });
        } catch (e) {
            next(e);
        }
    });

    return router;
}

export default makeBrandsRouter;
