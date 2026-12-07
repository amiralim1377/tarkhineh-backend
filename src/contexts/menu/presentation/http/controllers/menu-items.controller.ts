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
import { CreateMenuItemCommand } from '../../../application/commands/create-menu-item/create-menu-item.command.js';
import { CreateMenuItemDto } from '../dto/menu-item/create-menu-item.dto.js';
import { CreateMenuItemResponseDto } from '../dto/menu-item/create-menu-item-response.dto.js';
import { UpdateMenuItemDto } from '../dto/menu-item/update-menu-item.dto.js';
import { UpdateMenuItemCommand } from '../../../application/commands/update-menu-item/update-menu-item.command.js';
import { ChangeMenuItemBasePriceCommand } from '../../../application/commands/change-menu-item-base-price/change-menu-item-base-price.command.js';
import { ChangeMenuItemBasePriceDto } from '../dto/menu-item/change-menu-item-base-price.dto.js';
import { ActivateMenuItemCommand } from '../../../application/commands/activate-menu-item/activate-menu-item.command.js';
import { ActivateMenuItemParamsDto } from '../dto/menu-item/activate-menu-item-params.dto.js';
import { ArchiveMenuItemCommand } from '../../../application/commands/archive-menu-item/archive-menu-item.command.js';
import { ArchiveMenuItemParamsDto } from '../dto/menu-item/archive-menu-item-params.dto.js';
import { RestoreMenuItemCommand } from '../../../application/commands/restore-menu-item/restore-menu-item.command.js';
import { RestoreMenuItemParamsDto } from '../dto/menu-item/restore-menu-item-params.dto.js';
import { GetMenuItemByIdQuery } from '../../../application/queries/get-menu-item-by-id/get-menu-item-by-id.query.js';
import { GetMenuItemByIdParamsDto } from '../dto/menu-item/get-menu-item-by-id-params.dto.js';
import { GetMenuItemByIdResponseDto } from '../dto/menu-item/get-menu-item-by-id-response.dto.js';
import { GetMenuItemsResponseDto } from '../dto/menu-item/get-menu-items-response.dto.js';
import { GetMenuItemsQueryDto } from '../dto/menu-item/get-menu-items-query.dto.js';
import { GetMenuItemsQuery } from '../../../application/queries/get-menu-items/get-menu-items.query.js';
import { MENU_ITEM_STATUS } from '../../../domain/types/menu-item-status.js';

@ApiTags('Menu Items')
@Controller('organizations/:organizationId')
export class MenuItemsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  // ============================================================
  // GET MENU ITEMS
  // ============================================================

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Get('menu/items')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get Menu Items',
    description:
      'Retrieves a paginated list of menu items after validating the actor authorization and requested ownership scope.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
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
    name: 'ownerBranchId',
    required: false,
    type: String,
    description:
      'Branch UUID, or the literal "null" to retrieve organization-owned menu items only.',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: Object.values(MENU_ITEM_STATUS),
  })
  @ApiQuery({
    name: 'search',
    required: false,
    type: String,
    description: 'Search in Persian and English menu item names.',
  })
  @ApiOkResponse({
    description: 'Menu items retrieved successfully.',
    type: GetMenuItemsResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The query parameters are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to view the requested menu items.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async getAll(
    @Param('organizationId') organizationId: string,
    @Query() query: GetMenuItemsQueryDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<GetMenuItemsResponseDto> {
    const result = await this.queryBus.execute(
      new GetMenuItemsQuery({
        actorUserId: principal.userId,
        organizationId,
        ...(query.ownerBranchId === undefined
          ? {}
          : { ownerBranchId: query.ownerBranchId }),
        ...(query.status === undefined ? {} : { status: query.status }),
        ...(query.search === undefined ? {} : { search: query.search }),
        page: query.page,
        pageSize: query.pageSize,
      }),
    );

    return GetMenuItemsResponseDto.from(result);
  }

  // ============================================================
  // GET MENU ITEM BY ID
  // ============================================================

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Get('menu/items/:menuItemId')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get Menu Item By ID',
    description:
      'Retrieves a menu item by its identifier after validating the actor authorization and menu item ownership.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'menuItemId',
    description: 'The Menu Item identifier.',
  })
  @ApiOkResponse({
    description: 'Menu item retrieved successfully.',
    type: GetMenuItemByIdResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The request parameters are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to view this menu item.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested menu item was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async getById(
    @Param() params: GetMenuItemByIdParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<GetMenuItemByIdResponseDto> {
    const result = await this.queryBus.execute(
      new GetMenuItemByIdQuery({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        menuItemId: params.menuItemId,
      }),
    );

    return GetMenuItemByIdResponseDto.from(result);
  }

  // CREATE ORGANIZATION MENU ITEM
  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post('menu/items')
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Create an Organization Menu Item',
    description:
      'Creates a menu item owned by the specified Organization after validating the actor authorization.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiBody({
    type: CreateMenuItemDto,
  })
  @ApiCreatedResponse({
    description: 'Menu item created successfully.',
    type: CreateMenuItemResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The request body is invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to create a menu item in this Organization.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'The menu item data violates a domain business rule.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async createOrganizationMenuItem(
    @Param('organizationId') organizationId: string,
    @Body() body: CreateMenuItemDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CreateMenuItemResponseDto> {
    const result = await this.commandBus.execute(
      new CreateMenuItemCommand(principal.userId, {
        ...body,
        organizationId,
        ownerBranchId: null,
      }),
    );

    return CreateMenuItemResponseDto.from(result);
  }

  // CREATE BRANCH MENU ITEM

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post('branches/:branchId/menu/items')
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Create a Branch Menu Item',
    description:
      'Creates a menu item owned by the specified Branch after validating the actor authorization.',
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
    type: CreateMenuItemDto,
  })
  @ApiCreatedResponse({
    description: 'Branch menu item created successfully.',
    type: CreateMenuItemResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The request body is invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to create a menu item in this Branch.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'The menu item data violates a domain business rule.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async createBranchMenuItem(
    @Param('organizationId') organizationId: string,
    @Param('branchId') branchId: string,
    @Body() body: CreateMenuItemDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CreateMenuItemResponseDto> {
    const result = await this.commandBus.execute(
      new CreateMenuItemCommand(principal.userId, {
        ...body,
        organizationId,
        ownerBranchId: branchId,
      }),
    );

    return CreateMenuItemResponseDto.from(result);
  }

  // ============================================================
  // UPDATE MENU ITEM
  // ============================================================

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Patch('menu/items/:menuItemId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Update a Menu Item',
    description:
      'Updates an existing menu item after validating the actor authorization and menu item ownership.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'menuItemId',
    description: 'The Menu Item identifier.',
  })
  @ApiBody({
    type: UpdateMenuItemDto,
  })
  @ApiNoContentResponse({
    description: 'Menu item updated successfully.',
  })
  @ApiProblemBadRequestResponse({
    description: 'The request body is invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to update this menu item.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested menu item was not found.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'The menu item data violates a domain business rule.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async updateMenuItem(
    @Param('organizationId') organizationId: string,
    @Param('menuItemId') menuItemId: string,
    @Body() body: UpdateMenuItemDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<void> {
    await this.commandBus.execute(
      new UpdateMenuItemCommand(principal.userId, {
        organizationId,
        menuItemId,
        ...(body.nameFa === undefined ? {} : { nameFa: body.nameFa }),
        ...(body.nameEn === undefined ? {} : { nameEn: body.nameEn }),
        ...(body.descriptionFa === undefined
          ? {}
          : { descriptionFa: body.descriptionFa }),
        ...(body.descriptionEn === undefined
          ? {}
          : { descriptionEn: body.descriptionEn }),
        ...(body.imageId === undefined ? {} : { imageId: body.imageId }),
      }),
    );
  }

  // ============================================================
  // CHANGE MENU ITEM BASE PRICE
  // ============================================================

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Patch('menu/items/:menuItemId/base-price')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Change Menu Item Base Price',
    description:
      'Changes the base price of an existing menu item after validating the actor authorization and menu item ownership.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'menuItemId',
    description: 'The Menu Item identifier.',
  })
  @ApiBody({
    type: ChangeMenuItemBasePriceDto,
  })
  @ApiNoContentResponse({
    description: 'Menu item base price changed successfully.',
  })
  @ApiProblemBadRequestResponse({
    description: 'The request body is invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to change this menu item base price.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested menu item was not found.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'The menu item base price violates a domain business rule.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async changeBasePrice(
    @Param('organizationId') organizationId: string,
    @Param('menuItemId') menuItemId: string,
    @Body() body: ChangeMenuItemBasePriceDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<void> {
    await this.commandBus.execute(
      new ChangeMenuItemBasePriceCommand(principal.userId, {
        organizationId,
        menuItemId,
        basePriceInToman: body.basePriceInToman,
      }),
    );
  }

  // ============================================================
  // ACTIVATE MENU ITEM
  // ============================================================

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Patch('menu/items/:menuItemId/activate')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Activate a Menu Item',
    description:
      'Activates an existing menu item after validating the actor authorization and menu item ownership.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'menuItemId',
    description: 'The Menu Item identifier.',
  })
  @ApiNoContentResponse({
    description: 'Menu item activated successfully.',
  })
  @ApiProblemBadRequestResponse({
    description: 'The request parameters are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to activate this menu item.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested menu item was not found.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description:
      'The menu item cannot be activated due to a domain business rule.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async activate(
    @Param() params: ActivateMenuItemParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<void> {
    await this.commandBus.execute(
      new ActivateMenuItemCommand(principal.userId, {
        organizationId: params.organizationId,
        menuItemId: params.menuItemId,
      }),
    );
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Patch('menu/items/:menuItemId/archive')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Archive a menu item',
    description:
      'Archives a menu item owned by the organization or a specific branch.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'menuItemId',
    description: 'The Menu Item identifier.',
  })
  @ApiNoContentResponse({
    description: 'Menu item archived successfully.',
  })
  @ApiProblemBadRequestResponse()
  @ApiProblemUnauthorizedResponse()
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'The actor is not allowed to archive this menu item.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested menu item was not found.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'The menu item cannot be archived.',
  })
  @ApiProblemServiceUnavailableResponse()
  async archive(
    @Param() params: ArchiveMenuItemParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<void> {
    await this.commandBus.execute(
      new ArchiveMenuItemCommand(principal.userId, {
        organizationId: params.organizationId,
        menuItemId: params.menuItemId,
      }),
    );
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Patch('menu/items/:menuItemId/restore')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Restore a menu item',
    description:
      'Restores an archived menu item owned by the organization or a specific branch.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'menuItemId',
    description: 'The Menu Item identifier.',
  })
  @ApiNoContentResponse({
    description: 'Menu item restored successfully.',
  })
  @ApiProblemBadRequestResponse()
  @ApiProblemUnauthorizedResponse()
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'The actor is not allowed to restore this menu item.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested menu item was not found.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'The menu item cannot be restored.',
  })
  @ApiProblemServiceUnavailableResponse()
  async restore(
    @Param() params: RestoreMenuItemParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<void> {
    await this.commandBus.execute(
      new RestoreMenuItemCommand(principal.userId, {
        organizationId: params.organizationId,
        menuItemId: params.menuItemId,
      }),
    );
  }
}
