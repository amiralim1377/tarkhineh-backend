import { Module } from '@nestjs/common';
import { DEFAULT_OFFSET_PAGINATION_OPTIONS } from '../../application/pagination/pagination.constants.js';
import { PaginationProvider } from '../../application/pagination/pagination.provider.js';

@Module({
  providers: [
    {
      provide: PaginationProvider,
      useFactory: () =>
        new PaginationProvider(DEFAULT_OFFSET_PAGINATION_OPTIONS),
    },
  ],
  exports: [PaginationProvider],
})
export class PaginationModule {}
