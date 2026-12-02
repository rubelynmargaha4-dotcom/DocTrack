import 'dotenv/config';
import { initDatabase, pool } from './db';

async function initializePostgres() {
  await initDatabase();
  console.log('PostgreSQL database and schema initialized cleanly (no hardcoded seed data).');
  await pool.end();
}

initializePostgres().catch((err) => {
  console.error('PostgreSQL initialization failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
