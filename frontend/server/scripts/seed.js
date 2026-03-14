import 'dotenv/config';
import { Pool } from 'pg';

const pool = new Pool({
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    port: Number(process.env.DB_PORT || 5432),
});

async function seed() {
    // если нет ни одного пользователя — создаём 2 тестовых
    const { rows } = await pool.query('SELECT COUNT(*)::int AS c FROM users');
    if (rows[0].c === 0) {
        await pool.query(`
      INSERT INTO users(name,email,role,pin,active) VALUES
      ('Owner','owner@shop.com','OWNER','owner123',TRUE),
      ('Seller','seller@shop.com','EMPLOYEE','seller123',TRUE)
    `);
        console.log('✅ Seeded users: owner@shop.com / seller@shop.com');
    } else {
        console.log('ℹ️ Users already exist, skipping seed.');
    }
}

seed().then(()=>pool.end());
