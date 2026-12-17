import { ApiProperty } from '@nestjs/swagger';
import type { PaginatedResult } from '../../../../../shared/application/pagination/contracts/pagination.contract.js';
import { PaginationResponseDto } from '../../../../../shared/presentation/http/dto/pagination-response.dto.js';
import type { AttachPromotionToCampaignResult } from '../../../application/commands/attach-promotion-to-campaign/attach-promotion-to-campaign.command.js';
import type { CampaignReadModel } from '../../../application/read-models/campaign.read-model.js';
import type { CampaignStatus } from '../../../domain/types/campaign-status.type.js';
import type { ExecutionScopeType } from '../../../domain/types/execution-scope-type.type.js';
import type { PromotionOwnerType } from '../../../domain/types/owner-type.type.js';
import type { ScheduleStatus } from '../../../domain/types/schedule-status.type.js';
import { PromotionResponseDto } from './promotion-response.dto.js';

export class CampaignResponseDto {
  @ApiProperty()
  readonly id: string;

  @ApiProperty()
  readonly organizationId: string;

  @ApiProperty()
  readonly ownerType: PromotionOwnerType;

  @ApiProperty({ nullable: true })
  readonly ownerBranchId: string | null;

  @ApiProperty()
  readonly name: string;

  @ApiProperty({ nullable: true })
  readonly description: string | null;

  @ApiProperty()
  readonly scopeType: ExecutionScopeType;

  @ApiProperty({ type: [String] })
  readonly selectedBranchIds: readonly string[];

  @ApiProperty()
  readonly startsAt: Date;

  @ApiProperty()
  readonly endsAt: Date;

  @ApiProperty()
  readonly status: CampaignStatus;

  @ApiProperty()
  readonly scheduleStatus: ScheduleStatus;

  @ApiProperty()
  readonly isOperational: boolean;

  @ApiProperty()
  readonly version: number;

  @ApiProperty({ nullable: true })
  readonly createdByUserId: string | null;

  @ApiProperty()
  readonly createdAt: Date;

  @ApiProperty()
  readonly updatedAt: Date;

  constructor(campaign: CampaignReadModel) {
    this.id = campaign.id;
    this.organizationId = campaign.organizationId;
    this.ownerType = campaign.ownerType;
    this.ownerBranchId = campaign.ownerBranchId;
    this.name = campaign.name;
    this.description = campaign.description;
    this.scopeType = campaign.scopeType;
    this.selectedBranchIds = [...campaign.selectedBranchIds];
    this.startsAt = campaign.startsAt;
    this.endsAt = campaign.endsAt;
    this.status = campaign.status;
    this.scheduleStatus = campaign.scheduleStatus;
    this.isOperational = campaign.isOperational;
    this.version = campaign.version;
    this.createdByUserId = campaign.createdByUserId;
    this.createdAt = campaign.createdAt;
    this.updatedAt = campaign.updatedAt;
  }

  static from(campaign: CampaignReadModel): CampaignResponseDto {
    return new CampaignResponseDto(campaign);
  }
}

export class ListCampaignsResponseDto {
  @ApiProperty({ type: [CampaignResponseDto] })
  readonly items: CampaignResponseDto[];

  @ApiProperty({ type: PaginationResponseDto })
  readonly pagination: PaginationResponseDto;

  constructor(result: PaginatedResult<CampaignReadModel>) {
    this.items = result.items.map((item) => CampaignResponseDto.from(item));
    this.pagination = new PaginationResponseDto(result.pagination);
  }

  static from(
    result: PaginatedResult<CampaignReadModel>,
  ): ListCampaignsResponseDto {
    return new ListCampaignsResponseDto(result);
  }
}

export class CampaignPromotionMembershipResponseDto {
  @ApiProperty({ type: CampaignResponseDto })
  readonly campaign: CampaignResponseDto;

  @ApiProperty({ type: PromotionResponseDto })
  readonly promotion: PromotionResponseDto;

  constructor(result: AttachPromotionToCampaignResult) {
    this.campaign = CampaignResponseDto.from(result.campaign);
    this.promotion = PromotionResponseDto.from(result.promotion);
  }

  static from(
    result: AttachPromotionToCampaignResult,
  ): CampaignPromotionMembershipResponseDto {
    return new CampaignPromotionMembershipResponseDto(result);
  }
}
