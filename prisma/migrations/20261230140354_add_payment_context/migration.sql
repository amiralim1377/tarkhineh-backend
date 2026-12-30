-- CreateEnum
CREATE TYPE "OrderPaymentStatus" AS ENUM ('UNPAID', 'PAID', 'PARTIALLY_REFUNDED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "PaymentCurrency" AS ENUM ('TOMAN');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PROCESSING', 'REQUIRES_RECONCILIATION', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'EXPIRED', 'PARTIALLY_REFUNDED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "PaymentAttemptStatus" AS ENUM ('CREATED', 'INITIATION_PENDING', 'AWAITING_CUSTOMER', 'VERIFY_PENDING', 'UNKNOWN', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "RefundStatus" AS ENUM ('REQUESTED', 'APPROVED', 'REJECTED', 'CANCELLED', 'PROCESSING', 'UNKNOWN', 'MANUAL_ACTION_REQUIRED', 'SUCCEEDED', 'FAILED');

-- CreateEnum
CREATE TYPE "RefundSourceType" AS ENUM ('MANUAL_REQUEST', 'ORDER_BRANCH_REJECTION');

-- CreateEnum
CREATE TYPE "MerchantAccountOwnerType" AS ENUM ('ORGANIZATION');

-- CreateEnum
CREATE TYPE "MerchantAccountEnvironment" AS ENUM ('SANDBOX', 'PRODUCTION');

-- CreateEnum
CREATE TYPE "MerchantAccountStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "BranchEligibilityMode" AS ENUM ('ALL_BRANCHES', 'SELECTED_BRANCHES');

-- CreateEnum
CREATE TYPE "RoutingPolicyOwnerType" AS ENUM ('ORGANIZATION', 'BRANCH');

-- CreateEnum
CREATE TYPE "RoutingConfigurationMode" AS ENUM ('DEFAULT', 'INHERIT', 'OVERRIDE');

-- CreateEnum
CREATE TYPE "RoutingSelectionMode" AS ENUM ('CUSTOMER_CHOICE', 'AUTOMATIC', 'BOTH');

-- CreateEnum
CREATE TYPE "RoutingStrategy" AS ENUM ('PRIORITY_AND_HEALTH');

-- CreateEnum
CREATE TYPE "RoutingDecisionMode" AS ENUM ('CUSTOMER_CHOICE', 'AUTOMATIC', 'AUTOMATIC_FALLBACK');

-- CreateEnum
CREATE TYPE "GatewayHealthStatus" AS ENUM ('HEALTHY', 'DEGRADED', 'UNHEALTHY');

-- CreateEnum
CREATE TYPE "PaymentActorType" AS ENUM ('CUSTOMER', 'STAFF', 'ORGANIZATION_MANAGER', 'PROVIDER', 'SYSTEM');

-- CreateEnum
CREATE TYPE "PaymentOutboxStatus" AS ENUM ('PENDING', 'PROCESSING', 'PUBLISHED', 'DEAD');

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "paidAt" TIMESTAMP(3),
ADD COLUMN     "paymentStatus" "OrderPaymentStatus" NOT NULL DEFAULT 'UNPAID';

-- CreateTable
CREATE TABLE "merchant_accounts" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "ownerType" "MerchantAccountOwnerType" NOT NULL DEFAULT 'ORGANIZATION',
    "ownerBranchId" TEXT,
    "provider" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "environment" "MerchantAccountEnvironment" NOT NULL,
    "credentialSecretRef" TEXT NOT NULL,
    "branchEligibilityMode" "BranchEligibilityMode" NOT NULL DEFAULT 'ALL_BRANCHES',
    "allowedBranchIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "MerchantAccountStatus" NOT NULL DEFAULT 'ACTIVE',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "merchant_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_routing_policies" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "ownerType" "RoutingPolicyOwnerType" NOT NULL,
    "ownerBranchId" TEXT,
    "configurationMode" "RoutingConfigurationMode" NOT NULL,
    "selectionMode" "RoutingSelectionMode" NOT NULL,
    "routingStrategy" "RoutingStrategy" NOT NULL DEFAULT 'PRIORITY_AND_HEALTH',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_routing_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_routing_entries" (
    "id" TEXT NOT NULL,
    "policyId" TEXT NOT NULL,
    "merchantAccountId" TEXT NOT NULL,
    "priority" INTEGER NOT NULL,
    "customerSelectable" BOOLEAN NOT NULL DEFAULT true,
    "automaticEligible" BOOLEAN NOT NULL DEFAULT true,
    "enabled" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "payment_routing_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gateway_account_health" (
    "merchantAccountId" TEXT NOT NULL,
    "status" "GatewayHealthStatus" NOT NULL DEFAULT 'HEALTHY',
    "consecutiveFailures" INTEGER NOT NULL DEFAULT 0,
    "consecutiveSuccesses" INTEGER NOT NULL DEFAULT 0,
    "lastFailureAt" TIMESTAMP(3),
    "lastSuccessAt" TIMESTAMP(3),
    "lastFailureCode" TEXT,
    "circuitOpenUntil" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gateway_account_health_pkey" PRIMARY KEY ("merchantAccountId")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "pricingQuoteId" TEXT NOT NULL,
    "currency" "PaymentCurrency" NOT NULL DEFAULT 'TOMAN',
    "orderPayableAmountInToman" BIGINT NOT NULL,
    "gatewayFeeAmountInToman" BIGINT NOT NULL DEFAULT 0,
    "payableAmountInToman" BIGINT NOT NULL,
    "refundedAmountInToman" BIGINT NOT NULL DEFAULT 0,
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "idempotencyKey" TEXT NOT NULL,
    "requestFingerprint" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "succeededAt" TIMESTAMP(3),
    "succeededAttemptId" TEXT,
    "lateSettlement" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_attempts" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "merchantAccountId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "attemptNumber" INTEGER NOT NULL,
    "status" "PaymentAttemptStatus" NOT NULL DEFAULT 'CREATED',
    "currency" "PaymentCurrency" NOT NULL DEFAULT 'TOMAN',
    "amountInToman" BIGINT NOT NULL,
    "routingDecisionMode" "RoutingDecisionMode" NOT NULL,
    "callbackTokenHash" TEXT NOT NULL,
    "providerTransactionId" TEXT,
    "providerReference" TEXT,
    "redirectUrl" TEXT,
    "initiationStartedAt" TIMESTAMP(3),
    "initiatedAt" TIMESTAMP(3),
    "verifiedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "lastUnknownAt" TIMESTAMP(3),
    "nextReconcileAt" TIMESTAMP(3),
    "reconcileAttempts" INTEGER NOT NULL DEFAULT 0,
    "failureCode" TEXT,
    "failureMessage" TEXT,
    "lateSettlement" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_status_history" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "fromStatus" "PaymentStatus",
    "toStatus" "PaymentStatus" NOT NULL,
    "changedByActorType" "PaymentActorType" NOT NULL,
    "changedByUserId" TEXT,
    "reason" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refunds" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "paymentAttemptId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "merchantAccountId" TEXT NOT NULL,
    "providerTransactionId" TEXT NOT NULL,
    "providerRefundReference" TEXT,
    "sourceType" "RefundSourceType" NOT NULL,
    "sourceReferenceId" TEXT,
    "currency" "PaymentCurrency" NOT NULL DEFAULT 'TOMAN',
    "amountInToman" BIGINT NOT NULL,
    "status" "RefundStatus" NOT NULL DEFAULT 'REQUESTED',
    "idempotencyKey" TEXT NOT NULL,
    "requestFingerprint" TEXT NOT NULL,
    "reason" TEXT,
    "requestedByUserId" TEXT NOT NULL,
    "approvedByUserId" TEXT,
    "approvedAt" TIMESTAMP(3),
    "approvalNote" TEXT,
    "rejectedByUserId" TEXT,
    "rejectedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "manualReference" TEXT,
    "manualResolutionNote" TEXT,
    "manualResolvedByUserId" TEXT,
    "executionAttempts" INTEGER NOT NULL DEFAULT 0,
    "reconcileAttempts" INTEGER NOT NULL DEFAULT 0,
    "nextReconcileAt" TIMESTAMP(3),
    "failureCode" TEXT,
    "failureMessage" TEXT,
    "requestedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "refunds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refund_status_history" (
    "id" TEXT NOT NULL,
    "refundId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "fromStatus" "RefundStatus",
    "toStatus" "RefundStatus" NOT NULL,
    "changedByActorType" "PaymentActorType" NOT NULL,
    "changedByUserId" TEXT,
    "reason" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "refund_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_callback_inbox" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "merchantAccountId" TEXT NOT NULL,
    "paymentAttemptId" TEXT,
    "deduplicationKey" TEXT NOT NULL,
    "eventKind" TEXT NOT NULL,
    "sanitizedSummary" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_callback_inbox_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_outbox_events" (
    "id" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "schemaVersion" INTEGER NOT NULL DEFAULT 1,
    "aggregateType" TEXT NOT NULL,
    "aggregateId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "PaymentOutboxStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockedBy" TEXT,
    "lockedUntil" TIMESTAMP(3),
    "lastErrorCode" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "merchant_accounts_organizationId_status_environment_idx" ON "merchant_accounts"("organizationId", "status", "environment");

-- CreateIndex
CREATE INDEX "merchant_accounts_provider_environment_idx" ON "merchant_accounts"("provider", "environment");

-- CreateIndex
CREATE UNIQUE INDEX "merchant_accounts_org_provider_env_ref_key" ON "merchant_accounts"("organizationId", "provider", "environment", "credentialSecretRef");

-- CreateIndex
CREATE INDEX "payment_routing_policies_organizationId_idx" ON "payment_routing_policies"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "payment_routing_policies_org_default_key" ON "payment_routing_policies"("organizationId") WHERE ("ownerType" = 'ORGANIZATION');

-- CreateIndex
CREATE UNIQUE INDEX "payment_routing_policies_branch_key" ON "payment_routing_policies"("organizationId", "ownerBranchId") WHERE ("ownerType" = 'BRANCH' AND "ownerBranchId" IS NOT NULL);

-- CreateIndex
CREATE INDEX "payment_routing_entries_policyId_priority_idx" ON "payment_routing_entries"("policyId", "priority");

-- CreateIndex
CREATE UNIQUE INDEX "payment_routing_entries_policyId_merchantAccountId_key" ON "payment_routing_entries"("policyId", "merchantAccountId");

-- CreateIndex
CREATE INDEX "gateway_account_health_status_circuitOpenUntil_idx" ON "gateway_account_health"("status", "circuitOpenUntil");

-- CreateIndex
CREATE INDEX "payments_orderId_createdAt_idx" ON "payments"("orderId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "payments_organizationId_branchId_status_createdAt_idx" ON "payments"("organizationId", "branchId", "status", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "payments_customerId_createdAt_idx" ON "payments"("customerId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "payments_status_expiresAt_idx" ON "payments"("status", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "payments_org_idempotency_key" ON "payments"("organizationId", "idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "payments_active_order_key" ON "payments"("orderId") WHERE ("status" NOT IN ('FAILED', 'CANCELLED', 'EXPIRED'));

-- CreateIndex
CREATE INDEX "payment_attempts_status_nextReconcileAt_idx" ON "payment_attempts"("status", "nextReconcileAt");

-- CreateIndex
CREATE INDEX "payment_attempts_status_updatedAt_idx" ON "payment_attempts"("status", "updatedAt");

-- CreateIndex
CREATE INDEX "payment_attempts_merchantAccountId_createdAt_idx" ON "payment_attempts"("merchantAccountId", "createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "payment_attempts_paymentId_attemptNumber_key" ON "payment_attempts"("paymentId", "attemptNumber");

-- CreateIndex
CREATE UNIQUE INDEX "payment_attempts_active_payment_key" ON "payment_attempts"("paymentId") WHERE ("status" IN ('CREATED', 'INITIATION_PENDING', 'AWAITING_CUSTOMER', 'VERIFY_PENDING', 'UNKNOWN'));

-- CreateIndex
CREATE UNIQUE INDEX "payment_attempts_succeeded_payment_key" ON "payment_attempts"("paymentId") WHERE ("status" = 'SUCCEEDED');

-- CreateIndex
CREATE UNIQUE INDEX "payment_attempts_provider_tx_key" ON "payment_attempts"("provider", "merchantAccountId", "providerTransactionId") WHERE ("providerTransactionId" IS NOT NULL);

-- CreateIndex
CREATE INDEX "payment_status_history_paymentId_occurredAt_idx" ON "payment_status_history"("paymentId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "payment_status_history_paymentId_sequence_key" ON "payment_status_history"("paymentId", "sequence");

-- CreateIndex
CREATE INDEX "refunds_paymentId_status_idx" ON "refunds"("paymentId", "status");

-- CreateIndex
CREATE INDEX "refunds_organizationId_branchId_status_requestedAt_idx" ON "refunds"("organizationId", "branchId", "status", "requestedAt" DESC);

-- CreateIndex
CREATE INDEX "refunds_orderId_idx" ON "refunds"("orderId");

-- CreateIndex
CREATE INDEX "refunds_status_nextReconcileAt_idx" ON "refunds"("status", "nextReconcileAt");

-- CreateIndex
CREATE UNIQUE INDEX "refunds_org_idempotency_key" ON "refunds"("organizationId", "idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "refunds_source_key" ON "refunds"("paymentId", "sourceType", "sourceReferenceId") WHERE ("sourceReferenceId" IS NOT NULL);

-- CreateIndex
CREATE UNIQUE INDEX "refunds_provider_ref_key" ON "refunds"("provider", "merchantAccountId", "providerRefundReference") WHERE ("providerRefundReference" IS NOT NULL);

-- CreateIndex
CREATE INDEX "refund_status_history_refundId_occurredAt_idx" ON "refund_status_history"("refundId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "refund_status_history_refundId_sequence_key" ON "refund_status_history"("refundId", "sequence");

-- CreateIndex
CREATE INDEX "payment_callback_inbox_paymentAttemptId_receivedAt_idx" ON "payment_callback_inbox"("paymentAttemptId", "receivedAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "payment_callback_inbox_dedup_key" ON "payment_callback_inbox"("provider", "merchantAccountId", "deduplicationKey");

-- CreateIndex
CREATE INDEX "payment_outbox_events_status_nextAttemptAt_createdAt_idx" ON "payment_outbox_events"("status", "nextAttemptAt", "createdAt");

-- CreateIndex
CREATE INDEX "payment_outbox_events_status_lockedUntil_idx" ON "payment_outbox_events"("status", "lockedUntil");

-- CreateIndex
CREATE INDEX "payment_outbox_events_paymentId_occurredAt_idx" ON "payment_outbox_events"("paymentId", "occurredAt");

-- AddForeignKey
ALTER TABLE "payment_routing_entries" ADD CONSTRAINT "payment_routing_entries_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "payment_routing_policies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_routing_entries" ADD CONSTRAINT "payment_routing_entries_merchantAccountId_fkey" FOREIGN KEY ("merchantAccountId") REFERENCES "merchant_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gateway_account_health" ADD CONSTRAINT "gateway_account_health_merchantAccountId_fkey" FOREIGN KEY ("merchantAccountId") REFERENCES "merchant_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_attempts" ADD CONSTRAINT "payment_attempts_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "payments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_attempts" ADD CONSTRAINT "payment_attempts_merchantAccountId_fkey" FOREIGN KEY ("merchantAccountId") REFERENCES "merchant_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_status_history" ADD CONSTRAINT "payment_status_history_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "payments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_paymentAttemptId_fkey" FOREIGN KEY ("paymentAttemptId") REFERENCES "payment_attempts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_merchantAccountId_fkey" FOREIGN KEY ("merchantAccountId") REFERENCES "merchant_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_status_history" ADD CONSTRAINT "refund_status_history_refundId_fkey" FOREIGN KEY ("refundId") REFERENCES "refunds"("id") ON DELETE CASCADE ON UPDATE CASCADE;
