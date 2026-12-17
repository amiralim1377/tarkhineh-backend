import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import {
  CLOCK,
  type Clock,
} from '../../../../../shared/application/ports/clock.port.js';
import {
  ApiProblemBadRequestResponse,
  ApiProblemResponse,
  ApiProblemServiceUnavailableResponse,
  ApiProblemUnauthorizedResponse,
} from '../../../../../shared/presentation/http/api-problem-response.decorator.js';
import { AuthType } from '../../../../identity-access/presentation/http/auth/contracts/auth-type.enum.js';
import { Auth } from '../../../../identity-access/presentation/http/auth/decorators/auth.decorator.js';
import { OptionalPrincipalResolver } from '../../../../identity-access/presentation/http/auth/resolvers/optional-principal.resolver.js';
import { PromotionBranchNotFoundError } from '../../../application/errors/promotion-branch-not-found.error.js';
import {
  PROMOTION_ORGANIZATION_READ_PORT,
  type PromotionOrganizationReadPort,
} from '../../../application/ports/promotion-organization-read.port.js';
import {
  PROMOTION_USAGE_SERVICE,
  type PromotionUsageService,
} from '../../../contracts/promotion-usage.contract.js';
import {
  CouponValidationResponseDto,
  ValidateCouponRequestDto,
} from '../dto/promotion-evaluation.dto.js';

@ApiTags('Promotion Coupon Validation')
@Controller('promotions')
export class PromotionEvaluationController {
  constructor(
    @Inject(PROMOTION_ORGANIZATION_READ_PORT)
    private readonly organizationReadPort: PromotionOrganizationReadPort,
    @Inject(PROMOTION_USAGE_SERVICE)
    private readonly promotionUsageService: PromotionUsageService,
    private readonly optionalPrincipalResolver: OptionalPrincipalResolver,
    @Inject(CLOCK)
    private readonly clock: Clock,
  ) {}

  @Auth(AuthType.None)
  @Post('coupons/validate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Validate Coupon Code',
    description:
      'Validates a coupon code against active status, branch scope, schedule, fulfillment channel, and customer limits without consuming coupon quota or performing monetary pricing calculations (use POST /pricing/quotes/preview for full cart discount calculations).',
  })
  @ApiBody({ type: ValidateCouponRequestDto })
  @ApiOkResponse({
    description: 'Customer-safe coupon validation outcome returned.',
    type: CouponValidationResponseDto,
  })
  @ApiProblemBadRequestResponse({ description: 'Invalid request payload.' })
  @ApiProblemUnauthorizedResponse({
    description: 'Invalid authentication credentials were supplied.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'Target branch was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async validateCoupon(
    @Req() request: Request,
    @Body() body: ValidateCouponRequestDto,
  ): Promise<CouponValidationResponseDto> {
    const principal =
      await this.optionalPrincipalResolver.resolveOptionalPrincipal(request);
    const branchId = body.branchId.trim();
    const branch = await this.organizationReadPort.findBranchById(branchId);
    if (!branch) {
      throw new PromotionBranchNotFoundError(branchId);
    }

    const now = this.clock.now();
    const outcome = await this.promotionUsageService.validateCouponCode({
      organizationId: branch.organizationId,
      branchId: branch.id,
      code: body.code,
      fulfillmentType: body.fulfillmentType,
      customerId: principal?.userId ?? null,
      evaluatedAt: now,
    });

    return new CouponValidationResponseDto({
      evaluatedAt: now,
      branchId: branch.id,
      isValid: outcome.isValid,
      normalizedCode: outcome.normalizedCode,
      rejectionReason: outcome.publicRejectionReason,
      promotionSummary: outcome.promotionSummary,
    });
  }
}
