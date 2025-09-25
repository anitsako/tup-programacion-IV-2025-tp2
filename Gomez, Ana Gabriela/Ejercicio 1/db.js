import 'dotenv/config';
import mysql from 'mysql2/promise';

const { DB_HOST, DB_USER, DB_PASSWORD, DB_NAME, DB_PORT } = process.env;

export const pool = mysql.createPool({
  host: DB_HOST || 'localhost',
  user: DB_USER || 'root',
  password: DB_PASSWORD || '',
  database: DB_NAME || 'tp2',
  port: Number(DB_PORT) || 3306,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  timezone: 'Z' // guarda fechas en UTC
});

// Método opcional: probar la conexión
export async function testConnection() {
  const conn = await pool.getConnection();
  try {
    await conn.ping();
    console.log('Conectado a la base de datos');
  } finally {
    conn.release();
  }
}
