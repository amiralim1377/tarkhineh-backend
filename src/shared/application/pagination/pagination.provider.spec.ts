import { describe, expect, it } from 'vitest';
import { InputValidationError } from '../errors/input-validation.error.js';
import { PaginationProvider } from './pagination.provider.js';

describe('PaginationProvider', () => {
  const provider = new PaginationProvider();

  describe('resolveOffsetPagination', () => {
    it('uses the configured defaults when no input is provided', () => {
      expect(provider.resolveOffsetPagination()).toEqual({
        page: 1,
        pageSize: 20,
        offset: 0,
      });
    });

    it('calculates the offset from the requested page and page size', () => {
      expect(
        provider.resolveOffsetPagination({
          page: 3,
          pageSize: 10,
        }),
      ).toEqual({
        page: 3,
        pageSize: 10,
        offset: 20,
      });
    });

    it.each([0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1])(
      'rejects invalid page value: %s',
      (page) => {
        expect(() => provider.resolveOffsetPagination({ page })).toThrow(
          InputValidationError,
        );
      },
    );

    it.each([0, -1, 1.5, 101])(
      'rejects invalid pageSize value: %s',
      (pageSize) => {
        expect(() => provider.resolveOffsetPagination({ pageSize })).toThrow(
          InputValidationError,
        );
      },
    );

    it('rejects offsets beyond the configured maximum', () => {
      expect(() =>
        provider.resolveOffsetPagination({
          page: 5002,
          pageSize: 20,
        }),
      ).toThrow(InputValidationError);
    });
  });

  describe('createPaginatedResult', () => {
    it('builds pagination metadata for a middle page', () => {
      const pagination = provider.resolveOffsetPagination({
        page: 2,
        pageSize: 20,
      });

      expect(
        provider.createPaginatedResult({
          items: [{ id: 'category-21' }],
          totalItems: 145,
          pagination,
        }),
      ).toEqual({
        items: [{ id: 'category-21' }],
        pagination: {
          page: 2,
          pageSize: 20,
          totalItems: 145,
          totalPages: 8,
          hasNextPage: true,
          hasPreviousPage: true,
        },
      });
    });

    it('does not report a next page for the last page', () => {
      const pagination = provider.resolveOffsetPagination({
        page: 8,
        pageSize: 20,
      });

      const result = provider.createPaginatedResult({
        items: [],
        totalItems: 145,
        pagination,
      });

      expect(result.pagination.hasNextPage).toBe(false);
      expect(result.pagination.hasPreviousPage).toBe(true);
    });

    it('returns zero pages and no navigation flags for an empty collection', () => {
      const pagination = provider.resolveOffsetPagination();

      expect(
        provider.createPaginatedResult({
          items: [],
          totalItems: 0,
          pagination,
        }).pagination,
      ).toEqual({
        page: 1,
        pageSize: 20,
        totalItems: 0,
        totalPages: 0,
        hasNextPage: false,
        hasPreviousPage: false,
      });
    });

    it('rejects an invalid total item count', () => {
      const pagination = provider.resolveOffsetPagination();

      expect(() =>
        provider.createPaginatedResult({
          items: [],
          totalItems: -1,
          pagination,
        }),
      ).toThrow(RangeError);
    });
  });
});
