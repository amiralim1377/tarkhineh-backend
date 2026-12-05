import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiOperation,
  ApiParam,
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
import { CreateMenuItemDto } from '../dto/create-menu-item.dto.js';
import { CreateMenuItemResponseDto } from '../dto/create-menu-item-response.dto.js';

@ApiTags('Menu Items')
@Controller('organizations/:organizationId')
export class MenuItemsController {
  constructor(private readonly commandBus: CommandBus) {}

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

  // ============================================================
  // CREATE BRANCH MENU ITEM
  // ============================================================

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
}
