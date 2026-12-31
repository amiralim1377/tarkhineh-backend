import { Injectable } from '@nestjs/common';

import type { Prisma } from '../../../../generated/prisma/client.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PrismaTransactionContext } from '../../../../prisma/transaction/prisma-transaction-context.js';
import type { TransactionContext } from '../../../../shared/application/ports/transaction-runner.port.js';
import {
  DuplicateMerchantAccountError,
  MerchantAccountConcurrencyConflictError,
  RoutingPolicyConcurrencyConflictError,
  type MerchantAccountRepository,
  type PaymentRoutingPolicyRepository,
} from '../../application/ports/merchant-and-routing.repository.port.js';
import type { MerchantAccount } from '../../domain/entities/merchant-account.entity.js';
import type { PaymentRoutingPolicy } from '../../domain/entities/payment-routing-policy.entity.js';
import { ROUTING_POLICY_OWNER_TYPE } from '../../domain/types/payment.types.js';
import {
  PrismaPaymentMapper,
  ROUTING_POLICY_INCLUDE,
} from './mappers/prisma-payment.mapper.js';
import { isAnyUniqueConstraintViolation } from './prisma-payment-unique-constraint.util.js';

type DbClient = PrismaService | Prisma.TransactionClient;

function resolveClient(
  prisma: PrismaService,
  tx?: TransactionContext,
): DbClient {
  if (!tx) {
    return prisma;
  }
  if (!(tx instanceof PrismaTransactionContext)) {
    throw new TypeError('Expected PrismaTransactionContext.');
  }
  return tx.getClient();
}

@Injectable()
export class PrismaMerchantAccountRepository implements MerchantAccountRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(
    merchantAccountId: string,
    transactionContext?: TransactionContext,
  ): Promise<MerchantAccount | null> {
    try {
      const record = await resolveClient(
        this.prisma,
        transactionContext,
      ).merchantAccount.findUnique({ where: { id: merchantAccountId } });
      return record
        ? PrismaPaymentMapper.merchantAccountToDomain(record)
        : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findByIdForUpdate(
    merchantAccountId: string,
    transactionContext: TransactionContext,
  ): Promise<MerchantAccount | null> {
    try {
      if (!(transactionContext instanceof PrismaTransactionContext)) {
        throw new TypeError('Expected PrismaTransactionContext.');
      }
      const tx = transactionContext.getClient();
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id"
        FROM "merchant_accounts"
        WHERE "id" = ${merchantAccountId}
        FOR UPDATE
      `;
      if (locked.length === 0) {
        return null;
      }
      const record = await tx.merchantAccount.findUnique({
        where: { id: merchantAccountId },
      });
      return record
        ? PrismaPaymentMapper.merchantAccountToDomain(record)
        : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findByIds(
    organizationId: string,
    ids: readonly string[],
    transactionContext?: TransactionContext,
  ): Promise<readonly MerchantAccount[]> {
    if (ids.length === 0) {
      return [];
    }
    try {
      const records = await resolveClient(
        this.prisma,
        transactionContext,
      ).merchantAccount.findMany({
        where: { organizationId, id: { in: [...ids] } },
      });
      return records.map((r) => PrismaPaymentMapper.merchantAccountToDomain(r));
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findByOrganization(
    organizationId: string,
    transactionContext?: TransactionContext,
  ): Promise<readonly MerchantAccount[]> {
    try {
      const records = await resolveClient(
        this.prisma,
        transactionContext,
      ).merchantAccount.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'asc' },
      });
      return records.map((r) => PrismaPaymentMapper.merchantAccountToDomain(r));
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findByCredentialSecretRef(
    credentialSecretRef: string,
    transactionContext?: TransactionContext,
  ): Promise<MerchantAccount | null> {
    try {
      const record = await resolveClient(
        this.prisma,
        transactionContext,
      ).merchantAccount.findUnique({
        where: { credentialSecretRef },
      });
      return record
        ? PrismaPaymentMapper.merchantAccountToDomain(record)
        : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async hasTransactions(
    merchantAccountId: string,
    transactionContext?: TransactionContext,
  ): Promise<boolean> {
    try {
      const client = resolveClient(this.prisma, transactionContext);
      const [attempt, refund] = await Promise.all([
        client.paymentAttempt.findFirst({
          where: { merchantAccountId },
          select: { id: true },
        }),
        client.refund.findFirst({
          where: { merchantAccountId },
          select: { id: true },
        }),
      ]);
      return attempt !== null || refund !== null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async save(
    account: MerchantAccount,
    transactionContext?: TransactionContext,
  ): Promise<void> {
    try {
      await resolveClient(
        this.prisma,
        transactionContext,
      ).merchantAccount.create({
        data: {
          id: account.id,
          organizationId: account.organizationId,
          ownerType: account.ownerType,
          ownerBranchId: null,
          provider: account.provider.value,
          displayName: account.displayName,
          environment: account.environment,
          credentialSecretRef: account.credentialSecretRef.value,
          activeCredentialVersion: account.activeCredentialVersion,
          branchEligibilityMode: account.branchEligibilityMode,
          allowedBranchIds: [...account.allowedBranchIds],
          status: account.status,
          version: account.version,
          createdAt: account.createdAt,
          updatedAt: account.updatedAt,
        },
      });
    } catch (error) {
      if (isAnyUniqueConstraintViolation(error)) {
        throw new DuplicateMerchantAccountError();
      }
      throw normalizePrismaError(error);
    }
  }

  async update(
    account: MerchantAccount,
    expectedVersion: number,
    transactionContext?: TransactionContext,
  ): Promise<void> {
    try {
      const updated = await resolveClient(
        this.prisma,
        transactionContext,
      ).merchantAccount.updateMany({
        where: {
          id: account.id,
          organizationId: account.organizationId,
          version: expectedVersion,
        },
        data: {
          displayName: account.displayName,
          credentialSecretRef: account.credentialSecretRef.value,
          activeCredentialVersion: account.activeCredentialVersion,
          branchEligibilityMode: account.branchEligibilityMode,
          allowedBranchIds: [...account.allowedBranchIds],
          status: account.status,
          updatedAt: account.updatedAt,
          version: expectedVersion + 1,
        },
      });
      if (updated.count === 0) {
        throw new MerchantAccountConcurrencyConflictError(account.id);
      }
    } catch (error) {
      if (error instanceof MerchantAccountConcurrencyConflictError) {
        throw error;
      }
      if (isAnyUniqueConstraintViolation(error)) {
        throw new DuplicateMerchantAccountError();
      }
      throw normalizePrismaError(error);
    }
  }
}

@Injectable()
export class PrismaPaymentRoutingPolicyRepository implements PaymentRoutingPolicyRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findOrganizationPolicy(
    organizationId: string,
    transactionContext?: TransactionContext,
  ): Promise<PaymentRoutingPolicy | null> {
    try {
      const record = await resolveClient(
        this.prisma,
        transactionContext,
      ).paymentRoutingPolicy.findFirst({
        where: {
          organizationId,
          ownerType: ROUTING_POLICY_OWNER_TYPE.ORGANIZATION,
        },
        include: ROUTING_POLICY_INCLUDE,
      });
      return record ? PrismaPaymentMapper.routingPolicyToDomain(record) : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findBranchPolicy(
    organizationId: string,
    branchId: string,
    transactionContext?: TransactionContext,
  ): Promise<PaymentRoutingPolicy | null> {
    try {
      const record = await resolveClient(
        this.prisma,
        transactionContext,
      ).paymentRoutingPolicy.findFirst({
        where: {
          organizationId,
          ownerType: ROUTING_POLICY_OWNER_TYPE.BRANCH,
          ownerBranchId: branchId,
        },
        include: ROUTING_POLICY_INCLUDE,
      });
      return record ? PrismaPaymentMapper.routingPolicyToDomain(record) : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async save(
    policy: PaymentRoutingPolicy,
    transactionContext?: TransactionContext,
  ): Promise<void> {
    try {
      const op = async (tx: Prisma.TransactionClient) => {
        await tx.paymentRoutingPolicy.create({
          data: {
            id: policy.id,
            organizationId: policy.organizationId,
            ownerType: policy.ownerType,
            ownerBranchId: policy.ownerBranchId,
            configurationMode: policy.configurationMode,
            selectionMode: policy.selectionMode,
            routingStrategy: policy.routingStrategy,
            version: policy.version,
            createdAt: policy.createdAt,
            updatedAt: policy.updatedAt,
            entries:
              policy.entries.length > 0
                ? {
                    create: policy.entries.map((e) => ({
                      merchantAccountId: e.merchantAccountId,
                      priority: e.priority,
                      customerSelectable: e.customerSelectable,
                      automaticEligible: e.automaticEligible,
                      enabled: e.enabled,
                    })),
                  }
                : undefined,
          },
        });
      };

      if (transactionContext) {
        if (!(transactionContext instanceof PrismaTransactionContext)) {
          throw new TypeError('Expected PrismaTransactionContext.');
        }
        await op(transactionContext.getClient());
      } else {
        await this.prisma.$transaction(op);
      }
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async update(
    policy: PaymentRoutingPolicy,
    expectedVersion: number,
    transactionContext?: TransactionContext,
  ): Promise<void> {
    try {
      const op = async (tx: Prisma.TransactionClient) => {
        const updated = await tx.paymentRoutingPolicy.updateMany({
          where: { id: policy.id, version: expectedVersion },
          data: {
            configurationMode: policy.configurationMode,
            selectionMode: policy.selectionMode,
            updatedAt: policy.updatedAt,
            version: expectedVersion + 1,
          },
        });
        if (updated.count === 0) {
          throw new RoutingPolicyConcurrencyConflictError(policy.id);
        }

        await tx.paymentRoutingEntry.deleteMany({
          where: { policyId: policy.id },
        });
        if (policy.entries.length > 0) {
          await tx.paymentRoutingEntry.createMany({
            data: policy.entries.map((e) => ({
              policyId: policy.id,
              merchantAccountId: e.merchantAccountId,
              priority: e.priority,
              customerSelectable: e.customerSelectable,
              automaticEligible: e.automaticEligible,
              enabled: e.enabled,
            })),
          });
        }
      };

      if (transactionContext) {
        if (!(transactionContext instanceof PrismaTransactionContext)) {
          throw new TypeError('Expected PrismaTransactionContext.');
        }
        await op(transactionContext.getClient());
      } else {
        await this.prisma.$transaction(op);
      }
    } catch (error) {
      if (error instanceof RoutingPolicyConcurrencyConflictError) {
        throw error;
      }
      throw normalizePrismaError(error);
    }
  }
}
