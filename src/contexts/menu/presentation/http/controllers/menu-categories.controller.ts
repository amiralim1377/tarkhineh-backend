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
import { CreateMenuCategoryCommand } from '../../../application/commands/create-menu-category/create-menu-category.command.js';
import { CreateMenuCategoryDto } from '../dto/menu-category/create-menu-category.dto.js';
import { CreateMenuCategoryResponseDto } from '../dto/menu-category/create-menu-category-response.dto.js';
import {
  ApiProblemBadRequestResponse,
  ApiProblemResponse,
  ApiProblemServiceUnavailableResponse,
  ApiProblemUnauthorizedResponse,
} from '../../../../../shared/presentation/http/api-problem-response.decorator.js';
import { UpdateMenuCategoryCommand } from '../../../application/commands/update-menu-category/update-menu-category.command.js';
import { UpdateMenuCategoryDto } from '../dto/menu-category/update-menu-category.dto.js';
import { ActivateMenuCategoryParamsDto } from '../dto/menu-category/activate-menu-category-params.dto.js';
import { ActivateMenuCategoryCommand } from '../../../application/commands/activate-menu-category/activate-menu-category.command.js';
import { DeactivateMenuCategoryParamsDto } from '../dto/menu-category/deactivate-menu-category-params.dto.js';
import { DeactivateMenuCategoryCommand } from '../../../application/commands/deactivate-menu-category/deactivate-menu-category.command.js';
import { ArchiveMenuCategoryParamsDto } from '../dto/menu-category/archive-menu-category-params.dto.js';
import { ArchiveMenuCategoryCommand } from '../../../application/commands/archive-menu-category/archive-menu-category.command.js';
import { RestoreMenuCategoryParamsDto } from '../dto/menu-category/restore-menu-category-params.dto.js';
import { RestoreMenuCategoryCommand } from '../../../application/commands/restore-menu-category/restore-menu-category.command.js';
import { GetMenuCategoryByIdResponseDto } from '../dto/menu-category/get-menu-category-by-id-response.dto.js';
import { GetMenuCategoryByIdParamsDto } from '../dto/menu-category/get-menu-category-by-id-params.dto.js';
import { GetMenuCategoryByIdQuery } from '../../../application/queries/get-menu-category-by-id/get-menu-category-by-id.query.js';
import { GetMenuCategoriesQueryDto } from '../dto/menu-category/get-menu-categories-query.dto.js';
import { GetMenuCategoriesResponseDto } from '../dto/menu-category/get-menu-categories-response.dto.js';
import { GetMenuCategoriesQuery } from '../../../application/queries/get-menu-categories/get-menu-categories.query.js';
import { MENU_CATEGORY_STATUS } from '../../../domain/types/menu-category-status.js';

@ApiTags('Menu Categories')
@Controller('organizations/:organizationId')
export class MenuCategoriesController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Get('menu/categories')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get Menu Categories',
    description:
      'Retrieves a paginated list of menu categories after validating the actor authorization and requested ownership scope.',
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
      'Branch UUID, or the literal "null" to retrieve organization-owned categories only.',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: Object.values(MENU_CATEGORY_STATUS),
  })
  @ApiQuery({
    name: 'search',
    required: false,
    type: String,
    description: 'Search in Persian and English category names.',
  })
  @ApiOkResponse({
    description: 'Menu categories retrieved successfully.',
    type: GetMenuCategoriesResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The query parameters are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to view the requested menu categories.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async getAll(
    @Param('organizationId') organizationId: string,
    @Query() query: GetMenuCategoriesQueryDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<GetMenuCategoriesResponseDto> {
    const result = await this.queryBus.execute(
      new GetMenuCategoriesQuery({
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

    return GetMenuCategoriesResponseDto.from(result);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Get('menu/categories/:menuCategoryId')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get Menu Category By ID',
    description:
      'Retrieves a menu category by its identifier after validating the actor authorization and category ownership.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'menuCategoryId',
    description: 'The Menu Category identifier.',
  })
  @ApiOkResponse({
    description: 'Menu category retrieved successfully.',
    type: GetMenuCategoryByIdResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The request parameters are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to view this menu category.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested menu category was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async getById(
    @Param() params: GetMenuCategoryByIdParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<GetMenuCategoryByIdResponseDto> {
    const result = await this.queryBus.execute(
      new GetMenuCategoryByIdQuery({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        menuCategoryId: params.menuCategoryId,
      }),
    );

    return GetMenuCategoryByIdResponseDto.from(result);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post('menu/categories')
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Create an Organization Menu Category',
    description:
      'Creates a menu category owned by the specified Organization after validating the actor authorization.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiBody({
    type: CreateMenuCategoryDto,
  })
  @ApiCreatedResponse({
    description: 'Menu category created successfully.',
    type: CreateMenuCategoryResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The request body is invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to create a menu category.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'The menu category data violates a domain business rule.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async createOrganizationCategory(
    @Param('organizationId') organizationId: string,
    @Body() body: CreateMenuCategoryDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CreateMenuCategoryResponseDto> {
    const result = await this.commandBus.execute(
      new CreateMenuCategoryCommand(principal.userId, {
        organizationId,
        ownerBranchId: null,
        ...body,
      }),
    );

    return CreateMenuCategoryResponseDto.from(result);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post('branches/:branchId/menu/categories')
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Create a Branch Menu Category',
    description:
      'Creates a menu category owned by the specified Branch after validating the actor authorization.',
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
    type: CreateMenuCategoryDto,
  })
  @ApiCreatedResponse({
    description: 'Branch menu category created successfully.',
    type: CreateMenuCategoryResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The request body is invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to create a menu category in this Branch.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'The menu category data violates a domain business rule.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async createBranchCategory(
    @Param('organizationId') organizationId: string,
    @Param('branchId') branchId: string,
    @Body() body: CreateMenuCategoryDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CreateMenuCategoryResponseDto> {
    const result = await this.commandBus.execute(
      new CreateMenuCategoryCommand(principal.userId, {
        organizationId,
        ownerBranchId: branchId,
        ...body,
      }),
    );

    return CreateMenuCategoryResponseDto.from(result);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Patch('menu/categories/:menuCategoryId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Update a Menu Category',
    description:
      'Updates an existing menu category after validating the actor authorization and category ownership.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'menuCategoryId',
    description: 'The Menu Category identifier.',
  })
  @ApiBody({
    type: UpdateMenuCategoryDto,
  })
  @ApiNoContentResponse({
    description: 'Menu category updated successfully.',
  })
  @ApiProblemBadRequestResponse({
    description: 'The request body is invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to update this menu category.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested menu category was not found.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'The menu category data violates a domain business rule.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async updateMenuCategory(
    @Param('organizationId') organizationId: string,
    @Param('menuCategoryId') menuCategoryId: string,
    @Body() body: UpdateMenuCategoryDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<void> {
    await this.commandBus.execute(
      new UpdateMenuCategoryCommand(principal.userId, {
        organizationId,
        menuCategoryId,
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

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Patch('menu/categories/:menuCategoryId/activate')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Activate a Menu Category',
    description:
      'Activates an existing menu category after validating the actor authorization and category ownership.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'menuCategoryId',
    description: 'The Menu Category identifier.',
  })
  @ApiNoContentResponse({
    description: 'Menu category activated successfully.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to manage this menu category status.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested menu category was not found.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description:
      'The menu category cannot be activated due to a domain business rule.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async activate(
    @Param() params: ActivateMenuCategoryParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<void> {
    await this.commandBus.execute(
      new ActivateMenuCategoryCommand(principal.userId, {
        organizationId: params.organizationId,
        menuCategoryId: params.menuCategoryId,
      }),
    );
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Patch('menu/categories/:menuCategoryId/deactivate')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Deactivate a Menu Category',
    description:
      'Deactivates an existing menu category after validating the actor authorization and category ownership.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'menuCategoryId',
    description: 'The Menu Category identifier.',
  })
  @ApiNoContentResponse({
    description: 'Menu category deactivated successfully.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to manage this menu category status.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested menu category was not found.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description:
      'The menu category cannot be deactivated due to a domain business rule.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async deactivate(
    @Param() params: DeactivateMenuCategoryParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<void> {
    await this.commandBus.execute(
      new DeactivateMenuCategoryCommand(principal.userId, {
        organizationId: params.organizationId,
        menuCategoryId: params.menuCategoryId,
      }),
    );
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Patch('menu/categories/:menuCategoryId/archive')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Archive a Menu Category',
    description:
      'Archives an existing menu category after validating the actor authorization and category ownership.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'menuCategoryId',
    description: 'The Menu Category identifier.',
  })
  @ApiNoContentResponse({
    description: 'Menu category archived successfully.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to archive this menu category.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested menu category was not found.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description:
      'The menu category cannot be archived due to a domain business rule.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async archive(
    @Param() params: ArchiveMenuCategoryParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<void> {
    await this.commandBus.execute(
      new ArchiveMenuCategoryCommand(principal.userId, {
        organizationId: params.organizationId,
        menuCategoryId: params.menuCategoryId,
      }),
    );
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Patch('menu/categories/:menuCategoryId/restore')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Restore a Menu Category',
    description:
      'Restores an archived menu category after validating the actor authorization and category ownership.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'menuCategoryId',
    description: 'The Menu Category identifier.',
  })
  @ApiNoContentResponse({
    description: 'Menu category restored successfully.',
  })
  @ApiProblemBadRequestResponse({
    description: 'The request parameters are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The authenticated actor is not authorized to restore this menu category.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested menu category was not found.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description:
      'The menu category cannot be restored due to a domain business rule.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async restore(
    @Param() params: RestoreMenuCategoryParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<void> {
    await this.commandBus.execute(
      new RestoreMenuCategoryCommand(principal.userId, {
        organizationId: params.organizationId,
        menuCategoryId: params.menuCategoryId,
      }),
    );
  }
}
