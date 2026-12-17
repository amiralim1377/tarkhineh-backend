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
import {
  ApiProblemBadRequestResponse,
  ApiProblemResponse,
  ApiProblemServiceUnavailableResponse,
  ApiProblemUnauthorizedResponse,
} from '../../../../../shared/presentation/http/api-problem-response.decorator.js';
import type { AuthenticatedPrincipal } from '../../../../identity-access/presentation/http/auth/contracts/authentication-strategy.js';
import { AuthType } from '../../../../identity-access/presentation/http/auth/contracts/auth-type.enum.js';
import { Auth } from '../../../../identity-access/presentation/http/auth/decorators/auth.decorator.js';
import { CurrentUser } from '../../../../identity-access/presentation/http/auth/decorators/current-user.decorator.js';
import { ArchiveCampaignCommand } from '../../../application/commands/archive-campaign/archive-campaign.command.js';
import {
  AttachPromotionToCampaignCommand,
  type AttachPromotionToCampaignResult,
} from '../../../application/commands/attach-promotion-to-campaign/attach-promotion-to-campaign.command.js';
import { CreateCampaignCommand } from '../../../application/commands/create-campaign/create-campaign.command.js';
import {
  DetachPromotionFromCampaignCommand,
  type DetachPromotionFromCampaignResult,
} from '../../../application/commands/detach-promotion-from-campaign/detach-promotion-from-campaign.command.js';
import { EnableCampaignCommand } from '../../../application/commands/enable-campaign/enable-campaign.command.js';
import { PauseCampaignCommand } from '../../../application/commands/pause-campaign/pause-campaign.command.js';
import { UpdateCampaignCommand } from '../../../application/commands/update-campaign/update-campaign.command.js';
import { GetCampaignByIdQuery } from '../../../application/queries/get-campaign-by-id/get-campaign-by-id.query.js';
import { ListCampaignPromotionsQuery } from '../../../application/queries/list-campaign-promotions/list-campaign-promotions.query.js';
import { ListCampaignsQuery } from '../../../application/queries/list-campaigns/list-campaigns.query.js';
import type { CampaignReadModel } from '../../../application/read-models/campaign.read-model.js';
import type { PromotionReadModel } from '../../../application/read-models/promotion.read-model.js';
import { EXECUTION_SCOPE_TYPE } from '../../../domain/types/execution-scope-type.type.js';
import { PROMOTION_OWNER_TYPE } from '../../../domain/types/owner-type.type.js';
import {
  CreateBranchCampaignDto,
  CreateOrganizationCampaignDto,
  ListBranchCampaignsQueryDto,
  ListCampaignsQueryDto,
  UpdateCampaignDto,
} from '../dto/campaign-request.dto.js';
import {
  CampaignPromotionMembershipResponseDto,
  CampaignResponseDto,
  ListCampaignsResponseDto,
} from '../dto/campaign-response.dto.js';
import {
  BranchScopeParamsDto,
  CampaignParamsDto,
  CampaignPromotionParamsDto,
  OrganizationParamsDto,
} from '../dto/promotion-params.dto.js';
import { PromotionResponseDto } from '../dto/promotion-response.dto.js';

@ApiTags('Promotion Campaigns')
@Controller('organizations/:organizationId')
export class CampaignsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post('promotions/campaigns')
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create Organization Campaign' })
  @ApiBody({ type: CreateOrganizationCampaignDto })
  @ApiCreatedResponse({ type: CampaignResponseDto })
  @ApiProblemBadRequestResponse({ description: 'Invalid request payload.' })
  @ApiProblemUnauthorizedResponse({ description: 'Authentication required.' })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'Actor lacks organization campaign management permission.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'Organization or selected branch not found.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'Campaign domain validation failed.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'Service unavailable.',
  })
  async createOrganizationCampaign(
    @Param() params: OrganizationParamsDto,
    @Body() body: CreateOrganizationCampaignDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CampaignResponseDto> {
    const campaign: CampaignReadModel = await this.commandBus.execute(
      new CreateCampaignCommand({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
        ownerBranchId: null,
        name: body.name,
        description: body.description,
        scopeType: body.scopeType,
        selectedBranchIds: body.selectedBranchIds,
        startsAt: new Date(body.startsAt),
        endsAt: new Date(body.endsAt),
        status: body.status,
      }),
    );

    return CampaignResponseDto.from(campaign);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post('branches/:branchId/promotions/campaigns')
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create Branch Campaign' })
  @ApiBody({ type: CreateBranchCampaignDto })
  @ApiCreatedResponse({ type: CampaignResponseDto })
  @ApiProblemBadRequestResponse({ description: 'Invalid request payload.' })
  @ApiProblemUnauthorizedResponse({ description: 'Authentication required.' })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'Actor lacks branch campaign management permission.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'Organization or branch not found.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'Campaign domain validation failed.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'Service unavailable.',
  })
  async createBranchCampaign(
    @Param() params: BranchScopeParamsDto,
    @Body() body: CreateBranchCampaignDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CampaignResponseDto> {
    const campaign: CampaignReadModel = await this.commandBus.execute(
      new CreateCampaignCommand({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        ownerType: PROMOTION_OWNER_TYPE.BRANCH,
        ownerBranchId: params.branchId,
        name: body.name,
        description: body.description,
        scopeType: EXECUTION_SCOPE_TYPE.SELECTED_BRANCHES,
        selectedBranchIds: [params.branchId],
        startsAt: new Date(body.startsAt),
        endsAt: new Date(body.endsAt),
        status: body.status,
      }),
    );

    return CampaignResponseDto.from(campaign);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Get('promotions/campaigns')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List Organization Campaigns' })
  @ApiOkResponse({ type: ListCampaignsResponseDto })
  async listOrganizationCampaigns(
    @Param() params: OrganizationParamsDto,
    @Query() query: ListCampaignsQueryDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<ListCampaignsResponseDto> {
    const result: PaginatedResult<CampaignReadModel> =
      await this.queryBus.execute(
        new ListCampaignsQuery({
          actorUserId: principal.userId,
          organizationId: params.organizationId,
          ownerType: query.ownerType,
          ownerBranchId: query.ownerBranchId,
          status: query.status,
          search: query.search,
          page: query.page,
          pageSize: query.pageSize,
        }),
      );

    return ListCampaignsResponseDto.from(result);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Get('branches/:branchId/promotions/campaigns')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List Branch Campaigns' })
  @ApiOkResponse({ type: ListCampaignsResponseDto })
  async listBranchCampaigns(
    @Param() params: BranchScopeParamsDto,
    @Query() query: ListBranchCampaignsQueryDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<ListCampaignsResponseDto> {
    const result: PaginatedResult<CampaignReadModel> =
      await this.queryBus.execute(
        new ListCampaignsQuery({
          actorUserId: principal.userId,
          organizationId: params.organizationId,
          ownerType: PROMOTION_OWNER_TYPE.BRANCH,
          ownerBranchId: params.branchId,
          status: query.status,
          search: query.search,
          page: query.page,
          pageSize: query.pageSize,
        }),
      );

    return ListCampaignsResponseDto.from(result);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Get('promotions/campaigns/:campaignId')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get Campaign by ID' })
  @ApiOkResponse({ type: CampaignResponseDto })
  async getCampaignById(
    @Param() params: CampaignParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CampaignResponseDto> {
    const campaign: CampaignReadModel = await this.queryBus.execute(
      new GetCampaignByIdQuery({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        campaignId: params.campaignId,
      }),
    );

    return CampaignResponseDto.from(campaign);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Patch('promotions/campaigns/:campaignId')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update Campaign' })
  @ApiBody({ type: UpdateCampaignDto })
  @ApiOkResponse({ type: CampaignResponseDto })
  async updateCampaign(
    @Param() params: CampaignParamsDto,
    @Body() body: UpdateCampaignDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CampaignResponseDto> {
    const campaign: CampaignReadModel = await this.commandBus.execute(
      new UpdateCampaignCommand({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        campaignId: params.campaignId,
        name: body.name,
        description: body.description,
        scopeType: body.scopeType,
        selectedBranchIds: body.selectedBranchIds,
        startsAt: body.startsAt !== undefined ? new Date(body.startsAt) : undefined,
        endsAt: body.endsAt !== undefined ? new Date(body.endsAt) : undefined,
      }),
    );

    return CampaignResponseDto.from(campaign);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post('promotions/campaigns/:campaignId/enable')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Enable Campaign' })
  @ApiOkResponse({ type: CampaignResponseDto })
  async enableCampaign(
    @Param() params: CampaignParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CampaignResponseDto> {
    const campaign: CampaignReadModel = await this.commandBus.execute(
      new EnableCampaignCommand({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        campaignId: params.campaignId,
      }),
    );

    return CampaignResponseDto.from(campaign);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post('promotions/campaigns/:campaignId/pause')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Pause Campaign' })
  @ApiOkResponse({ type: CampaignResponseDto })
  async pauseCampaign(
    @Param() params: CampaignParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CampaignResponseDto> {
    const campaign: CampaignReadModel = await this.commandBus.execute(
      new PauseCampaignCommand({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        campaignId: params.campaignId,
      }),
    );

    return CampaignResponseDto.from(campaign);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post('promotions/campaigns/:campaignId/archive')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Archive Campaign' })
  @ApiOkResponse({ type: CampaignResponseDto })
  async archiveCampaign(
    @Param() params: CampaignParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CampaignResponseDto> {
    const campaign: CampaignReadModel = await this.commandBus.execute(
      new ArchiveCampaignCommand({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        campaignId: params.campaignId,
      }),
    );

    return CampaignResponseDto.from(campaign);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Get('promotions/campaigns/:campaignId/promotions')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List Promotions Attached to Campaign' })
  @ApiOkResponse({ type: [PromotionResponseDto] })
  async listCampaignPromotions(
    @Param() params: CampaignParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<PromotionResponseDto[]> {
    const promotions: readonly PromotionReadModel[] =
      await this.queryBus.execute(
        new ListCampaignPromotionsQuery({
          actorUserId: principal.userId,
          organizationId: params.organizationId,
          campaignId: params.campaignId,
        }),
      );

    return promotions.map((promotion) => PromotionResponseDto.from(promotion));
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post('promotions/campaigns/:campaignId/promotions/:promotionId/attach')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Attach Promotion to Campaign' })
  @ApiOkResponse({ type: CampaignPromotionMembershipResponseDto })
  async attachPromotion(
    @Param() params: CampaignPromotionParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CampaignPromotionMembershipResponseDto> {
    const result: AttachPromotionToCampaignResult =
      await this.commandBus.execute(
        new AttachPromotionToCampaignCommand({
          actorUserId: principal.userId,
          organizationId: params.organizationId,
          campaignId: params.campaignId,
          promotionId: params.promotionId,
        }),
      );

    return CampaignPromotionMembershipResponseDto.from(result);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post('promotions/campaigns/:campaignId/promotions/:promotionId/detach')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Detach Promotion from Campaign' })
  @ApiOkResponse({ type: CampaignPromotionMembershipResponseDto })
  async detachPromotion(
    @Param() params: CampaignPromotionParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CampaignPromotionMembershipResponseDto> {
    const result: DetachPromotionFromCampaignResult =
      await this.commandBus.execute(
        new DetachPromotionFromCampaignCommand({
          actorUserId: principal.userId,
          organizationId: params.organizationId,
          campaignId: params.campaignId,
          promotionId: params.promotionId,
        }),
      );

    return CampaignPromotionMembershipResponseDto.from(result);
  }
}
