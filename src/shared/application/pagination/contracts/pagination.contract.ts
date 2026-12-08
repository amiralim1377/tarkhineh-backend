export interface OffsetPaginationInput {
  readonly page?: number;
  readonly pageSize?: number;
}

export interface OffsetPaginationOptions {
  readonly defaultPage: number;
  readonly defaultPageSize: number;
  readonly maxPageSize: number;
  /**
   * Maximum number of rows that may be skipped by an offset query.
   * This is a guardrail against unbounded, increasingly expensive offsets.
   */
  readonly maxOffset: number;
}

export interface ResolvedOffsetPagination {
  readonly page: number;
  readonly pageSize: number;
  readonly offset: number;
}

export interface OffsetPaginatedResultInput<T> {
  readonly items: readonly T[];
  readonly totalItems: number;
  readonly pagination: ResolvedOffsetPagination;
}

export interface PaginationMetadata {
  readonly page: number;
  readonly pageSize: number;
  readonly totalItems: number;
  readonly totalPages: number;
  readonly hasNextPage: boolean;
  readonly hasPreviousPage: boolean;
}

export interface PaginatedResult<T> {
  readonly items: readonly T[];
  readonly pagination: PaginationMetadata;
}
