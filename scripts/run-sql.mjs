#!/usr/bin/env node
// Apply a .sql file to the database in DATABASE_URL (read from .env.local when
// not already set). Usage: node scripts/run-sql.mjs db/migrations/<file>.sql
import { readFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';

const file = process.argv[2];
if (!file) {
  console.error('usage: node scripts/run-sql.mjs <file.sql>');
  process.exit(1);
}

if (!process.env.DATABASE_URL) {
  try {
    for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
      const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (match && !process.env[match[1]]) {
        process.env[match[1]] = match[2].replace(/^["']|["']$/g, '');
      }
    }
  } catch {
    // no .env.local; rely on the ambient environment
  }
}

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set');
  process.exit(1);
}

const sql = neon(process.env.DATABASE_URL);
const text = readFileSync(file, 'utf8');

// Statement-per-semicolon is enough for these migrations: no functions,
// triggers or dollar-quoted bodies.
const statements = text
  .split(/;\s*$/m)
  .map((s) => s.trim())
  .filter(Boolean);

for (const statement of statements) {
  // Skip chunks that are only trailing comments.
  if (statement.split('\n').every((line) => !line.trim() || line.trim().startsWith('--'))) {
    continue;
  }
  await sql.query(statement);
  console.log('ok:', statement.split('\n').find((l) => l.trim() && !l.trim().startsWith('--'))?.slice(0, 80));
}

console.log(`applied ${file}`);
