import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Put,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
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
import { UpsertBranchPricingPolicyCommand } from '../../../application/commands/upsert-branch-pricing-policy/upsert-branch-pricing-policy.command.js';
import { GetBranchPricingPolicyQuery } from '../../../application/queries/get-branch-pricing-policy/get-branch-pricing-policy.query.js';
import type { BranchPricingPolicyReadModel } from '../../../application/read-models/branch-pricing-policy.read-model.js';
import { BranchPricingPolicyParamsDto } from '../dto/branch-pricing-policy-params.dto.js';
import { BranchPricingPolicyResponseDto } from '../dto/branch-pricing-policy-response.dto.js';
import { UpsertBranchPricingPolicyDto } from '../dto/upsert-branch-pricing-policy.dto.js';

@ApiTags('Branch Pricing Policy')
@Controller('organizations/:organizationId/branches/:branchId/pricing-policy')
export class BranchPricingPoliciesController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get Branch Pricing Policy',
    description:
      'Retrieves the configured pricing policy (tax and additional charge rules) for a branch, or the zero-tax/zero-charge baseline when unconfigured.',
  })
  @ApiParam({ name: 'organizationId', description: 'Organization identifier.' })
  @ApiParam({ name: 'branchId', description: 'Branch identifier.' })
  @ApiOkResponse({
    description: 'Branch pricing policy retrieved successfully.',
    type: BranchPricingPolicyResponseDto,
  })
  @ApiProblemBadRequestResponse({ description: 'Invalid parameters.' })
  @ApiProblemUnauthorizedResponse({ description: 'Authentication required.' })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'Actor is not authorized to read branch pricing policy.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'Branch was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async getPolicy(
    @Param() params: BranchPricingPolicyParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<BranchPricingPolicyResponseDto> {
    const result: BranchPricingPolicyReadModel = await this.queryBus.execute(
      new GetBranchPricingPolicyQuery({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        branchId: params.branchId,
      }),
    );

    return BranchPricingPolicyResponseDto.from(result);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Put()
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Upsert Branch Pricing Policy',
    description:
      'Creates or replaces the tax settings and additional charge rules for a branch.',
  })
  @ApiParam({ name: 'organizationId', description: 'Organization identifier.' })
  @ApiParam({ name: 'branchId', description: 'Branch identifier.' })
  @ApiBody({ type: UpsertBranchPricingPolicyDto })
  @ApiOkResponse({
    description: 'Branch pricing policy saved successfully.',
    type: BranchPricingPolicyResponseDto,
  })
  @ApiProblemBadRequestResponse({ description: 'Invalid request payload.' })
  @ApiProblemUnauthorizedResponse({ description: 'Authentication required.' })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'Actor is not authorized to manage branch pricing policy.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'Branch was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description: 'Concurrent update conflict occurred.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'Pricing policy violates domain business rules.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async upsertPolicy(
    @Param() params: BranchPricingPolicyParamsDto,
    @Body() body: UpsertBranchPricingPolicyDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<BranchPricingPolicyResponseDto> {
    const result: BranchPricingPolicyReadModel = await this.commandBus.execute(
      new UpsertBranchPricingPolicyCommand({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        branchId: params.branchId,
        taxRateBps: body.taxRateBps,
        taxCalculationBasis: body.taxCalculationBasis,
        roundingMode: body.roundingMode,
        chargeRules: body.chargeRules,
      }),
    );

    return BranchPricingPolicyResponseDto.from(result);
  }
}
