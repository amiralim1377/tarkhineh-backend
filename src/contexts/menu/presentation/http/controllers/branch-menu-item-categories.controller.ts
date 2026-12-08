import {
  Body,
  Controller,
  Delete,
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
import { CreateBranchMenuItemCategoryCommand } from '../../../application/commands/create-branch-menu-item-category/create-branch-menu-item-category.command.js';
import { ChangeBranchMenuItemCategoryDisplayOrderCommand } from '../../../application/commands/change-branch-menu-item-category-display-order/change-branch-menu-item-category-display-order.command.js';
import { RemoveBranchMenuItemCategoryCommand } from '../../../application/commands/remove-branch-menu-item-category/remove-branch-menu-item-category.command.js';
import { GetBranchMenuItemCategoriesQuery } from '../../../application/queries/get-branch-menu-item-categories/get-branch-menu-item-categories.query.js';
import { CreateBranchMenuItemCategoryDto } from '../dto/branch-menu-item-category/create-branch-menu-item-category.dto.js';
import { CreateBranchMenuItemCategoryResponseDto } from '../dto/branch-menu-item-category/create-branch-menu-item-category-response.dto.js';
import { ChangeBranchMenuItemCategoryDisplayOrderDto } from '../dto/branch-menu-item-category/change-branch-menu-item-category-display-order.dto.js';
import { BranchMenuItemCategoryIdParamsDto } from '../dto/branch-menu-item-category/branch-menu-item-category-id-params.dto.js';
import { GetBranchMenuItemCategoriesQueryDto } from '../dto/branch-menu-item-category/get-branch-menu-item-categories-query.dto.js';
import { GetBranchMenuItemCategoriesResponseDto } from '../dto/branch-menu-item-category/get-branch-menu-item-categories-response.dto.js';
import { BranchMenuItemParamsDto } from '../dto/branch-menu-item/branch-menu-item-params.dto.js';

@ApiTags('Branch Menu Item Categories')
@Controller(
  'organizations/:organizationId/branches/:branchId/menu/item-category-assignments',
)
export class BranchMenuItemCategoriesController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  // ============================================================
  // GET BRANCH MENU ITEMS ASSIGNED TO A BRANCH MENU CATEGORY
  // ============================================================

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get Branch Menu Items Assigned to a Branch Menu Category',
    description:
      'Returns the menu items assigned to the specified branch menu category, including their branch assignment details and pagination metadata.',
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
    name: 'branchMenuCategoryId',
    description: 'The Branch Menu Category assignment identifier.',
    required: true,
    type: String,
  })
  @ApiQuery({
    name: 'page',
    description: 'The requested page number.',
    required: false,
    type: Number,
    example: 1,
  })
  @ApiQuery({
    name: 'pageSize',
    description: 'The number of items per page.',
    required: false,
    type: Number,
    example: 20,
  })
  @ApiOkResponse({
    description:
      'Branch menu items assigned to the specified category retrieved successfully.',
    type: GetBranchMenuItemCategoriesResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The request parameters or query are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to read menu items in this branch.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested branch menu category was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async getAll(
    @Param() params: BranchMenuItemParamsDto,
    @Query() query: GetBranchMenuItemCategoriesQueryDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<GetBranchMenuItemCategoriesResponseDto> {
    const result = await this.queryBus.execute(
      new GetBranchMenuItemCategoriesQuery({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        branchId: params.branchId,
        branchMenuCategoryId: query.branchMenuCategoryId,
        page: query.page,
        pageSize: query.pageSize,
      }),
    );

    return GetBranchMenuItemCategoriesResponseDto.from(result);
  }

  // ============================================================
  // ASSIGN MENU ITEM TO BRANCH MENU CATEGORY
  // ============================================================

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Assign a Menu Item to a Branch Menu Category',
    description:
      'Assigns an existing menu item of the specified branch to an existing menu category of the same branch after validating actor authorization and assignment ownership.',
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
    type: CreateBranchMenuItemCategoryDto,
  })
  @ApiCreatedResponse({
    description: 'Menu item assigned to branch menu category successfully.',
    type: CreateBranchMenuItemCategoryResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The request parameters or body are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to assign menu items to categories in this branch.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description:
      'The requested branch menu item or branch menu category was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description:
      'The menu item is already assigned to the specified branch menu category.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async create(
    @Param() params: BranchMenuItemParamsDto,
    @Body() body: CreateBranchMenuItemCategoryDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CreateBranchMenuItemCategoryResponseDto> {
    const result = await this.commandBus.execute(
      new CreateBranchMenuItemCategoryCommand(principal.userId, {
        organizationId: params.organizationId,
        branchId: params.branchId,
        branchMenuItemId: body.branchMenuItemId,
        branchMenuCategoryId: body.branchMenuCategoryId,
        displayOrder: body.displayOrder,
      }),
    );

    return CreateBranchMenuItemCategoryResponseDto.from(result);
  }

  // ============================================================
  // CHANGE BRANCH MENU ITEM CATEGORY DISPLAY ORDER
  // ============================================================

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Patch(':branchMenuItemCategoryId/display-order')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Change Branch Menu Item Category Display Order',
    description:
      'Changes the display order of a menu item within its assigned branch menu category.',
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
    name: 'branchMenuItemCategoryId',
    description: 'The Branch Menu Item Category assignment identifier.',
  })
  @ApiBody({
    type: ChangeBranchMenuItemCategoryDisplayOrderDto,
  })
  @ApiNoContentResponse({
    description: 'Display order changed successfully.',
  })
  @ApiProblemBadRequestResponse({
    description: 'The request parameters or body are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to change the display order.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested branch menu item category was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async changeDisplayOrder(
    @Param() params: BranchMenuItemCategoryIdParamsDto,
    @Body() body: ChangeBranchMenuItemCategoryDisplayOrderDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<void> {
    await this.commandBus.execute(
      new ChangeBranchMenuItemCategoryDisplayOrderCommand(principal.userId, {
        organizationId: params.organizationId,
        branchId: params.branchId,
        branchMenuItemCategoryId: params.branchMenuItemCategoryId,
        displayOrder: body.displayOrder,
      }),
    );
  }

  // ============================================================
  // REMOVE BRANCH MENU ITEM CATEGORY ASSIGNMENT
  // ============================================================

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Delete(':branchMenuItemCategoryId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Remove Branch Menu Item Category Assignment',
    description:
      'Removes the relationship between a branch menu item and a branch menu category without deleting either entity.',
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
    name: 'branchMenuItemCategoryId',
    description: 'The Branch Menu Item Category assignment identifier.',
  })
  @ApiNoContentResponse({
    description: 'Branch menu item category assignment removed successfully.',
  })
  @ApiProblemBadRequestResponse({
    description: 'The request parameters are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to remove this assignment.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested branch menu item category was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async remove(
    @Param() params: BranchMenuItemCategoryIdParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<void> {
    await this.commandBus.execute(
      new RemoveBranchMenuItemCategoryCommand(principal.userId, {
        organizationId: params.organizationId,
        branchId: params.branchId,
        branchMenuItemCategoryId: params.branchMenuItemCategoryId,
      }),
    );
  }
}
