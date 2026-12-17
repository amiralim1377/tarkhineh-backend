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
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { PaginatedResult } from '../../../../../shared/application/pagination/contracts/pagination.contract.js';
import type { AuthenticatedPrincipal } from '../../../../identity-access/presentation/http/auth/contracts/authentication-strategy.js';
import { AuthType } from '../../../../identity-access/presentation/http/auth/contracts/auth-type.enum.js';
import { Auth } from '../../../../identity-access/presentation/http/auth/decorators/auth.decorator.js';
import { CurrentUser } from '../../../../identity-access/presentation/http/auth/decorators/current-user.decorator.js';
import { ArchivePromotionCommand } from '../../../application/commands/archive-promotion/archive-promotion.command.js';
import { CreatePromotionCommand } from '../../../application/commands/create-promotion/create-promotion.command.js';
import { EnablePromotionCommand } from '../../../application/commands/enable-promotion/enable-promotion.command.js';
import { PausePromotionCommand } from '../../../application/commands/pause-promotion/pause-promotion.command.js';
import { UpdatePromotionCommand } from '../../../application/commands/update-promotion/update-promotion.command.js';
import { GetPromotionByIdQuery } from '../../../application/queries/get-promotion-by-id/get-promotion-by-id.query.js';
import { ListPromotionsQuery } from '../../../application/queries/list-promotions/list-promotions.query.js';
import type { PromotionReadModel } from '../../../application/read-models/promotion.read-model.js';
import { EXECUTION_SCOPE_TYPE } from '../../../domain/types/execution-scope-type.type.js';
import { PROMOTION_OWNER_TYPE } from '../../../domain/types/owner-type.type.js';
import {
  BranchScopeParamsDto,
  OrganizationParamsDto,
  PromotionParamsDto,
} from '../dto/promotion-params.dto.js';
import {
  CreateBranchPromotionDto,
  CreateOrganizationPromotionDto,
  ListBranchPromotionsQueryDto,
  ListPromotionsQueryDto,
  UpdatePromotionDto,
} from '../dto/promotion-request.dto.js';
import {
  ListPromotionsResponseDto,
  PromotionResponseDto,
} from '../dto/promotion-response.dto.js';

@ApiTags('Promotions')
@Controller('organizations/:organizationId')
export class PromotionsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post('promotions')
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create Organization Promotion' })
  @ApiBody({ type: CreateOrganizationPromotionDto })
  @ApiCreatedResponse({ type: PromotionResponseDto })
  async createOrganizationPromotion(
    @Param() params: OrganizationParamsDto,
    @Body() body: CreateOrganizationPromotionDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<PromotionResponseDto> {
    const promotion: PromotionReadModel = await this.commandBus.execute(
      new CreatePromotionCommand({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
        ownerBranchId: null,
        campaignId: body.campaignId,
        name: body.name,
        description: body.description,
        scopeType: body.scopeType,
        selectedBranchIds: body.selectedBranchIds,
        startsAt: new Date(body.startsAt),
        endsAt: new Date(body.endsAt),
        status: body.status,
        activationMode: body.activationMode,
        targetType: body.targetType,
        targetReferences: body.targetReferences,
        effectType: body.effectType,
        percentageBps: body.percentageBps,
        fixedAmountInToman: body.fixedAmountInToman,
        applicationBasis: body.applicationBasis,
        maxDiscountAmountInToman: body.maxDiscountAmountInToman,
        minOrderSubtotalInToman: body.minOrderSubtotalInToman,
        minEligibleQuantity: body.minEligibleQuantity,
        allowedFulfillmentTypes: body.allowedFulfillmentTypes,
        priority: body.priority,
        stackingMode: body.stackingMode,
        exclusivityGroup: body.exclusivityGroup,
        maxTotalApplications: body.maxTotalApplications,
        maxApplicationsPerCustomer: body.maxApplicationsPerCustomer,
      }),
    );

    return PromotionResponseDto.from(promotion);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post('branches/:branchId/promotions')
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create Branch Promotion' })
  @ApiBody({ type: CreateBranchPromotionDto })
  @ApiCreatedResponse({ type: PromotionResponseDto })
  async createBranchPromotion(
    @Param() params: BranchScopeParamsDto,
    @Body() body: CreateBranchPromotionDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<PromotionResponseDto> {
    const promotion: PromotionReadModel = await this.commandBus.execute(
      new CreatePromotionCommand({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        ownerType: PROMOTION_OWNER_TYPE.BRANCH,
        ownerBranchId: params.branchId,
        campaignId: body.campaignId,
        name: body.name,
        description: body.description,
        scopeType: EXECUTION_SCOPE_TYPE.SELECTED_BRANCHES,
        selectedBranchIds: [params.branchId],
        startsAt: new Date(body.startsAt),
        endsAt: new Date(body.endsAt),
        status: body.status,
        activationMode: body.activationMode,
        targetType: body.targetType,
        targetReferences: body.targetReferences,
        effectType: body.effectType,
        percentageBps: body.percentageBps,
        fixedAmountInToman: body.fixedAmountInToman,
        applicationBasis: body.applicationBasis,
        maxDiscountAmountInToman: body.maxDiscountAmountInToman,
        minOrderSubtotalInToman: body.minOrderSubtotalInToman,
        minEligibleQuantity: body.minEligibleQuantity,
        allowedFulfillmentTypes: body.allowedFulfillmentTypes,
        priority: body.priority,
        stackingMode: body.stackingMode,
        exclusivityGroup: body.exclusivityGroup,
        maxTotalApplications: body.maxTotalApplications,
        maxApplicationsPerCustomer: body.maxApplicationsPerCustomer,
      }),
    );

    return PromotionResponseDto.from(promotion);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Get('promotions')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List Organization Promotions' })
  @ApiOkResponse({ type: ListPromotionsResponseDto })
  async listOrganizationPromotions(
    @Param() params: OrganizationParamsDto,
    @Query() query: ListPromotionsQueryDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<ListPromotionsResponseDto> {
    const result: PaginatedResult<PromotionReadModel> =
      await this.queryBus.execute(
        new ListPromotionsQuery({
          actorUserId: principal.userId,
          organizationId: params.organizationId,
          ownerType: query.ownerType,
          ownerBranchId: query.ownerBranchId,
          campaignId: query.campaignId,
          status: query.status,
          activationMode: query.activationMode,
          targetType: query.targetType,
          search: query.search,
          page: query.page,
          pageSize: query.pageSize,
        }),
      );

    return ListPromotionsResponseDto.from(result);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Get('branches/:branchId/promotions')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List Branch Promotions' })
  @ApiOkResponse({ type: ListPromotionsResponseDto })
  async listBranchPromotions(
    @Param() params: BranchScopeParamsDto,
    @Query() query: ListBranchPromotionsQueryDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<ListPromotionsResponseDto> {
    const result: PaginatedResult<PromotionReadModel> =
      await this.queryBus.execute(
        new ListPromotionsQuery({
          actorUserId: principal.userId,
          organizationId: params.organizationId,
          ownerType: PROMOTION_OWNER_TYPE.BRANCH,
          ownerBranchId: params.branchId,
          campaignId: query.campaignId,
          status: query.status,
          activationMode: query.activationMode,
          targetType: query.targetType,
          search: query.search,
          page: query.page,
          pageSize: query.pageSize,
        }),
      );

    return ListPromotionsResponseDto.from(result);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Get('promotions/:promotionId')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get Promotion by ID' })
  @ApiOkResponse({ type: PromotionResponseDto })
  async getPromotionById(
    @Param() params: PromotionParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<PromotionResponseDto> {
    const promotion: PromotionReadModel = await this.queryBus.execute(
      new GetPromotionByIdQuery({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        promotionId: params.promotionId,
      }),
    );

    return PromotionResponseDto.from(promotion);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Patch('promotions/:promotionId')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update Promotion' })
  @ApiBody({ type: UpdatePromotionDto })
  @ApiOkResponse({ type: PromotionResponseDto })
  async updatePromotion(
    @Param() params: PromotionParamsDto,
    @Body() body: UpdatePromotionDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<PromotionResponseDto> {
    const promotion: PromotionReadModel = await this.commandBus.execute(
      new UpdatePromotionCommand({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        promotionId: params.promotionId,
        name: body.name,
        description: body.description,
        scopeType: body.scopeType,
        selectedBranchIds: body.selectedBranchIds,
        startsAt:
          body.startsAt !== undefined ? new Date(body.startsAt) : undefined,
        endsAt: body.endsAt !== undefined ? new Date(body.endsAt) : undefined,
        activationMode: body.activationMode,
        targetType: body.targetType,
        targetReferences: body.targetReferences,
        effectType: body.effectType,
        percentageBps: body.percentageBps,
        fixedAmountInToman: body.fixedAmountInToman,
        applicationBasis: body.applicationBasis,
        maxDiscountAmountInToman: body.maxDiscountAmountInToman,
        minOrderSubtotalInToman: body.minOrderSubtotalInToman,
        minEligibleQuantity: body.minEligibleQuantity,
        allowedFulfillmentTypes: body.allowedFulfillmentTypes,
        priority: body.priority,
        stackingMode: body.stackingMode,
        exclusivityGroup: body.exclusivityGroup,
        maxTotalApplications: body.maxTotalApplications,
        maxApplicationsPerCustomer: body.maxApplicationsPerCustomer,
      }),
    );

    return PromotionResponseDto.from(promotion);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post('promotions/:promotionId/enable')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Enable Promotion' })
  @ApiOkResponse({ type: PromotionResponseDto })
  async enablePromotion(
    @Param() params: PromotionParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<PromotionResponseDto> {
    const promotion: PromotionReadModel = await this.commandBus.execute(
      new EnablePromotionCommand({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        promotionId: params.promotionId,
      }),
    );

    return PromotionResponseDto.from(promotion);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post('promotions/:promotionId/pause')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Pause Promotion' })
  @ApiOkResponse({ type: PromotionResponseDto })
  async pausePromotion(
    @Param() params: PromotionParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<PromotionResponseDto> {
    const promotion: PromotionReadModel = await this.commandBus.execute(
      new PausePromotionCommand({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        promotionId: params.promotionId,
      }),
    );

    return PromotionResponseDto.from(promotion);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post('promotions/:promotionId/archive')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Archive Promotion' })
  @ApiOkResponse({ type: PromotionResponseDto })
  async archivePromotion(
    @Param() params: PromotionParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<PromotionResponseDto> {
    const promotion: PromotionReadModel = await this.commandBus.execute(
      new ArchivePromotionCommand({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        promotionId: params.promotionId,
      }),
    );

    return PromotionResponseDto.from(promotion);
  }
}
