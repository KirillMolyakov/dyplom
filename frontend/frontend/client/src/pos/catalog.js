// server/routes/catalog.js
import express from "express";
import { query } from "../db.js";

export function makeCatalogRouter() {
    const router = express.Router();

    // GET /api/catalog?category=&brand_id=&flavor_id=&q=&limit=
    router.get("/", async (req, res, next) => {
        try {
            const { category, brand_id, flavor_id, q } = req.query;
            const limit = Math.min(1000, Number(req.query.limit || 200));

            const where = [];
            const params = [];

            const add = (sql, val) => {
                params.push(val);
                where.push(sql.replace(/\$(\?)/g, `$${params.length}`));
            };

            if (category) add("p.category = $?", category);
            if (brand_id) add("p.brand_id = $?", Number(brand_id));
            if (flavor_id) add("p.flavor_id = $?", Number(flavor_id));
            // Поиск по названию/sku/бренду/вкусу (ILIKE)
            if (q && String(q).trim()) {
                const s = `%${String(q).trim()}%`;
                params.push(s, s, s, s);
                where.push(
                    `(p.sku ILIKE $${params.length - 3}
            OR b.name ILIKE $${params.length - 2}
            OR COALESCE(f.name,'') ILIKE $${params.length - 1}
            OR (
              CASE
                WHEN p.category='liquids'
                  THEN TRIM(CONCAT(b.name,' ',COALESCE(f.name,''),' ',
                                  COALESCE(p.volume_ml,0),'мл ',
                                  COALESCE(p.strength_mg,0),'мг'))
                WHEN p.category='disposables'
                  THEN TRIM(CONCAT(COALESCE(p.name,''),' — ',COALESCE(f.name,''),' ',
                                  COALESCE(p.puff_count,0),' затяжек ',
                                  COALESCE(p.strength_mg,0),'мг'))
                WHEN p.category='pouches' OR p.category='snus'
                  THEN TRIM(CONCAT(b.name,' — ',COALESCE(f.name,''),' ',
                                  COALESCE(p.strength_mg,0),'мг'))
                WHEN p.category='coils'
                  THEN TRIM(CONCAT(b.name,' Испаритель ',
                                  COALESCE(p.resistance_ohm,''),'Ω'))
                WHEN p.category='cartridges'
                  THEN TRIM(CONCAT(b.name,' Картридж ',
                                  COALESCE(p.model,'')))
                ELSE TRIM(CONCAT(b.name,' ',COALESCE(p.name,''),' ',
                                  CASE WHEN p.color IS NOT NULL AND p.color <> ''
                                       THEN '('||p.color||')' ELSE '' END))
              END
            ) ILIKE $${params.length})`
                );
            }

            const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

            const rows = await query(
                `
        SELECT
          p.id,
          p.category,
          p.price::numeric AS price,
          p.sku,
          p.brand_id,
          p.flavor_id,
          b.name AS brand_name,
          f.name AS flavor_name,
          -- Человекочитаемое имя для UI
          CASE
            WHEN p.category='liquids'
              THEN TRIM(CONCAT(b.name,' ',COALESCE(f.name,''),' ',
                               COALESCE(p.volume_ml,0),'мл ',
                               COALESCE(p.strength_mg,0),'мг'))
            WHEN p.category='disposables'
              THEN TRIM(CONCAT(COALESCE(p.name,''),' — ',COALESCE(f.name,''),' ',
                               COALESCE(p.puff_count,0),' затяжек ',
                               COALESCE(p.strength_mg,0),'мг'))
            WHEN p.category='pouches' OR p.category='snus'
              THEN TRIM(CONCAT(b.name,' — ',COALESCE(f.name,''),' ',
                               COALESCE(p.strength_mg,0),'мг'))
            WHEN p.category='coils'
              THEN TRIM(CONCAT(b.name,' Испаритель ',
                               COALESCE(p.resistance_ohm,''),'Ω'))
            WHEN p.category='cartridges'
              THEN TRIM(CONCAT(b.name,' Картридж ',
                               COALESCE(p.model,'')))
            ELSE TRIM(CONCAT(b.name,' ',COALESCE(p.name,''),' ',
                              CASE WHEN p.color IS NOT NULL AND p.color <> ''
                                   THEN '('||p.color||')' ELSE '' END))
          END AS name,
          COALESCE(s.stock, 0) AS stock
        FROM products p
        JOIN brands b   ON b.id = p.brand_id
        LEFT JOIN flavors f ON f.id = p.flavor_id
        LEFT JOIN (
          SELECT product_id, SUM(qty_change)::int AS stock
          FROM stock_ledger
          GROUP BY product_id
        ) s ON s.product_id = p.id
        ${whereSql}
        ORDER BY name ASC
        LIMIT ${limit}
        `,
                params
            );

            // Под тот формат, который ожидает фронт:
            const out = rows.map((r) => ({
                key: `${r.category}:${r.id}`,
                name: r.name || r.sku || "Товар",
                price: Number(r.price || 0),
                sku: r.sku || "",
                category: r.category,
                brand_id: r.brand_id,
                flavor_id: r.flavor_id,
                stock: Number(r.stock || 0),
            }));

            res.json(out);
        } catch (e) {
            next(e);
        }
    });

    // GET /api/catalog/brands?category=vapes
    router.get("/brands", async (req, res, next) => {
        try {
            const { category } = req.query;
            const params = [];
            let where = "";
            if (category) {
                where = "WHERE p.category = $1";
                params.push(category);
            }
            const rows = await query(
                `
        SELECT DISTINCT b.id, b.name
        FROM products p
        JOIN brands b ON b.id = p.brand_id
        ${where}
        ORDER BY b.name ASC
        `,
                params
            );
            res.json(rows);
        } catch (e) {
            next(e);
        }
    });

    // GET /api/catalog/flavors?brand_id=123
    router.get("/flavors", async (req, res, next) => {
        try {
            const brandId = Number(req.query.brand_id || 0);
            if (!brandId) return res.json([]);
            const rows = await query(
                `
        SELECT DISTINCT f.id, f.name
        FROM products p
        JOIN flavors f ON f.id = p.flavor_id
        WHERE p.brand_id = $1 AND p.flavor_id IS NOT NULL
        ORDER BY f.name ASC
        `,
                [brandId]
            );
            res.json(rows);
        } catch (e) {
            next(e);
        }
    });

    return router;
}
