import { beforeEach, describe, expect, it } from 'vitest';
import { AcceptMembershipInvitationCommand } from '../../../src/contexts/organization-management/application/commands/accept-membership-invitation/accept-membership-invitation.command.js';
import { AcceptMembershipInvitationHandler } from '../../../src/contexts/organization-management/application/commands/accept-membership-invitation/accept-membership-invitation.handler.js';
import { BranchMembershipAlreadyExistsError } from '../../../src/contexts/organization-management/application/errors/branch-membership-already-exists.error.js';
import { OrganizationMembershipAlreadyExistsError } from '../../../src/contexts/organization-management/application/errors/organization-membership-already-exists.error.js';
import { OrganizationMembershipNotActiveError } from '../../../src/contexts/organization-management/application/errors/organization-membership-not-active.error.js';
import { MEMBERSHIP_STATUS } from '../../../src/contexts/organization-management/contracts/lifecycle-status.contract.js';
import { BranchMembership } from '../../../src/contexts/organization-management/domain/entities/branch-membership.js';
import { MembershipInvitation } from '../../../src/contexts/organization-management/domain/entities/membership-invitation.js';
import { OrganizationMembership } from '../../../src/contexts/organization-management/domain/entities/organization-membership.js';
import { MEMBERSHIP_INVITATION_SCOPE } from '../../../src/contexts/organization-management/domain/types/membership-invitation-scope.js';
import { PrismaBranchMembershipReadRepository } from '../../../src/contexts/organization-management/infrastructure/persistence/prisma-branch-membership-read.repository.js';
import { PrismaBranchMembershipRepository } from '../../../src/contexts/organization-management/infrastructure/persistence/prisma-branch-membership.repository.js';
import { PrismaBranchRepository } from '../../../src/contexts/organization-management/infrastructure/persistence/prisma-branch.repository.js';
import { PrismaMembershipInvitationAcceptanceUnitOfWork } from '../../../src/contexts/organization-management/infrastructure/persistence/prisma-membership-invitation-acceptance.unit-of-work.js';
import { PrismaMembershipInvitationReadRepository } from '../../../src/contexts/organization-management/infrastructure/persistence/prisma-membership-invitation-read.repository.js';
import { PrismaMembershipInvitationRepository } from '../../../src/contexts/organization-management/infrastructure/persistence/prisma-membership-invitation.repository.js';
import { PrismaOrganizationLookupAdapter } from '../../../src/contexts/organization-management/infrastructure/persistence/prisma-organization-lookup.adapter.js';
import { PrismaOrganizationMembershipReadRepository } from '../../../src/contexts/organization-management/infrastructure/persistence/prisma-organization-membership-read.repository.js';
import { PrismaOrganizationMembershipRepository } from '../../../src/contexts/organization-management/infrastructure/persistence/prisma-organization-membership.repository.js';
import { PrismaUserIdentityReaderAdapter } from '../../../src/contexts/organization-management/infrastructure/persistence/prisma-user-identity-reader.adapter.js';
import type { PrismaService } from '../../../src/prisma/prisma.service.js';
import { PrismaTransactionRunner } from '../../../src/prisma/transaction/prisma-transaction-runner.js';
import { CryptoSecureTokenFactory } from '../../../src/shared/infrastructure/security/crypto-secure-token.factory.js';
import { registerIdentityAccessIntegrationTestContext } from '../identity-access/identity-access-integration-test-context.js';
import { registerIntegrationTestInfrastructure } from '../infrastructure/testing/integration-test-infrastructure.js';
import { registerOrganizationIntegrationTestContext } from '../organization/organization-integration-test-context.js';

const infrastructure = registerIntegrationTestInfrastructure();
const identityContext =
  registerIdentityAccessIntegrationTestContext(infrastructure);
const organizationContext =
  registerOrganizationIntegrationTestContext(infrastructure);

describe('Memberships & Invitation Acceptance Persistence (Integration)', () => {
  let orgMembershipRepository: PrismaOrganizationMembershipRepository;
  let orgMembershipReadRepository: PrismaOrganizationMembershipReadRepository;
  let branchMembershipRepository: PrismaBranchMembershipRepository;
  let branchMembershipReadRepository: PrismaBranchMembershipReadRepository;
  let invitationRepository: PrismaMembershipInvitationRepository;
  let invitationReadRepository: PrismaMembershipInvitationReadRepository;
  let acceptInvitationHandler: AcceptMembershipInvitationHandler;
  const tokenFactory = new CryptoSecureTokenFactory();

  beforeEach(() => {
    const prisma = infrastructure.database.client as unknown as PrismaService;
    const txRunner = new PrismaTransactionRunner(prisma);

    orgMembershipRepository = new PrismaOrganizationMembershipRepository(prisma);
    orgMembershipReadRepository = new PrismaOrganizationMembershipReadRepository(
      prisma,
    );
    branchMembershipRepository = new PrismaBranchMembershipRepository(prisma);
    branchMembershipReadRepository = new PrismaBranchMembershipReadRepository(
      prisma,
    );
    invitationRepository = new PrismaMembershipInvitationRepository(prisma);
    invitationReadRepository = new PrismaMembershipInvitationReadRepository(
      prisma,
    );

    const acceptanceUow = new PrismaMembershipInvitationAcceptanceUnitOfWork(
      txRunner,
    );
    acceptInvitationHandler = new AcceptMembershipInvitationHandler(
      acceptanceUow,
      new PrismaOrganizationLookupAdapter(prisma),
      new PrismaBranchRepository(prisma),
      new PrismaUserIdentityReaderAdapter(prisma),
      tokenFactory,
    );
  });

  function scheduleOrgMembershipsAndInvitationsCleanup(organizationId: string) {
    infrastructure.cleanup.add(async () => {
      const client = infrastructure.database.client;
      await client.branchMembership.deleteMany({ where: { organizationId } });
      await client.membershipInvitation.deleteMany({
        where: { organizationId },
      });
      await client.organizationMembership.deleteMany({
        where: { organizationId },
      });
    });
  }

  it('persists, reads, updates, and enforces uniqueness on OrganizationMembership and BranchMembership', async () => {
    const owner = await identityContext.factories.user.create();
    const memberUser = await identityContext.factories.user.create();
    const org = await organizationContext.factories.organization.create({
      ownerUserId: owner.id,
    });
    const branch = await organizationContext.factories.branch.create({
      organizationId: org.id,
    });
    scheduleOrgMembershipsAndInvitationsCleanup(org.id);

    const orgMembership = OrganizationMembership.create({
      organizationId: org.id,
      userId: memberUser.id,
      status: MEMBERSHIP_STATUS.ACTIVE,
    });
    await orgMembershipRepository.save(orgMembership);

    const duplicateOrgMembership = OrganizationMembership.create({
      organizationId: org.id,
      userId: memberUser.id,
      status: MEMBERSHIP_STATUS.ACTIVE,
    });
    await expect(
      orgMembershipRepository.save(duplicateOrgMembership),
    ).rejects.toBeInstanceOf(OrganizationMembershipAlreadyExistsError);

    const orgMemberPage = await orgMembershipReadRepository.findPage({
      organizationId: org.id,
      status: MEMBERSHIP_STATUS.ACTIVE,
      search: memberUser.email!,
      offset: 0,
      limit: 10,
    });
    expect(orgMemberPage.totalItems).toBe(1);
    expect(orgMemberPage.items[0]?.id).toBe(orgMembership.id);

    const branchMembership = BranchMembership.create({
      organizationId: org.id,
      branchId: branch.id,
      organizationMembershipId: orgMembership.id,
      status: MEMBERSHIP_STATUS.ACTIVE,
    });
    await branchMembershipRepository.save(branchMembership);

    const duplicateBranchMembership = BranchMembership.create({
      organizationId: org.id,
      branchId: branch.id,
      organizationMembershipId: orgMembership.id,
      status: MEMBERSHIP_STATUS.ACTIVE,
    });
    await expect(
      branchMembershipRepository.save(duplicateBranchMembership),
    ).rejects.toBeInstanceOf(BranchMembershipAlreadyExistsError);

    const branchMemberPage = await branchMembershipReadRepository.findPage({
      organizationId: org.id,
      branchId: branch.id,
      offset: 0,
      limit: 10,
    });
    expect(branchMemberPage.totalItems).toBe(1);
    expect(branchMemberPage.items[0]?.id).toBe(branchMembership.id);
    expect(branchMemberPage.items[0]?.userId).toBe(memberUser.id);
  });

  it('atomically accepts a branch invitation, activates memberships, and rolls back if existing membership is suspended', async () => {
    const owner = await identityContext.factories.user.create();
    const invitee = await identityContext.factories.user.create();
    await infrastructure.database.client.user.update({
      where: { id: invitee.id },
      data: { emailVerifiedAt: new Date() },
    });

    const org = await organizationContext.factories.organization.create({
      ownerUserId: owner.id,
    });
    const branch = await organizationContext.factories.branch.create({
      organizationId: org.id,
    });
    scheduleOrgMembershipsAndInvitationsCleanup(org.id);

    const { rawToken, tokenHash } = tokenFactory.create();
    const invitation = MembershipInvitation.create({
      organizationId: org.id,
      branchId: branch.id,
      scope: MEMBERSHIP_INVITATION_SCOPE.BRANCH,
      email: invitee.email!,
      tokenHash,
      expiresAt: new Date(Date.now() + 86_400_000),
      inviterUserId: owner.id,
    });
    await invitationRepository.save(invitation);

    const invitationsPage = await invitationReadRepository.findPage({
      organizationId: org.id,
      branchId: branch.id,
      scope: MEMBERSHIP_INVITATION_SCOPE.BRANCH,
      status: 'PENDING',
      offset: 0,
      limit: 10,
    });
    expect(invitationsPage.totalItems).toBe(1);

    const acceptResult = await acceptInvitationHandler.execute(
      new AcceptMembershipInvitationCommand(invitee.id, rawToken),
    );

    expect(acceptResult.organizationId).toBe(org.id);
    expect(acceptResult.branchId).toBe(branch.id);
    expect(acceptResult.branchMembershipId).toEqual(expect.any(String));

    const persistedInvitation = await invitationRepository.findById(
      org.id,
      invitation.id,
    );
    expect(persistedInvitation?.status).toBe('ACCEPTED');

    // Now test atomic rollback on suspended existing org membership.
    const suspendedUser = await identityContext.factories.user.create();
    await infrastructure.database.client.user.update({
      where: { id: suspendedUser.id },
      data: { emailVerifiedAt: new Date() },
    });
    const suspendedMembership = OrganizationMembership.create({
      organizationId: org.id,
      userId: suspendedUser.id,
      status: MEMBERSHIP_STATUS.SUSPENDED,
    });
    await orgMembershipRepository.save(suspendedMembership);

    const rollbackToken = tokenFactory.create();
    const rollbackInvitation = MembershipInvitation.create({
      organizationId: org.id,
      scope: MEMBERSHIP_INVITATION_SCOPE.ORGANIZATION,
      email: suspendedUser.email!,
      tokenHash: rollbackToken.tokenHash,
      expiresAt: new Date(Date.now() + 86_400_000),
      inviterUserId: owner.id,
    });
    await invitationRepository.save(rollbackInvitation);

    await expect(
      acceptInvitationHandler.execute(
        new AcceptMembershipInvitationCommand(
          suspendedUser.id,
          rollbackToken.rawToken,
        ),
      ),
    ).rejects.toBeInstanceOf(OrganizationMembershipNotActiveError);

    const reloadedRollbackInvitation = await invitationRepository.findById(
      org.id,
      rollbackInvitation.id,
    );
    expect(reloadedRollbackInvitation?.status).toBe('PENDING');
  });
});
