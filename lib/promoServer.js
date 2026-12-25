import { neon } from '@neondatabase/serverless';

let sqlClient;

export function getPromoSql() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required for promo queries');
  }
  sqlClient ??= neon(process.env.DATABASE_URL);
  return sqlClient;
}
