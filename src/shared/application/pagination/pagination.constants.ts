import type { OffsetPaginationOptions } from './contracts/pagination.contract.js';

export const DEFAULT_OFFSET_PAGINATION_OPTIONS: OffsetPaginationOptions =
  Object.freeze({
    defaultPage: 1,
    defaultPageSize: 20,
    maxPageSize: 100,
    maxOffset: 100_000,
  });
