import 'dotenv/config';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { Pool } from 'pg';

const sql = readFileSync(resolve('migrations/000_init.sql'), 'utf8');
const pool = new Pool({
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    port: Number(process.env.DB_PORT || 5432),
});

try {
    await pool.query(sql);
    console.log('✅ Migration applied');
} catch (e) {
    console.error('❌ Migration failed:', e.message);
    process.exit(1);
} finally {
    await pool.end();
}
