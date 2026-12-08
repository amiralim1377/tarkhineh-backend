import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../../../identity-access/presentation/http/auth/decorators/current-user.decorator.js';
import type { AuthenticatedPrincipal } from '../../../../identity-access/presentation/http/auth/contracts/authentication-strategy.js';
import { Auth } from '../../../../identity-access/presentation/http/auth/decorators/auth.decorator.js';
import { AuthType } from '../../../../identity-access/presentation/http/auth/contracts/auth-type.enum.js';
import {
  ApiProblemBadRequestResponse,
  ApiProblemResponse,
  ApiProblemServiceUnavailableResponse,
  ApiProblemUnauthorizedResponse,
} from '../../../../../shared/presentation/http/api-problem-response.decorator.js';
import { CreateBranchMenuCategoryCommand } from '../../../application/commands/create-branch-menu-category/create-branch-menu-category.command.js';
import { BranchMenuCategoryParamsDto } from '../dto/branch-menu-category/branch-menu-category-params.dto.js';
import { CreateBranchMenuCategoryDto } from '../dto/branch-menu-category/create-branch-menu-category.dto.js';
import { CreateBranchMenuCategoryResponseDto } from '../dto/branch-menu-category/create-branch-menu-category-response.dto.js';
import { BranchMenuCategoryIdParamsDto } from '../dto/branch-menu-category/branch-menu-category-id-params.dto.js';
import { ShowBranchMenuCategoryCommand } from '../../../application/commands/show-branch-menu-category/show-branch-menu-category.command.js';
import { HideBranchMenuCategoryCommand } from '../../../application/commands/hide-branch-menu-category/hide-branch-menu-category.command.js';
import { ChangeBranchMenuCategoryDisplayOrderDto } from '../dto/branch-menu-category/change-branch-menu-category-display-order.dto.js';
import { ChangeBranchMenuCategoryDisplayOrderCommand } from '../../../application/commands/change-branch-menu-category-display-order/change-branch-menu-category-display-order.command.js';
import { GetBranchMenuCategoriesQueryDto } from '../dto/branch-menu-category/get-branch-menu-categories-query.dto.js';
import { GetBranchMenuCategoriesResponseDto } from '../dto/branch-menu-category/get-branch-menu-categories-response.dto.js';
import { GetBranchMenuCategoriesQuery } from '../../../application/queries/get-branch-menu-categories/get-branch-menu-categories.query.js';
import { MENU_CATEGORY_STATUS } from '../../../domain/types/menu-category-status.js';
import { GetBranchMenuCategoryByIdResponseDto } from '../dto/branch-menu-category/get-branch-menu-category-by-id-response.dto.js';
import { GetBranchMenuCategoryByIdQuery } from '../../../application/queries/get-branch-menu-category-by-id/get-branch-menu-category-by-id.query.js';

@ApiTags('Branch Menu Categories')
@Controller(
  'organizations/:organizationId/branches/:branchId/menu/category-assignments',
)
export class BranchMenuCategoriesController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  // ============================================================
  // GET BRANCH MENU CATEGORIES
  // ============================================================

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get Branch Menu Categories',
    description:
      'Retrieves a paginated list of menu categories assigned to the specified branch after validating the actor authorization.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'branchId',
    description: 'The Branch identifier.',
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
  @ApiQuery({
    name: 'isVisible',
    required: false,
    type: Boolean,
    description: 'Filter by branch menu category visibility.',
  })
  @ApiQuery({
    name: 'categoryStatus',
    required: false,
    enum: Object.values(MENU_CATEGORY_STATUS),
    description: 'Filter by the underlying menu category status.',
  })
  @ApiQuery({
    name: 'search',
    required: false,
    type: String,
    description: 'Search in Persian and English category names.',
  })
  @ApiOkResponse({
    description: 'Branch menu categories retrieved successfully.',
    type: GetBranchMenuCategoriesResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The query parameters are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to view menu categories in this branch.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async getAll(
    @Param() params: BranchMenuCategoryParamsDto,
    @Query() query: GetBranchMenuCategoriesQueryDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<GetBranchMenuCategoriesResponseDto> {
    const result = await this.queryBus.execute(
      new GetBranchMenuCategoriesQuery({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        branchId: params.branchId,
        ...(query.isVisible === undefined
          ? {}
          : { isVisible: query.isVisible }),
        ...(query.categoryStatus === undefined
          ? {}
          : { categoryStatus: query.categoryStatus }),
        ...(query.search === undefined ? {} : { search: query.search }),
        page: query.page,
        pageSize: query.pageSize,
      }),
    );

    return GetBranchMenuCategoriesResponseDto.from(result);
  }

  // ============================================================
  // GET BRANCH MENU CATEGORY BY ID
  // ============================================================

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Get(':branchMenuCategoryId')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get Branch Menu Category By ID',
    description:
      'Retrieves an assigned menu category by its identifier after validating the actor authorization and branch ownership.',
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
    description: 'The Branch Menu Category assignment identifier.',
  })
  @ApiOkResponse({
    description: 'Branch menu category retrieved successfully.',
    type: GetBranchMenuCategoryByIdResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The request parameters are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to view this branch menu category.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested branch menu category was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async getById(
    @Param() params: BranchMenuCategoryIdParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<GetBranchMenuCategoryByIdResponseDto> {
    const result = await this.queryBus.execute(
      new GetBranchMenuCategoryByIdQuery({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        branchId: params.branchId,
        branchMenuCategoryId: params.branchMenuCategoryId,
      }),
    );

    return GetBranchMenuCategoryByIdResponseDto.from(result);
  }

  // ============================================================
  // ASSIGN MENU CATEGORY TO BRANCH
  // ============================================================

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Assign a Menu Category to a Branch',
    description:
      'Assigns an existing menu category to the specified branch after validating the actor authorization and category ownership.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'branchId',
    description: 'The Branch identifier.',
  })
  @ApiBody({
    type: CreateBranchMenuCategoryDto,
  })
  @ApiCreatedResponse({
    description: 'Menu category assigned to branch successfully.',
    type: CreateBranchMenuCategoryResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The request parameters or body are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to assign menu categories to this branch.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested menu category was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description:
      'The menu category is already assigned to this branch or is archived and cannot be assigned.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'The assignment data violates a domain business rule.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async create(
    @Param() params: BranchMenuCategoryParamsDto,
    @Body() body: CreateBranchMenuCategoryDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CreateBranchMenuCategoryResponseDto> {
    const result = await this.commandBus.execute(
      new CreateBranchMenuCategoryCommand(principal.userId, {
        organizationId: params.organizationId,
        branchId: params.branchId,
        menuCategoryId: body.menuCategoryId,
        displayOrder: body.displayOrder,
      }),
    );

    return CreateBranchMenuCategoryResponseDto.from(result);
  }

  // ============================================================
  // SHOW BRANCH MENU CATEGORY
  // ============================================================

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Patch(':branchMenuCategoryId/show')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Show a Branch Menu Category',
    description:
      'Makes an assigned menu category visible in the specified branch menu after validating the actor authorization.',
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
    description: 'The Branch Menu Category assignment identifier.',
  })
  @ApiNoContentResponse({
    description: 'Branch menu category is now visible.',
  })
  @ApiProblemBadRequestResponse({
    description: 'The request parameters are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to manage visibility of this branch menu category.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested branch menu category was not found.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'The visibility change violates a domain business rule.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async show(
    @Param() params: BranchMenuCategoryIdParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<void> {
    await this.commandBus.execute(
      new ShowBranchMenuCategoryCommand(principal.userId, {
        organizationId: params.organizationId,
        branchId: params.branchId,
        branchMenuCategoryId: params.branchMenuCategoryId,
      }),
    );
  }

  // ============================================================
  // HIDE BRANCH MENU CATEGORY
  // ============================================================

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Patch(':branchMenuCategoryId/hide')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Hide a Branch Menu Category',
    description:
      'Makes an assigned menu category invisible in the specified branch menu after validating the actor authorization.',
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
    description: 'The Branch Menu Category assignment identifier.',
  })
  @ApiNoContentResponse({
    description: 'Branch menu category is now hidden.',
  })
  @ApiProblemBadRequestResponse({
    description: 'The request parameters are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to manage visibility of this branch menu category.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested branch menu category was not found.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'The visibility change violates a domain business rule.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async hide(
    @Param() params: BranchMenuCategoryIdParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<void> {
    await this.commandBus.execute(
      new HideBranchMenuCategoryCommand(principal.userId, {
        organizationId: params.organizationId,
        branchId: params.branchId,
        branchMenuCategoryId: params.branchMenuCategoryId,
      }),
    );
  }
  // ============================================================
  // CHANGE BRANCH MENU CATEGORY DISPLAY ORDER
  // ============================================================

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Patch(':branchMenuCategoryId/display-order')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Change Branch Menu Category Display Order',
    description:
      'Changes the display order of an assigned menu category in the specified branch menu after validating the actor authorization.',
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
    description: 'The Branch Menu Category assignment identifier.',
  })
  @ApiBody({
    type: ChangeBranchMenuCategoryDisplayOrderDto,
  })
  @ApiNoContentResponse({
    description: 'Branch menu category display order changed successfully.',
  })
  @ApiProblemBadRequestResponse({
    description: 'The request parameters or body are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to change the display order of this branch menu category.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested branch menu category was not found.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'The display order violates a domain business rule.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async changeDisplayOrder(
    @Param() params: BranchMenuCategoryIdParamsDto,
    @Body() body: ChangeBranchMenuCategoryDisplayOrderDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<void> {
    await this.commandBus.execute(
      new ChangeBranchMenuCategoryDisplayOrderCommand(principal.userId, {
        organizationId: params.organizationId,
        branchId: params.branchId,
        branchMenuCategoryId: params.branchMenuCategoryId,
        displayOrder: body.displayOrder,
      }),
    );
  }
}
