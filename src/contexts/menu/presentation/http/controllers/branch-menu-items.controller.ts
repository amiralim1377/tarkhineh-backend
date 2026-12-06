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
import { CreateBranchMenuItemCommand } from '../../../application/commands/create-branch-menu-item/create-branch-menu-item.command.js';
import { CreateBranchMenuItemDto } from '../dto/create-branch-menu-item.dto.js';
import { CreateBranchMenuItemResponseDto } from '../dto/create-branch-menu-item-response.dto.js';
import { BranchMenuItemParamsDto } from '../dto/branch-menu-item-params.dto.js';

@ApiTags('Branch Menu Items')
@Controller(
  'organizations/:organizationId/branches/:branchId/menu/item-assignments',
)
export class BranchMenuItemsController {
  constructor(private readonly commandBus: CommandBus) {}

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
}
