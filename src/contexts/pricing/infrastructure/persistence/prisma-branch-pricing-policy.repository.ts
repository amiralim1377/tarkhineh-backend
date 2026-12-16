import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { BranchPricingPolicyConcurrencyConflictError } from '../../application/errors/branch-pricing-policy-concurrency-conflict.error.js';
import type { BranchPricingPolicyRepository } from '../../application/ports/branch-pricing-policy.repository.port.js';
import type { BranchPricingPolicy } from '../../domain/entities/branch-pricing-policy.entity.js';
import {
  PrismaBranchPricingPolicyMapper,
  type PrismaBranchPricingPolicyRecord,
} from './mappers/prisma-branch-pricing-policy.mapper.js';

type PolicyPrismaClient = Pick<
  Prisma.TransactionClient,
  'branchPricingPolicy' | 'branchPricingChargeRule'
>;

const POLICY_INCLUDE = {
  chargeRules: {
    orderBy: [{ code: 'asc' }],
  },
} satisfies Prisma.BranchPricingPolicyInclude;

@Injectable()
export class PrismaBranchPricingPolicyRepository
  implements BranchPricingPolicyRepository
{
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PolicyPrismaClient,
  ) {}

  async findByBranchId(branchId: string): Promise<BranchPricingPolicy | null> {
    const normalizedBranchId = branchId.trim();
    if (!normalizedBranchId) {
      return null;
    }

    let record: PrismaBranchPricingPolicyRecord | null;

    try {
      record = await this.prisma.branchPricingPolicy.findUnique({
        where: { branchId: normalizedBranchId },
        include: POLICY_INCLUDE,
      });
    } catch (error) {
      if (this.isSerializationConflict(error)) {
        throw error;
      }
      throw normalizePrismaError(error);
    }

    if (!record) {
      return null;
    }

    return PrismaBranchPricingPolicyMapper.toDomain(record);
  }

  async findByOrganizationAndBranchId(
    organizationId: string,
    branchId: string,
  ): Promise<BranchPricingPolicy | null> {
    const normalizedOrgId = organizationId.trim();
    const normalizedBranchId = branchId.trim();

    if (!normalizedOrgId || !normalizedBranchId) {
      return null;
    }

    let record: PrismaBranchPricingPolicyRecord | null;

    try {
      record = await this.prisma.branchPricingPolicy.findUnique({
        where: {
          organizationId_branchId: {
            organizationId: normalizedOrgId,
            branchId: normalizedBranchId,
          },
        },
        include: POLICY_INCLUDE,
      });
    } catch (error) {
      if (this.isSerializationConflict(error)) {
        throw error;
      }
      throw normalizePrismaError(error);
    }

    if (!record) {
      return null;
    }

    return PrismaBranchPricingPolicyMapper.toDomain(record);
  }

  async save(policy: BranchPricingPolicy): Promise<void> {
    const data = PrismaBranchPricingPolicyMapper.toPersistence(policy);

    try {
      await this.prisma.branchPricingPolicy.create({
        data: {
          ...data,
          chargeRules: {
            create: policy.chargeRules.map((rule) => ({
              id: randomUUID(),
              code: rule.code,
              type: rule.type,
              label: rule.label,
              amountInToman: BigInt(rule.amount.amountInToman),
              applicability: rule.applicability,
              taxable: rule.taxable,
              isEnabled: rule.isEnabled,
              createdAt: policy.createdAt,
              updatedAt: policy.updatedAt,
            })),
          },
        },
      });
    } catch (error) {
      if (this.isSerializationConflict(error)) {
        throw error;
      }

      if (this.isUniqueBranchViolation(error)) {
        throw new BranchPricingPolicyConcurrencyConflictError(policy.branchId);
      }

      throw normalizePrismaError(error);
    }
  }

  async update(policy: BranchPricingPolicy): Promise<void> {
    const run = async (client: PolicyPrismaClient): Promise<void> => {
      const data = PrismaBranchPricingPolicyMapper.toPersistence(policy);

      const updateResult = await client.branchPricingPolicy.updateMany({
        where: {
          id: policy.id,
          version: policy.version,
        },
        data: {
          taxRateBps: data.taxRateBps,
          taxCalculationBasis: data.taxCalculationBasis,
          roundingMode: data.roundingMode,
          version: {
            increment: 1,
          },
          updatedAt: data.updatedAt,
        },
      });

      if (updateResult.count === 0) {
        throw new BranchPricingPolicyConcurrencyConflictError(policy.branchId);
      }

      const activeCodes = policy.chargeRules.map((rule) => rule.code);

      await client.branchPricingChargeRule.deleteMany({
        where: {
          policyId: policy.id,
          ...(activeCodes.length > 0 ? { code: { notIn: activeCodes } } : {}),
        },
      });

      for (const rule of policy.chargeRules) {
        await client.branchPricingChargeRule.upsert({
          where: {
            policyId_code: {
              policyId: policy.id,
              code: rule.code,
            },
          },
          create: {
            id: randomUUID(),
            policyId: policy.id,
            code: rule.code,
            type: rule.type,
            label: rule.label,
            amountInToman: BigInt(rule.amount.amountInToman),
            applicability: rule.applicability,
            taxable: rule.taxable,
            isEnabled: rule.isEnabled,
            createdAt: policy.updatedAt,
            updatedAt: policy.updatedAt,
          },
          update: {
            type: rule.type,
            label: rule.label,
            amountInToman: BigInt(rule.amount.amountInToman),
            applicability: rule.applicability,
            taxable: rule.taxable,
            isEnabled: rule.isEnabled,
            updatedAt: policy.updatedAt,
          },
        });
      }
    };

    try {
      const maybePrismaService = this.prisma as Partial<PrismaService>;

      if (typeof maybePrismaService.$transaction === 'function') {
        await maybePrismaService.$transaction(async (tx) => run(tx));
      } else {
        await run(this.prisma);
      }
    } catch (error) {
      if (
        error instanceof BranchPricingPolicyConcurrencyConflictError ||
        this.isSerializationConflict(error)
      ) {
        throw error;
      }

      throw normalizePrismaError(error);
    }
  }

  private isSerializationConflict(error: unknown): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2034'
    );
  }

  private isUniqueBranchViolation(error: unknown): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    );
  }
}
