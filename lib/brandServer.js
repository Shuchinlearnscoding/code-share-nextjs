import { neon } from '@neondatabase/serverless';
import {
  brandAssignmentQuery,
  checkBrandAssignment,
  getBrandPage,
  getPlatformBrand,
  listBrandOptions,
  listPublishedBrands,
} from './brandData';
import { listPlatformCodes, moveInviteCode } from './codeMove';
import { notifyUsers } from './notifications';

let sqlClient;

function getSql() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required for brand queries');
  }

  sqlClient ??= neon(process.env.DATABASE_URL);
  return sqlClient;
}

export const loadPublishedBrands = () => listPublishedBrands(getSql());
export const loadBrandPage = (key) => getBrandPage(getSql(), key);
export const loadPlatformBrand = (slug) => getPlatformBrand(getSql(), slug);
export const loadBrandOptions = () => listBrandOptions(getSql());
export const checkPlatformBrand = (input) => checkBrandAssignment(getSql(), input);
export const platformBrandQuery = (platformId, assignment) => brandAssignmentQuery(getSql(), platformId, assignment);
export const loadPlatformCodes = (platformId) => listPlatformCodes(getSql(), platformId);
export const moveCode = (request) => moveInviteCode(getSql(), notifyUsers, request);
