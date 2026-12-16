import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  CLOCK,
  type Clock,
} from '../../../../../shared/application/ports/clock.port.js';
import {
  LOGGER_PORT,
  type LoggerPort,
} from '../../../../../shared/application/ports/logger.port.js';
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
import { UpsertBranchPricingPolicyCommand } from './upsert-branch-pricing-policy.command.js';

@CommandHandler(UpsertBranchPricingPolicyCommand)
export class UpsertBranchPricingPolicyHandler
  implements
    ICommandHandler<
      UpsertBranchPricingPolicyCommand,
      BranchPricingPolicyReadModel
    >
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
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(
    command: UpsertBranchPricingPolicyCommand,
  ): Promise<BranchPricingPolicyReadModel> {
    const {
      actorUserId,
      organizationId,
      branchId,
      taxRateBps,
      taxCalculationBasis,
      roundingMode,
      chargeRules,
    } = command.input;

    const allowed = await this.authorizationPort.canManageBranchPricingPolicy({
      actorUserId,
      organizationId,
      branchId,
    });

    if (!allowed) {
      throw new PricingForbiddenError(
        'Actor is not authorized to manage branch pricing policy.',
      );
    }

    const branchSummary = await this.menuReadPort.findBranchSummary(branchId);
    if (!branchSummary || branchSummary.organizationId !== organizationId.trim()) {
      throw new PricingBranchNotFoundError(branchId);
    }

    const now = this.clock.now();
    const existing = await this.policyRepository.findByOrganizationAndBranchId(
      branchSummary.organizationId,
      branchSummary.branchId,
    );

    if (existing) {
      existing.updateSettings({
        taxRateBps,
        taxCalculationBasis,
        roundingMode,
        chargeRules,
        now,
      });

      await this.policyRepository.update(existing);

      const reloaded =
        (await this.policyRepository.findByOrganizationAndBranchId(
          branchSummary.organizationId,
          branchSummary.branchId,
        )) ?? existing;

      this.logger.info('Branch pricing policy updated', {
        event: 'pricing.policy.updated',
        context: 'pricing',
        organizationId: reloaded.organizationId,
        branchId: reloaded.branchId,
        policyId: reloaded.id,
        version: reloaded.version,
      });

      return PricingReadModelMapper.toPolicyReadModel(reloaded, true);
    }

    const policy = BranchPricingPolicy.create({
      organizationId: branchSummary.organizationId,
      branchId: branchSummary.branchId,
      taxRateBps,
      taxCalculationBasis,
      roundingMode,
      chargeRules,
      now,
    });

    await this.policyRepository.save(policy);

    this.logger.info('Branch pricing policy created', {
      event: 'pricing.policy.created',
      context: 'pricing',
      organizationId: policy.organizationId,
      branchId: policy.branchId,
      policyId: policy.id,
      version: policy.version,
    });

    return PricingReadModelMapper.toPolicyReadModel(policy, true);
  }
}
