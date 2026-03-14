// server/routes/purchases/purchases.js
import express from "express";
import { query, one } from "../../db.js";

export function makePurchasesRouter() {
    const router = express.Router();

    const numOrNull = (v) => (v === "" || v == null ? null : Number(v));
    const strOrNull = (s) => (s == null ? null : (String(s).trim() || null));

    /* ---------- helpers ---------- */

    async function ensurePurchase(id, shopId) {
        return one(
            `SELECT id, status
             FROM purchases
             WHERE id = $1 AND shop_id = $2`,
            [id, shopId || 1]
        );
    }

    async function ensureBrand(shopId, name, category) {
        if (!name) return null;
        const existed = await one(
            `SELECT id
             FROM brands
             WHERE shop_id = $1
               AND category = $3
               AND lower(name) = lower($2)
             LIMIT 1`,
            [shopId || 1, String(name).trim(), String(category)]
        );
        if (existed?.id) return Number(existed.id);

        const ins = await one(
            `INSERT INTO brands (shop_id, name, category, active)
             VALUES ($1, $2, $3, TRUE)
             RETURNING id`,
            [shopId || 1, String(name).trim(), String(category)]
        );
        return Number(ins.id);
    }

    async function ensureFlavor(shopId, brandId, name) {
        if (!brandId || !name) return null;
        const existed = await one(
            `SELECT id
             FROM flavors
             WHERE shop_id = $1
               AND brand_id = $2
               AND lower(name) = lower($3)
             LIMIT 1`,
            [shopId || 1, Number(brandId), String(name).trim()]
        );
        if (existed?.id) return Number(existed.id);

        const ins = await one(
            `INSERT INTO flavors (shop_id, brand_id, name, active)
             VALUES ($1, $2, $3, TRUE)
             RETURNING id`,
            [shopId || 1, Number(brandId), String(name).trim()]
        );
        return Number(ins.id);
    }

    /* ============================
       GET /api/purchases
    ============================ */
    router.get("/", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const { status, created_by } = req.query;

            const rows = await query(
                `SELECT 
                     p.id,
                     p.status,
                     p.supplier_id,
                     p.created_by_user_id,
                     p.created_at,
                     p.submitted_at,
                     p.confirmed_at,
                     p.confirmed_by_user_id
                 FROM purchases p
                 LEFT JOIN users u ON u.id = p.created_by_user_id
                 WHERE p.shop_id = $1
                   AND ($2::text IS NULL OR p.status = $2)
                   AND ($3::text IS NULL OR u.email = $3)
                 ORDER BY p.id DESC`,
                [shopId || 1, status ?? null, created_by || null]
            );

            res.json(rows);
        } catch (e) {
            next(e);
        }
    });

    /* ============================
       POST /api/purchases
       Создать черновик
    ============================ */
    router.post("/", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const createdBy = req.ctx?.user?.id || req.user?.id || null;

            const row = await one(
                `INSERT INTO purchases
                     (shop_id, status, supplier_id, created_by_user_id, created_at)
                 VALUES ($1, 'DRAFT', NULL, $2, NOW())
                 RETURNING
                     id,
                     status,
                     supplier_id,
                     created_by_user_id,
                     created_at`,
                [shopId || 1, createdBy]
            );

            res.json(row);
        } catch (e) {
            next(e);
        }
    });

    /* ============================
       GET /api/purchases/:id
    ============================ */
    router.get("/:id", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const id = Number(req.params.id);

            const doc = await one(
                `SELECT
                     id,
                     status,
                     supplier_id,
                     created_by_user_id,
                     created_at,
                     submitted_at,
                     confirmed_at,
                     confirmed_by_user_id
                 FROM purchases
                 WHERE id = $1 AND shop_id = $2`,
                [id, shopId || 1]
            );

            if (!doc) {
                return res.status(404).json({ error: "Приёмка не найдена" });
            }

            const items = await query(
                `SELECT
                     i.id AS key,
                     i.product_id,
                     i.qty,
                     i.purchase_price,
                     COALESCE(i.is_new, FALSE) AS is_new,
                     i.new_item
                 FROM purchase_items i
                 WHERE i.purchase_id = $1
                 ORDER BY i.id`,
                [id]
            );

            res.json({ ...doc, items });
        } catch (e) {
            next(e);
        }
    });

    /* ============================
       PATCH /api/purchases/:id/supplier
    ============================ */
    router.patch("/:id/supplier", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const id = Number(req.params.id);

            const exist = await ensurePurchase(id, shopId);
            if (!exist) {
                return res.status(404).json({ error: "Документ не найден" });
            }

            const supplierId = req.body?.supplier_id
                ? Number(req.body.supplier_id)
                : null;

            await query(
                `UPDATE purchases
                 SET supplier_id = $1
                 WHERE id = $2 AND shop_id = $3`,
                [supplierId, id, shopId || 1]
            );

            res.json({ ok: true });
        } catch (e) {
            next(e);
        }
    });

    /* ============================
       POST /api/purchases/:id/items
       Добавить существующий товар
    ============================ */
    router.post("/:id/items", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const id = Number(req.params.id);

            const exist = await ensurePurchase(id, shopId);
            if (!exist) {
                return res.status(404).json({ error: "Документ не найден" });
            }
            if (exist.status !== "DRAFT") {
                return res
                    .status(400)
                    .json({ error: "Добавлять товары можно только в черновик" });
            }

            const { product_id, qty = 1 } = req.body || {};
            if (!product_id) {
                return res.status(400).json({ error: "product_id обязателен" });
            }

            // уже есть такая строка — просто увеличиваем количество
            const already = await one(
                `SELECT id
                 FROM purchase_items
                 WHERE purchase_id = $1
                   AND product_id = $2
                   AND COALESCE(is_new, FALSE) = FALSE
                 LIMIT 1`,
                [id, Number(product_id)]
            );

            if (already) {
                await query(
                    `UPDATE purchase_items
                     SET qty = qty + $1
                     WHERE id = $2`,
                    [Number(qty) || 1, already.id]
                );
                return res.json({ id: already.id });
            }

            const row = await one(
                `INSERT INTO purchase_items
                     (purchase_id, product_id, qty, is_new)
                 VALUES ($1, $2, $3, FALSE)
                 RETURNING id`,
                [id, Number(product_id), Number(qty) || 1]
            );

            res.json(row);
        } catch (e) {
            next(e);
        }
    });

    /* ============================
       POST /api/purchases/:id/items/new
       Добавить «новый товар»
    ============================ */
    router.post("/:id/items/new", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const id = Number(req.params.id);

            const exist = await ensurePurchase(id, shopId);
            if (!exist) {
                return res.status(404).json({ error: "Документ не найден" });
            }
            if (exist.status !== "DRAFT") {
                return res
                    .status(400)
                    .json({ error: "Добавлять товары можно только в черновик" });
            }

            const { new_item, qty = 1 } = req.body || {};
            if (!new_item || typeof new_item !== "object") {
                return res
                    .status(400)
                    .json({ error: "new_item обязателен (object)" });
            }

            const row = await one(
                `INSERT INTO purchase_items
                     (purchase_id, product_id, qty, is_new, new_item)
                 VALUES ($1, NULL, $2, TRUE, $3::jsonb)
                 RETURNING id`,
                [id, Number(qty) || 1, JSON.stringify(new_item)]
            );

            res.json(row);
        } catch (e) {
            next(e);
        }
    });

    /* ============================
       PATCH /api/purchases/:id/items/:itemId
       Изменить строку
    ============================ */
    router.patch("/:id/items/:itemId", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const id = Number(req.params.id);
            const itemId = Number(req.params.itemId);

            const exist = await ensurePurchase(id, shopId);
            if (!exist) {
                return res.status(404).json({ error: "Документ не найден" });
            }

            const { qty, purchase_price, new_item_patch } = req.body || {};

            // qty <=0 — удаляем строку
            if (qty != null && Number(qty) <= 0) {
                await query(
                    `DELETE FROM purchase_items
                     WHERE id = $1 AND purchase_id = $2`,
                    [itemId, id]
                );
                return res.json({ ok: true, deleted: true });
            }

            if (qty != null) {
                await query(
                    `UPDATE purchase_items
                     SET qty = $1
                     WHERE id = $2 AND purchase_id = $3`,
                    [Number(qty) || 0, itemId, id]
                );
            }

            if (purchase_price != null) {
                await query(
                    `UPDATE purchase_items
                     SET purchase_price = $1
                     WHERE id = $2 AND purchase_id = $3`,
                    [Number(purchase_price) || 0, itemId, id]
                );
            }

            if (new_item_patch && typeof new_item_patch === "object") {
                await query(
                    `UPDATE purchase_items
                     SET new_item = COALESCE(new_item, '{}'::jsonb) || $1::jsonb
                     WHERE id = $2 AND purchase_id = $3`,
                    [JSON.stringify(new_item_patch), itemId, id]
                );
            }

            res.json({ ok: true });
        } catch (e) {
            next(e);
        }
    });

    /* ============================
       DELETE /api/purchases/:id
       Удалить черновик
    ============================ */
    router.delete("/:id", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const id = Number(req.params.id);

            const exist = await ensurePurchase(id, shopId);
            if (!exist) {
                return res.status(404).json({ error: "Документ не найден" });
            }
            if (exist.status !== "DRAFT") {
                return res
                    .status(400)
                    .json({ error: "Удалять можно только черновик" });
            }

            await query(`DELETE FROM purchase_items WHERE purchase_id = $1`, [
                id,
            ]);
            await query(
                `DELETE FROM purchases
                 WHERE id = $1 AND shop_id = $2`,
                [id, shopId || 1]
            );

            res.json({ ok: true });
        } catch (e) {
            next(e);
        }
    });

    /* ============================
       POST /api/purchases/:id/submit
       Отправить владельцу
    ============================ */
    router.post("/:id/submit", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const id = Number(req.params.id);

            const purchase = await one(
                `SELECT supplier_id, status
                 FROM purchases
                 WHERE id = $1 AND shop_id = $2`,
                [id, shopId || 1]
            );

            if (!purchase) {
                return res.status(404).json({ error: "Документ не найден" });
            }
            if (purchase.status !== "DRAFT") {
                return res
                    .status(400)
                    .json({ error: "Отправлять можно только черновик" });
            }

            const cnt = await one(
                `SELECT COUNT(*)::int AS c
                 FROM purchase_items
                 WHERE purchase_id = $1`,
                [id]
            );

            if (!purchase.supplier_id) {
                return res.status(400).json({ error: "Выберите поставщика" });
            }

            if ((cnt?.c || 0) === 0) {
                return res
                    .status(400)
                    .json({ error: "Добавьте позиции" });
            }

            await query(
                `UPDATE purchases
                 SET status = 'SUBMITTED',
                     submitted_at = NOW()
                 WHERE id = $1 AND shop_id = $2`,
                [id, shopId || 1]
            );

            res.json({ ok: true });
        } catch (e) {
            next(e);
        }
    });

    /* ============================
       POST /api/purchases/:id/confirm
       Подтвердить приёмку (владелец)
    ============================ */
    router.post("/:id/confirm", async (req, res, next) => {
        const { shopId } = req.ctx || {};
        const id = Number(req.params.id);
        const confirmedBy =
            req.ctx?.user?.id || req.user?.id || null;

        const ALLOWED_CATS = [
            "liquids",
            "vapes",
            "disposables",
            "coils",
            "cartridges",
            "pouches",
            "snus",
        ];
        const CATS_WITH_FLAVORS = new Set([
            "liquids",
            "disposables",
            "pouches",
            "snus",
        ]);

        try {
            const p = await one(
                `SELECT status
                 FROM purchases
                 WHERE id = $1 AND shop_id = $2`,
                [id, shopId || 1]
            );
            if (!p) {
                return res.status(404).json({ error: "Документ не найден" });
            }
            if (p.status !== "SUBMITTED") {
                return res
                    .status(400)
                    .json({ error: "Подтверждать можно только SUBMITTED" });
            }

            await query("BEGIN");

            const bad = await one(
                `SELECT COUNT(*)::int AS c
                 FROM purchase_items
                 WHERE purchase_id = $1
                   AND COALESCE(purchase_price, 0) <= 0`,
                [id]
            );
            if ((bad?.c || 0) > 0) {
                await query("ROLLBACK");
                return res.status(400).json({
                    error: "Укажите закупочную цену для каждой позиции",
                });
            }

            // создаём новые продукты по строкам с is_new=TRUE
            const newRows = await query(
                `SELECT id, qty, purchase_price, new_item
                 FROM purchase_items
                 WHERE purchase_id = $1
                   AND COALESCE(is_new, FALSE) = TRUE
                 ORDER BY id`,
                [id]
            );

            for (const r of newRows) {
                const ni = r.new_item || {};

                const category = String(ni.category || "").trim();
                const brandIdRaw = ni.brand_id ?? ni.brand?.id ?? null;
                const brandName = ni.brand_name ?? ni.brand?.name ?? null;
                const flavorIdRaw =
                    ni.flavor_id ?? ni.flavor?.id ?? null;
                const flavorName =
                    ni.flavor_name ?? ni.flavor?.name ?? null;

                if (!ALLOWED_CATS.includes(category)) {
                    await query("ROLLBACK");
                    return res.status(400).json({
                        error: `Некорректная категория у новой позиции (item=${r.id})`,
                    });
                }

                let brandId = brandIdRaw ? Number(brandIdRaw) : null;
                if (!brandId && brandName) {
                    brandId = await ensureBrand(shopId, brandName, category);
                }

                let flavorId = flavorIdRaw ? Number(flavorIdRaw) : null;
                if (
                    !flavorId &&
                    CATS_WITH_FLAVORS.has(category) &&
                    (flavorName || ni.flavor)
                ) {
                    if (!brandId) {
                        brandId = await ensureBrand(
                            shopId,
                            brandName || "Без бренда",
                            category
                        );
                    }
                    flavorId = await ensureFlavor(
                        shopId,
                        brandId,
                        flavorName ||
                        String(ni.flavor || "").trim()
                    );
                }

                const prod = await one(
                    `INSERT INTO products(
                         shop_id, category, brand_id, flavor_id, name, sku, price,
                         volume_ml, strength_mg, puff_count,
                         resistance_ohm, model, color, active
                     )
                     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,TRUE)
                     RETURNING id`,
                    [
                        shopId || 1,
                        category,
                        brandId,
                        flavorId,
                        strOrNull(ni.name),
                        strOrNull(ni.sku),
                        Number(ni.price || 0),
                        numOrNull(ni.volume_ml),
                        numOrNull(ni.strength_mg),
                        numOrNull(ni.puff_count),
                        strOrNull(ni.resistance_ohm),
                        strOrNull(ni.model),
                        strOrNull(ni.color),
                    ]
                );

                await query(
                    `UPDATE purchase_items
                     SET product_id = $1, is_new = FALSE
                     WHERE id = $2`,
                    [prod.id, r.id]
                );
            }

            // обновление остатков
            const items = await query(
                `SELECT
                     product_id,
                     SUM(qty) AS qty,
                     ROUND(
                         SUM(qty * purchase_price)::numeric /
                         NULLIF(SUM(qty), 0), 2
                     ) AS unit_cost
                 FROM purchase_items
                 WHERE purchase_id = $1
                   AND product_id IS NOT NULL
                 GROUP BY product_id`,
                [id]
            );

            for (const r of items) {
                const pid = Number(r.product_id);
                const q = Number(r.qty);
                const cost = Number(r.unit_cost);

                await query(
                    `INSERT INTO inventory (shop_id, product_id, qty, avg_cost)
                     VALUES ($1, $2, $3, $4)
                     ON CONFLICT (shop_id, product_id) DO UPDATE SET
                         qty = inventory.qty + EXCLUDED.qty,
                         avg_cost = CASE
                             WHEN (inventory.qty + EXCLUDED.qty) = 0 THEN 0
                             WHEN inventory.qty = 0 THEN EXCLUDED.avg_cost
                             ELSE ROUND(
                                 ((inventory.avg_cost * inventory.qty) +
                                  (EXCLUDED.avg_cost * EXCLUDED.qty)) /
                                 (inventory.qty + EXCLUDED.qty),
                                 2
                             )
                         END`,
                    [shopId || 1, pid, q, cost]
                );

                await query(
                    `INSERT INTO stock_ledger
                         (product_id, ts, type, qty_change, ref_table, ref_id)
                     VALUES ($1, NOW(), 'PURCHASE', $2, 'purchases', $3)`,
                    [pid, q, id]
                );
            }

            await query(
                `UPDATE purchases
                 SET status = 'CONFIRMED',
                     confirmed_at = NOW(),
                     confirmed_by_user_id =
                         COALESCE($2, confirmed_by_user_id)
                 WHERE id = $1 AND shop_id = $3`,
                [id, confirmedBy, shopId || 1]
            );

            await query("COMMIT");
            res.json({ ok: true });
        } catch (err) {
            await query("ROLLBACK").catch(() => {});
            next(err);
        }
    });

    return router;
}