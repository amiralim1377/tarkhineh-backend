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
import { CreateBranchMenuItemCommand } from '../../../application/commands/create-branch-menu-item/create-branch-menu-item.command.js';
import { CreateBranchMenuItemDto } from '../dto/branch-menu-item/create-branch-menu-item.dto.js';
import { CreateBranchMenuItemResponseDto } from '../dto/branch-menu-item/create-branch-menu-item-response.dto.js';
import { BranchMenuItemParamsDto } from '../dto/branch-menu-item/branch-menu-item-params.dto.js';
import { ChangeBranchMenuItemPriceOverrideCommand } from '../../../application/commands/change-branch-menu-item-price-override/change-branch-menu-item-price-override.command.js';
import { ChangeBranchMenuItemPriceOverrideDto } from '../dto/branch-menu-item/change-branch-menu-item-price-override.dto.js';
import { BranchMenuItemIdParamsDto } from '../dto/branch-menu-item/branch-menu-item-id-params.dto.js';
import { ClearBranchMenuItemPriceOverrideCommand } from '../../../application/commands/clear-branch-menu-item-price-override/clear-branch-menu-item-price-override.command.js';
import { ActivateBranchMenuItemCommand } from '../../../application/commands/activate-branch-menu-item/activate-branch-menu-item.command.js';
import { DeactivateBranchMenuItemCommand } from '../../../application/commands/deactivate-branch-menu-item/deactivate-branch-menu-item.command.js';
import { MarkBranchMenuItemAvailableCommand } from '../../../application/commands/mark-branch-menu-item-available/mark-branch-menu-item-available.command.js';
import { MarkBranchMenuItemUnavailableCommand } from '../../../application/commands/mark-branch-menu-item-unavailable/mark-branch-menu-item-unavailable.command.js';
import { GetBranchMenuItemsResponseDto } from '../dto/branch-menu-item/get-branch-menu-items-response.dto.js';
import { GetBranchMenuItemsQuery } from '../../../application/queries/get-branch-menu-items/get-branch-menu-items.query.js';
import { GetBranchMenuItemsQueryDto } from '../dto/branch-menu-item/get-branch-menu-items-query.dto.js';
import { BranchMenuItemReadResponseDto } from '../dto/branch-menu-item/branch-menu-item-read-response.dto.js';
import { GetBranchMenuItemByIdQuery } from '../../../application/queries/get-branch-menu-item-by-id/get-branch-menu-item-by-id.query.js';

@ApiTags('Branch Menu Items')
@Controller(
  'organizations/:organizationId/branches/:branchId/menu/item-assignments',
)
export class BranchMenuItemsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  // ============================================================
  // GET BRANCH MENU ITEMS
  // ============================================================

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get Branch Menu Items',
    description:
      'Returns a paginated list of menu items assigned to the specified branch, with optional status, availability, and search filters.',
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
    name: 'status',
    required: false,
    enum: ['ACTIVE', 'INACTIVE'],
  })
  @ApiQuery({
    name: 'availability',
    required: false,
    enum: ['AVAILABLE', 'UNAVAILABLE'],
  })
  @ApiQuery({
    name: 'search',
    required: false,
    type: String,
    example: 'کباب',
  })
  @ApiOkResponse({
    description: 'Branch menu items retrieved successfully.',
    type: GetBranchMenuItemsResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The request parameters are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to read menu items of this branch.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async getBranchMenuItems(
    @Param() params: BranchMenuItemParamsDto,
    @Query() query: GetBranchMenuItemsQueryDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<GetBranchMenuItemsResponseDto> {
    const result = await this.queryBus.execute(
      new GetBranchMenuItemsQuery({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        branchId: params.branchId,
        ...query,
      }),
    );

    return GetBranchMenuItemsResponseDto.from(result);
  }

  // ============================================================
  // GET BRANCH MENU ITEM BY ID
  // ============================================================

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Get(':branchMenuItemId')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get Branch Menu Item By ID',
    description:
      'Returns the details of a specific menu item assignment within the specified branch.',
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
    name: 'branchMenuItemId',
    description: 'The Branch Menu Item assignment identifier.',
  })
  @ApiOkResponse({
    description: 'Branch menu item retrieved successfully.',
    type: BranchMenuItemReadResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The request parameters are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to read this branch menu item.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested branch menu item was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async getBranchMenuItemById(
    @Param() params: BranchMenuItemIdParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<BranchMenuItemReadResponseDto> {
    const result = await this.queryBus.execute(
      new GetBranchMenuItemByIdQuery({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        branchId: params.branchId,
        branchMenuItemId: params.branchMenuItemId,
      }),
    );

    return BranchMenuItemReadResponseDto.from(result);
  }

  // ============================================================
  // ASSIGN MENU ITEM TO BRANCH
  // ============================================================

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Assign a Menu Item to a Branch',
    description:
      'Assigns an existing active menu item to the specified branch after validating actor authorization, menu item ownership, and source menu item status.',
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
    type: CreateBranchMenuItemDto,
  })
  @ApiCreatedResponse({
    description: 'Menu item assigned to branch successfully.',
    type: CreateBranchMenuItemResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The request parameters or body are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to assign menu items to this branch.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested menu item was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description: 'The menu item is already assigned to this branch.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description:
      'The source menu item is not active or belongs to another branch.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async create(
    @Param() params: BranchMenuItemParamsDto,
    @Body() body: CreateBranchMenuItemDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CreateBranchMenuItemResponseDto> {
    const result = await this.commandBus.execute(
      new CreateBranchMenuItemCommand(principal.userId, {
        organizationId: params.organizationId,
        branchId: params.branchId,
        menuItemId: body.menuItemId,
        ...(body.priceOverrideInToman === undefined
          ? {}
          : { priceOverrideInToman: body.priceOverrideInToman }),
      }),
    );

    return CreateBranchMenuItemResponseDto.from(result);
  }

  // ============================================================
  // CHANGE BRANCH MENU ITEM PRICE OVERRIDE
  // ============================================================

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Patch(':branchMenuItemId/price-override')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Change Branch Menu Item Price Override',
    description:
      'Changes the branch-specific price override of an assigned menu item after validating actor authorization and branch ownership.',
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
    name: 'branchMenuItemId',
    description: 'The Branch Menu Item assignment identifier.',
  })
  @ApiBody({
    type: ChangeBranchMenuItemPriceOverrideDto,
  })
  @ApiNoContentResponse({
    description: 'Branch menu item price override changed successfully.',
  })
  @ApiProblemBadRequestResponse({
    description: 'The request parameters or body are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to change the price override of this branch menu item.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested branch menu item was not found.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'The price override violates a domain business rule.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async changePriceOverride(
    @Param() params: BranchMenuItemIdParamsDto,
    @Body() body: ChangeBranchMenuItemPriceOverrideDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<void> {
    await this.commandBus.execute(
      new ChangeBranchMenuItemPriceOverrideCommand(principal.userId, {
        organizationId: params.organizationId,
        branchId: params.branchId,
        branchMenuItemId: params.branchMenuItemId,
        priceOverrideInToman: body.priceOverrideInToman,
      }),
    );
  }

  // ============================================================
  // CLEAR BRANCH MENU ITEM PRICE OVERRIDE
  // ============================================================

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Delete(':branchMenuItemId/price-override')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Clear Branch Menu Item Price Override',
    description:
      'Clears the branch-specific price override of an assigned menu item. The effective price will fall back to the base Menu Item price.',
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
    name: 'branchMenuItemId',
    description: 'The Branch Menu Item assignment identifier.',
  })
  @ApiNoContentResponse({
    description: 'Branch menu item price override cleared successfully.',
  })
  @ApiProblemBadRequestResponse({
    description: 'The request parameters are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to clear the price override of this branch menu item.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested branch menu item was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async clearPriceOverride(
    @Param() params: BranchMenuItemIdParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<void> {
    await this.commandBus.execute(
      new ClearBranchMenuItemPriceOverrideCommand(principal.userId, {
        organizationId: params.organizationId,
        branchId: params.branchId,
        branchMenuItemId: params.branchMenuItemId,
      }),
    );
  }

  // ============================================================
  // ACTIVATE BRANCH MENU ITEM
  // ============================================================

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Patch(':branchMenuItemId/activate')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Activate a Branch Menu Item',
    description:
      'Activates an assigned menu item in the specified branch after validating actor authorization and branch ownership.',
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
    name: 'branchMenuItemId',
    description: 'The Branch Menu Item assignment identifier.',
  })
  @ApiNoContentResponse({
    description: 'Branch menu item activated successfully.',
  })
  @ApiProblemBadRequestResponse({
    description: 'The request parameters are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to activate this branch menu item.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested branch menu item was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async activate(
    @Param() params: BranchMenuItemIdParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<void> {
    await this.commandBus.execute(
      new ActivateBranchMenuItemCommand(principal.userId, {
        organizationId: params.organizationId,
        branchId: params.branchId,
        branchMenuItemId: params.branchMenuItemId,
      }),
    );
  }

  // ============================================================
  // DEACTIVATE BRANCH MENU ITEM
  // ============================================================

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Patch(':branchMenuItemId/deactivate')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Deactivate a Branch Menu Item',
    description:
      'Deactivates an assigned menu item in the specified branch after validating actor authorization and branch ownership.',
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
    name: 'branchMenuItemId',
    description: 'The Branch Menu Item assignment identifier.',
  })
  @ApiNoContentResponse({
    description: 'Branch menu item deactivated successfully.',
  })
  @ApiProblemBadRequestResponse({
    description: 'The request parameters are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to deactivate this branch menu item.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested branch menu item was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async deactivate(
    @Param() params: BranchMenuItemIdParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<void> {
    await this.commandBus.execute(
      new DeactivateBranchMenuItemCommand(principal.userId, {
        organizationId: params.organizationId,
        branchId: params.branchId,
        branchMenuItemId: params.branchMenuItemId,
      }),
    );
  }

  // ============================================================
  // MARK BRANCH MENU ITEM AS AVAILABLE
  // ============================================================

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Patch(':branchMenuItemId/available')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Mark a Branch Menu Item as Available',
    description:
      'Marks an assigned menu item as available in the specified branch after validating actor authorization and branch ownership.',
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
    name: 'branchMenuItemId',
    description: 'The Branch Menu Item assignment identifier.',
  })
  @ApiNoContentResponse({
    description: 'Branch menu item marked as available successfully.',
  })
  @ApiProblemBadRequestResponse({
    description: 'The request parameters are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to manage availability of this branch menu item.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested branch menu item was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async markAsAvailable(
    @Param() params: BranchMenuItemIdParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<void> {
    await this.commandBus.execute(
      new MarkBranchMenuItemAvailableCommand(principal.userId, {
        organizationId: params.organizationId,
        branchId: params.branchId,
        branchMenuItemId: params.branchMenuItemId,
      }),
    );
  }

  // ============================================================
  // MARK BRANCH MENU ITEM AS UNAVAILABLE
  // ============================================================

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Patch(':branchMenuItemId/unavailable')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Mark a Branch Menu Item as Unavailable',
    description:
      'Marks an assigned menu item as unavailable in the specified branch after validating actor authorization and branch ownership.',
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
    name: 'branchMenuItemId',
    description: 'The Branch Menu Item assignment identifier.',
  })
  @ApiNoContentResponse({
    description: 'Branch menu item marked as unavailable successfully.',
  })
  @ApiProblemBadRequestResponse({
    description: 'The request parameters are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to manage availability of this branch menu item.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested branch menu item was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async markAsUnavailable(
    @Param() params: BranchMenuItemIdParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<void> {
    await this.commandBus.execute(
      new MarkBranchMenuItemUnavailableCommand(principal.userId, {
        organizationId: params.organizationId,
        branchId: params.branchId,
        branchMenuItemId: params.branchMenuItemId,
      }),
    );
  }
}
