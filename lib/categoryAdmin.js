import { neon } from '@neondatabase/serverless';
import {
  createCategory,
  listCategoriesWithCounts,
  listCategorizedMerchants,
  moveMerchants,
  previewMove,
  renameCategory,
} from './categoryManagement';

let sqlClient;

function getSql() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required for category admin queries');
  }

  sqlClient ??= neon(process.env.DATABASE_URL);
  return sqlClient;
}

export async function loadCategoryManagement() {
  const sql = getSql();
  const [categories, merchants] = await Promise.all([
    listCategoriesWithCounts(sql),
    listCategorizedMerchants(sql),
  ]);
  return { categories, merchants };
}

export const addCategory = (name) => createCategory(getSql(), name);
export const changeCategoryName = (id, name) => renameCategory(getSql(), id, name);
export const previewMerchantMove = (request) => previewMove(getSql(), request);
export const moveMerchantsToCategory = (request) => moveMerchants(getSql(), request);
