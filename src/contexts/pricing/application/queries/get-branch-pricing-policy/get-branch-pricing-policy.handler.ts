import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import {
  CLOCK,
  type Clock,
} from '../../../../../shared/application/ports/clock.port.js';
import { BranchPricingPolicy } from '../../../domain/entities/branch-pricing-policy.entity.js';
import { PricingBranchNotFoundError } from '../../errors/pricing-branch-not-found.error.js';
import { PricingForbiddenError } from '../../errors/pricing-forbidden.error.js';
import { PricingReadModelMapper } from '../../mappers/pricing-read-model.mapper.js';
import {
  BRANCH_PRICING_POLICY_REPOSITORY_PORT,
  type BranchPricingPolicyRepository,
} from '../../ports/branch-pricing-policy.repository.port.js';
import {
  PRICING_MENU_READ_PORT,
  type PricingMenuReadPort,
} from '../../ports/pricing-menu-read.port.js';
import {
  PRICING_POLICY_AUTHORIZATION_PORT,
  type PricingPolicyAuthorizationPort,
} from '../../ports/pricing-policy-authorization.port.js';
import type { BranchPricingPolicyReadModel } from '../../read-models/branch-pricing-policy.read-model.js';
import { GetBranchPricingPolicyQuery } from './get-branch-pricing-policy.query.js';

@QueryHandler(GetBranchPricingPolicyQuery)
export class GetBranchPricingPolicyHandler
  implements
    IQueryHandler<GetBranchPricingPolicyQuery, BranchPricingPolicyReadModel>
{
  constructor(
    @Inject(PRICING_POLICY_AUTHORIZATION_PORT)
    private readonly authorizationPort: PricingPolicyAuthorizationPort,
    @Inject(PRICING_MENU_READ_PORT)
    private readonly menuReadPort: PricingMenuReadPort,
    @Inject(BRANCH_PRICING_POLICY_REPOSITORY_PORT)
    private readonly policyRepository: BranchPricingPolicyRepository,
    @Inject(CLOCK)
    private readonly clock: Clock,
  ) {}

  async execute(
    query: GetBranchPricingPolicyQuery,
  ): Promise<BranchPricingPolicyReadModel> {
    const { actorUserId, organizationId, branchId } = query.input;

    const allowed = await this.authorizationPort.canReadBranchPricingPolicy({
      actorUserId,
      organizationId,
      branchId,
    });

    if (!allowed) {
      throw new PricingForbiddenError(
        'Actor is not authorized to read branch pricing policy.',
      );
    }

    const branchSummary = await this.menuReadPort.findBranchSummary(branchId);
    if (!branchSummary || branchSummary.organizationId !== organizationId.trim()) {
      throw new PricingBranchNotFoundError(branchId);
    }

    const existing = await this.policyRepository.findByOrganizationAndBranchId(
      branchSummary.organizationId,
      branchSummary.branchId,
    );

    if (!existing) {
      const baseline = BranchPricingPolicy.defaultForBranch(
        branchSummary.organizationId,
        branchSummary.branchId,
        this.clock.now(),
      );
      return PricingReadModelMapper.toPolicyReadModel(baseline, false);
    }

    return PricingReadModelMapper.toPolicyReadModel(existing, true);
  }
}
