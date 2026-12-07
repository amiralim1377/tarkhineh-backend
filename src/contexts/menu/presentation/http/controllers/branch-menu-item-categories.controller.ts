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
import { CreateBranchMenuItemCategoryCommand } from '../../../application/commands/create-branch-menu-item-category/create-branch-menu-item-category.command.js';
import { CreateBranchMenuItemCategoryDto } from '../dto/branch-menu-item-category/create-branch-menu-item-category.dto.js';
import { CreateBranchMenuItemCategoryResponseDto } from '../dto/branch-menu-item-category/create-branch-menu-item-category-response.dto.js';
import { BranchMenuItemParamsDto } from '../dto/branch-menu-item/branch-menu-item-params.dto.js';

@ApiTags('Branch Menu Item Categories')
@Controller(
  'organizations/:organizationId/branches/:branchId/menu/item-category-assignments',
)
export class BranchMenuItemCategoriesController {
  constructor(private readonly commandBus: CommandBus) {}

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
}
