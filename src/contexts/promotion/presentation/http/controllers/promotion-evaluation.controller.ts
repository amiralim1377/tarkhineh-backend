import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import {
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import {
  ApiProblemBadRequestResponse,
  ApiProblemResponse,
  ApiProblemServiceUnavailableResponse,
  ApiProblemUnauthorizedResponse,
} from '../../../../../shared/presentation/http/api-problem-response.decorator.js';
import { AuthType } from '../../../../identity-access/presentation/http/auth/contracts/auth-type.enum.js';
import { Auth } from '../../../../identity-access/presentation/http/auth/decorators/auth.decorator.js';
import { OptionalPrincipalResolver } from '../../../../identity-access/presentation/http/auth/resolvers/optional-principal.resolver.js';
import {
  PreviewPromotionEvaluationQuery,
  type PreviewPromotionEvaluationResult,
} from '../../../application/queries/preview-promotion-evaluation/preview-promotion-evaluation.query.js';
import {
  CouponValidationResponseDto,
  PreviewPromotionEvaluationDto,
  PromotionEvaluationResponseDto,
  ValidateCouponRequestDto,
} from '../dto/promotion-evaluation.dto.js';

@ApiTags('Promotion Evaluation')
@Controller('promotions')
export class PromotionEvaluationController {
  constructor(
    private readonly queryBus: QueryBus,
    private readonly optionalPrincipalResolver: OptionalPrincipalResolver,
  ) {}

  @Auth(AuthType.None)
  @Post('evaluate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Preview Eligible Promotions and Coupons',
    description:
      'Evaluates automatic promotions and submitted coupon codes against trusted branch menu items without consuming coupon quota or calculating payable totals.',
  })
  @ApiBody({ type: PreviewPromotionEvaluationDto })
  @ApiOkResponse({
    description: 'Eligible promotion instructions and coupon outcomes returned.',
    type: PromotionEvaluationResponseDto,
  })
  @ApiProblemBadRequestResponse({ description: 'Invalid request payload.' })
  @ApiProblemUnauthorizedResponse({
    description: 'Invalid authentication credentials were supplied.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'Target branch or menu item was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async evaluate(
    @Req() request: Request,
    @Body() body: PreviewPromotionEvaluationDto,
  ): Promise<PromotionEvaluationResponseDto> {
    const principal =
      await this.optionalPrincipalResolver.resolveOptionalPrincipal(request);

    const result: PreviewPromotionEvaluationResult = await this.queryBus.execute(
      new PreviewPromotionEvaluationQuery({
        branchId: body.branchId,
        customerId: principal?.userId ?? null,
        fulfillmentType: body.fulfillmentType,
        couponCodes: body.couponCodes,
        items: body.items,
      }),
    );

    return PromotionEvaluationResponseDto.from(result);
  }

  @Auth(AuthType.None)
  @Post('coupons/validate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Validate Coupon Code',
    description:
      'Validates a single coupon code for a branch (and optional cart items) without consuming coupon quota.',
  })
  @ApiBody({ type: ValidateCouponRequestDto })
  @ApiOkResponse({
    description: 'Coupon validation outcome returned.',
    type: CouponValidationResponseDto,
  })
  @ApiProblemBadRequestResponse({ description: 'Invalid request payload.' })
  @ApiProblemUnauthorizedResponse({
    description: 'Invalid authentication credentials were supplied.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'Target branch or menu item was not found.',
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

    const result: PreviewPromotionEvaluationResult = await this.queryBus.execute(
      new PreviewPromotionEvaluationQuery({
        branchId: body.branchId,
        customerId: principal?.userId ?? null,
        fulfillmentType: body.fulfillmentType,
        couponCodes: [body.code],
        items: body.items ?? [],
      }),
    );

    const outcome = result.couponOutcomes[0] ?? {
      submittedCode: body.code,
      normalizedCode: null,
      couponId: null,
      promotionId: null,
      isValid: false,
      applied: false,
      deduplicatedWithAutomatic: false,
      rejectionReason: 'COUPON_NOT_FOUND' as const,
    };

    const matchedInstruction =
      outcome.promotionId !== null
        ? (result.eligibleDiscounts.find(
            (instruction) => instruction.promotionId === outcome.promotionId,
          ) ?? null)
        : null;

    return new CouponValidationResponseDto(result, outcome, matchedInstruction);
  }
}
