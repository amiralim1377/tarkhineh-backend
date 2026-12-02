import {
  InputValidationError,
  type FieldValidationIssue,
} from '../errors/input-validation.error.js';
import {
  DEFAULT_OFFSET_PAGINATION_OPTIONS,
} from './pagination.constants.js';
import type {
  OffsetPaginatedResultInput,
  OffsetPaginationInput,
  OffsetPaginationOptions,
  PaginatedResult,
  ResolvedOffsetPagination,
} from './contracts/pagination.contract.js';

export class PaginationProvider {
  private readonly options: OffsetPaginationOptions;

  constructor(
    options: OffsetPaginationOptions = DEFAULT_OFFSET_PAGINATION_OPTIONS,
  ) {
    this.assertValidOptions(options);
    this.options = Object.freeze({ ...options });
  }

  resolveOffsetPagination(
    input: OffsetPaginationInput = {},
  ): ResolvedOffsetPagination {
    const page = input.page ?? this.options.defaultPage;
    const pageSize = input.pageSize ?? this.options.defaultPageSize;
    const issues: FieldValidationIssue[] = [];

    if (!Number.isSafeInteger(page) || page < 1) {
      issues.push({
        field: 'page',
        code: 'PAGINATION.INVALID_PAGE',
        params: {
          minimum: 1,
          maximum: Number.MAX_SAFE_INTEGER,
        },
      });
    }

    if (
      !Number.isSafeInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > this.options.maxPageSize
    ) {
      issues.push({
        field: 'pageSize',
        code: 'PAGINATION.INVALID_PAGE_SIZE',
        params: {
          minimum: 1,
          maximum: this.options.maxPageSize,
        },
      });
    }

    if (issues.length > 0) {
      throw new InputValidationError(issues);
    }

    const offset = (page - 1) * pageSize;

    if (!Number.isSafeInteger(offset) || offset > this.options.maxOffset) {
      throw new InputValidationError([
        {
          field: 'page',
          code: 'PAGINATION.OFFSET_TOO_LARGE',
          params: {
            maximumOffset: this.options.maxOffset,
            maximumPage: Math.floor(this.options.maxOffset / pageSize) + 1,
          },
        },
      ]);
    }

    return {
      page,
      pageSize,
      offset,
    };
  }

  createPaginatedResult<T>(
    input: OffsetPaginatedResultInput<T>,
  ): PaginatedResult<T> {
    const { page, pageSize } = input.pagination;

    if (
      !Number.isSafeInteger(input.totalItems) ||
      input.totalItems < 0 ||
      !Number.isSafeInteger(page) ||
      page < 1 ||
      !Number.isSafeInteger(pageSize) ||
      pageSize < 1
    ) {
      throw new RangeError(
        'Invalid pagination result input. Expected a non-negative safe totalItems and a valid resolved page/pageSize.',
      );
    }

    const totalPages = Math.ceil(input.totalItems / pageSize);

    return {
      items: input.items,
      pagination: {
        page,
        pageSize,
        totalItems: input.totalItems,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1 && totalPages > 0,
      },
    };
  }

  private assertValidOptions(options: OffsetPaginationOptions): void {
    const valuesAreValid =
      Number.isSafeInteger(options.defaultPage) &&
      options.defaultPage >= 1 &&
      Number.isSafeInteger(options.defaultPageSize) &&
      options.defaultPageSize >= 1 &&
      Number.isSafeInteger(options.maxPageSize) &&
      options.maxPageSize >= options.defaultPageSize &&
      Number.isSafeInteger(options.maxOffset) &&
      options.maxOffset >= 0;

    if (!valuesAreValid) {
      throw new RangeError('Invalid offset pagination options.');
    }
  }
}
