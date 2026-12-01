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
import { CreateMenuCategoryCommand } from '../../../application/commands/create-menu-category/create-menu-category.command.js';
import { CreateMenuCategoryDto } from '../dto/create-menu-category.dto.js';
import { CreateMenuCategoryResponseDto } from '../dto/create-menu-category-response.dto.js';
import {
  ApiProblemBadRequestResponse,
  ApiProblemResponse,
  ApiProblemServiceUnavailableResponse,
  ApiProblemUnauthorizedResponse,
} from '../../../../../shared/presentation/http/api-problem-response.decorator.js';

@ApiTags('Menu')
@Controller('organizations/:organizationId')
export class MenuCategoriesController {
  constructor(private readonly commandBus: CommandBus) {}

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
}
