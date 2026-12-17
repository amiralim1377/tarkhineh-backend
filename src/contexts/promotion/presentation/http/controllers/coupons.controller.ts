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
import { ArchiveCouponCommand } from '../../../application/commands/archive-coupon/archive-coupon.command.js';
import { CreateCouponCommand } from '../../../application/commands/create-coupon/create-coupon.command.js';
import { EnableCouponCommand } from '../../../application/commands/enable-coupon/enable-coupon.command.js';
import { PauseCouponCommand } from '../../../application/commands/pause-coupon/pause-coupon.command.js';
import { UpdateCouponCommand } from '../../../application/commands/update-coupon/update-coupon.command.js';
import { GetCouponByIdQuery } from '../../../application/queries/get-coupon-by-id/get-coupon-by-id.query.js';
import {
  GetCouponUsageQuery,
  type GetCouponUsageQueryResult,
} from '../../../application/queries/get-coupon-usage/get-coupon-usage.query.js';
import { ListCouponsQuery } from '../../../application/queries/list-coupons/list-coupons.query.js';
import type { CouponReadModel } from '../../../application/read-models/coupon.read-model.js';
import { PROMOTION_OWNER_TYPE } from '../../../domain/types/owner-type.type.js';
import {
  CreateBranchCouponDto,
  CreateOrganizationCouponDto,
  ListBranchCouponsQueryDto,
  ListCouponUsageQueryDto,
  ListCouponsQueryDto,
  UpdateCouponDto,
} from '../dto/coupon-request.dto.js';
import {
  CouponResponseDto,
  CouponUsageResponseDto,
  ListCouponsResponseDto,
} from '../dto/coupon-response.dto.js';
import {
  BranchScopeParamsDto,
  CouponParamsDto,
  OrganizationParamsDto,
} from '../dto/promotion-params.dto.js';

@ApiTags('Promotion Coupons')
@Controller('organizations/:organizationId')
export class CouponsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post('promotions/coupons')
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create Organization Coupon' })
  @ApiBody({ type: CreateOrganizationCouponDto })
  @ApiCreatedResponse({ type: CouponResponseDto })
  async createOrganizationCoupon(
    @Param() params: OrganizationParamsDto,
    @Body() body: CreateOrganizationCouponDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CouponResponseDto> {
    const coupon: CouponReadModel = await this.commandBus.execute(
      new CreateCouponCommand({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        promotionId: body.promotionId,
        ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
        ownerBranchId: null,
        branchId: body.branchId ?? null,
        code: body.code,
        status: body.status,
        startsAt:
          body.startsAt === undefined
            ? undefined
            : body.startsAt === null
              ? null
              : new Date(body.startsAt),
        endsAt:
          body.endsAt === undefined
            ? undefined
            : body.endsAt === null
              ? null
              : new Date(body.endsAt),
        maxTotalUses: body.maxTotalUses,
        maxUsesPerCustomer: body.maxUsesPerCustomer,
      }),
    );

    return CouponResponseDto.from(coupon);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post('branches/:branchId/promotions/coupons')
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create Branch Coupon' })
  @ApiBody({ type: CreateBranchCouponDto })
  @ApiCreatedResponse({ type: CouponResponseDto })
  async createBranchCoupon(
    @Param() params: BranchScopeParamsDto,
    @Body() body: CreateBranchCouponDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CouponResponseDto> {
    const coupon: CouponReadModel = await this.commandBus.execute(
      new CreateCouponCommand({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        promotionId: body.promotionId,
        ownerType: PROMOTION_OWNER_TYPE.BRANCH,
        ownerBranchId: params.branchId,
        branchId: params.branchId,
        code: body.code,
        status: body.status,
        startsAt:
          body.startsAt === undefined
            ? undefined
            : body.startsAt === null
              ? null
              : new Date(body.startsAt),
        endsAt:
          body.endsAt === undefined
            ? undefined
            : body.endsAt === null
              ? null
              : new Date(body.endsAt),
        maxTotalUses: body.maxTotalUses,
        maxUsesPerCustomer: body.maxUsesPerCustomer,
      }),
    );

    return CouponResponseDto.from(coupon);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Get('promotions/coupons')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List Organization Coupons' })
  @ApiOkResponse({ type: ListCouponsResponseDto })
  async listOrganizationCoupons(
    @Param() params: OrganizationParamsDto,
    @Query() query: ListCouponsQueryDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<ListCouponsResponseDto> {
    const result: PaginatedResult<CouponReadModel> =
      await this.queryBus.execute(
        new ListCouponsQuery({
          actorUserId: principal.userId,
          organizationId: params.organizationId,
          promotionId: query.promotionId,
          ownerType: query.ownerType,
          ownerBranchId: query.ownerBranchId,
          branchId: query.branchId,
          status: query.status,
          search: query.search,
          page: query.page,
          pageSize: query.pageSize,
        }),
      );

    return ListCouponsResponseDto.from(result);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Get('branches/:branchId/promotions/coupons')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List Branch Coupons' })
  @ApiOkResponse({ type: ListCouponsResponseDto })
  async listBranchCoupons(
    @Param() params: BranchScopeParamsDto,
    @Query() query: ListBranchCouponsQueryDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<ListCouponsResponseDto> {
    const result: PaginatedResult<CouponReadModel> =
      await this.queryBus.execute(
        new ListCouponsQuery({
          actorUserId: principal.userId,
          organizationId: params.organizationId,
          promotionId: query.promotionId,
          ownerType: PROMOTION_OWNER_TYPE.BRANCH,
          ownerBranchId: params.branchId,
          status: query.status,
          search: query.search,
          page: query.page,
          pageSize: query.pageSize,
        }),
      );

    return ListCouponsResponseDto.from(result);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Get('promotions/coupons/:couponId')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get Coupon by ID' })
  @ApiOkResponse({ type: CouponResponseDto })
  async getCouponById(
    @Param() params: CouponParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CouponResponseDto> {
    const coupon: CouponReadModel = await this.queryBus.execute(
      new GetCouponByIdQuery({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        couponId: params.couponId,
      }),
    );

    return CouponResponseDto.from(coupon);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Patch('promotions/coupons/:couponId')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update Coupon' })
  @ApiBody({ type: UpdateCouponDto })
  @ApiOkResponse({ type: CouponResponseDto })
  async updateCoupon(
    @Param() params: CouponParamsDto,
    @Body() body: UpdateCouponDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CouponResponseDto> {
    const coupon: CouponReadModel = await this.commandBus.execute(
      new UpdateCouponCommand({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        couponId: params.couponId,
        startsAt:
          body.startsAt === undefined
            ? undefined
            : body.startsAt === null
              ? null
              : new Date(body.startsAt),
        endsAt:
          body.endsAt === undefined
            ? undefined
            : body.endsAt === null
              ? null
              : new Date(body.endsAt),
        maxTotalUses: body.maxTotalUses,
        maxUsesPerCustomer: body.maxUsesPerCustomer,
      }),
    );

    return CouponResponseDto.from(coupon);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post('promotions/coupons/:couponId/enable')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Enable Coupon' })
  @ApiOkResponse({ type: CouponResponseDto })
  async enableCoupon(
    @Param() params: CouponParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CouponResponseDto> {
    const coupon: CouponReadModel = await this.commandBus.execute(
      new EnableCouponCommand({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        couponId: params.couponId,
      }),
    );

    return CouponResponseDto.from(coupon);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post('promotions/coupons/:couponId/pause')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Pause Coupon' })
  @ApiOkResponse({ type: CouponResponseDto })
  async pauseCoupon(
    @Param() params: CouponParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CouponResponseDto> {
    const coupon: CouponReadModel = await this.commandBus.execute(
      new PauseCouponCommand({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        couponId: params.couponId,
      }),
    );

    return CouponResponseDto.from(coupon);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post('promotions/coupons/:couponId/archive')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Archive Coupon' })
  @ApiOkResponse({ type: CouponResponseDto })
  async archiveCoupon(
    @Param() params: CouponParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CouponResponseDto> {
    const coupon: CouponReadModel = await this.commandBus.execute(
      new ArchiveCouponCommand({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        couponId: params.couponId,
      }),
    );

    return CouponResponseDto.from(coupon);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Get('promotions/coupons/:couponId/usage')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get Coupon Usage Summary and Records' })
  @ApiOkResponse({ type: CouponUsageResponseDto })
  async getCouponUsage(
    @Param() params: CouponParamsDto,
    @Query() query: ListCouponUsageQueryDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CouponUsageResponseDto> {
    const result: GetCouponUsageQueryResult = await this.queryBus.execute(
      new GetCouponUsageQuery({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        couponId: params.couponId,
        status: query.status,
        page: query.page,
        pageSize: query.pageSize,
      }),
    );

    return CouponUsageResponseDto.from(result);
  }
}
