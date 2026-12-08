import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Query,
} from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import {
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { Auth } from '../../../../identity-access/presentation/http/auth/decorators/auth.decorator.js';
import { AuthType } from '../../../../identity-access/presentation/http/auth/contracts/auth-type.enum.js';
import {
  ApiProblemBadRequestResponse,
  ApiProblemServiceUnavailableResponse,
} from '../../../../../shared/presentation/http/api-problem-response.decorator.js';
import { GetPublicBranchMenuQuery } from '../../../application/queries/get-public-branch-menu/get-public-branch-menu.query.js';
import { GetPublicBranchMenuCategoryItemsQuery } from '../../../application/queries/get-public-branch-menu-category-items/get-public-branch-menu-category-items.query.js';
import { BranchMenuCategoryParamsDto } from '../dto/branch-menu-category/branch-menu-category-params.dto.js';
import { BranchMenuCategoryIdParamsDto } from '../dto/branch-menu-category/branch-menu-category-id-params.dto.js';
import { OffsetPaginationQueryDto } from '../../../../../shared/presentation/http/dto/offset-pagination-query.dto.js';
import { GetPublicBranchMenuResponseDto } from '../dto/public-menu/get-public-branch-menu-response.dto.js';
import { GetPublicBranchMenuCategoryItemsResponseDto } from '../dto/public-menu/get-public-branch-menu-category-items-response.dto.js';

@ApiTags('Public Menu')
@Controller('organizations/:organizationId/branches/:branchId/menu')
export class PublicMenuController {
  constructor(private readonly queryBus: QueryBus) {}

  // ============================================================
  // GET PUBLIC BRANCH MENU
  // ============================================================

  @Auth(AuthType.None)
  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get Public Branch Menu',
    description:
      'Retrieves the visible and active menu categories of an active branch in an active organization.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'branchId',
    description: 'The Branch identifier.',
  })
  @ApiOkResponse({
    description: 'Public branch menu retrieved successfully.',
    type: GetPublicBranchMenuResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The request parameters are invalid.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async getBranchMenu(
    @Param() params: BranchMenuCategoryParamsDto,
  ): Promise<GetPublicBranchMenuResponseDto> {
    const result = await this.queryBus.execute(
      new GetPublicBranchMenuQuery({
        organizationId: params.organizationId,
        branchId: params.branchId,
      }),
    );

    return GetPublicBranchMenuResponseDto.from(result);
  }

  // ============================================================
  // GET PUBLIC BRANCH MENU CATEGORY ITEMS
  // ============================================================

  @Auth(AuthType.None)
  @Get('categories/:branchMenuCategoryId/items')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get Public Branch Menu Category Items',
    description:
      'Retrieves active menu items assigned to a visible and active branch menu category, ordered by their category display order. Unavailable items are included.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'branchId',
    description: 'The Branch identifier.',
  })
  @ApiParam({
    name: 'branchMenuCategoryId',
    description: 'The Branch Menu Category identifier.',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    example: 1,
  })
  @ApiQuery({
    name: 'pageSize',
    required: false,
    type: Number,
    example: 20,
  })
  @ApiOkResponse({
    description: 'Public branch menu category items retrieved successfully.',
    type: GetPublicBranchMenuCategoryItemsResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The request parameters or pagination query are invalid.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async getCategoryItems(
    @Param() params: BranchMenuCategoryIdParamsDto,
    @Query() pagination: OffsetPaginationQueryDto,
  ): Promise<GetPublicBranchMenuCategoryItemsResponseDto> {
    const result = await this.queryBus.execute(
      new GetPublicBranchMenuCategoryItemsQuery({
        organizationId: params.organizationId,
        branchId: params.branchId,
        branchMenuCategoryId: params.branchMenuCategoryId,
        page: pagination.page,
        pageSize: pagination.pageSize,
      }),
    );

    return GetPublicBranchMenuCategoryItemsResponseDto.from(result);
  }
}
