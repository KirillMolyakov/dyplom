// server/db.js
import "dotenv/config";
import pg from "pg";
const { Pool, types } = pg;

// numeric(12,2) -> number, bigint -> number (когда безопасно)
types.setTypeParser(1700, (val) => (val === null ? null : parseFloat(val))); // NUMERIC
types.setTypeParser(20, (val) => (val === null ? null : Number(val)));       // INT8/BIGINT

// SSL по необходимости
const ssl =
    process.env.DB_SSL === "true" || process.env.PGSSLMODE === "require"
        ? { rejectUnauthorized: false }
        : undefined;

// Пул: сначала DATABASE_URL, иначе поколоночная конфигурация
export const pool = process.env.DATABASE_URL
    ? new Pool({ connectionString: process.env.DATABASE_URL, ssl })
    : new Pool({
        host: process.env.DB_HOST || "localhost",
        port: Number(process.env.DB_PORT || 5432),
        database: process.env.DB_NAME,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        ssl,
    });

// Простые обёртки
export async function query(text, params = []) {
    const { rows } = await pool.query(text, params);
    return rows;
}

export async function one(text, params = []) {
    const { rows } = await pool.query(text, params);
    return rows[0] ?? null;
}

// Транзакции: fn получает api с query/one, использующим один client
export async function tx(fn) {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const api = {
            query: async (q, p = []) => {
                const { rows } = await client.query(q, p);
                return rows;
            },
            one: async (q, p = []) => {
                const { rows } = await client.query(q, p);
                return rows[0] ?? null;
            },
        };
        const res = await fn(api);
        await client.query("COMMIT");
        return res;
    } catch (e) {
        try { await client.query("ROLLBACK"); } catch {}
        throw e;
    } finally {
        client.release();
    }
}

export const now = () => new Date().toISOString();

// -------- Inventory helpers --------
// Можно вызывать как setInventory(apiFromTx, id, qty) внутри tx()
// либо просто setInventory(undefined, id, qty) — тогда пойдёт через общий pool.
export async function setInventory(clientOrApi, productId, qty) {
    const exec = clientOrApi?.query ? clientOrApi : { query };
    return exec.query(
        `insert into inventory(product_id, qty)
     values ($1,$2)
     on conflict (product_id) do update set qty = excluded.qty`,
        [productId, Number(qty) || 0]
    );
}

export function getInventory(productId) {
    return one(`select qty from inventory where product_id = $1`, [productId]);
}
