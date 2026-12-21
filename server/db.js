import 'dotenv/config';
import pg from 'pg';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
export const q = async (sql, args = []) => (await pool.query(sql, args)).rows;