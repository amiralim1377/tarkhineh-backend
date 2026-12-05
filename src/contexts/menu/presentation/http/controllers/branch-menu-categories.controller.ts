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
import { CreateBranchMenuCategoryCommand } from '../../../application/commands/create-branch-menu-category/create-branch-menu-category.command.js';
import { BranchMenuCategoryParamsDto } from '../dto/branch-menu-category-params.dto.js';
import { CreateBranchMenuCategoryDto } from '../dto/create-branch-menu-category.dto.js';
import { CreateBranchMenuCategoryResponseDto } from '../dto/create-branch-menu-category-response.dto.js';

@ApiTags('Branch Menu Categories')
@Controller(
  'organizations/:organizationId/branches/:branchId/menu/category-assignments',
)
export class BranchMenuCategoriesController {
  constructor(private readonly commandBus: CommandBus) {}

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
    description: 'The menu category is already assigned to this branch.',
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
}
