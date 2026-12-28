import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { SharedModule } from '../../shared/shared.module.js';
import { AccessControlModule } from '../access-control/access-control.module.js';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { OutboundEmailModule } from '../outbound-email/outbound-email.module.js';
import { ORGANIZATION_BRANCH_LOOKUP } from './contracts/organization-branch-lookup.contract.js';
import { PrismaOrganizationBranchLookupRepository } from './infrastructure/persistence/prisma-organization-branch-lookup.repository.js';
import { AcceptMembershipInvitationHandler } from './application/commands/accept-membership-invitation/accept-membership-invitation.handler.js';
import { ActivateBranchMemberHandler } from './application/commands/activate-branch-member/activate-branch-member.handler.js';
import { ActivateBranchHandler } from './application/commands/activate-branch/activate-branch.handler.js';
import { ActivateOrganizationMemberHandler } from './application/commands/activate-organization-member/activate-organization-member.handler.js';
import { ActivateOrganizationHandler } from './application/commands/activate-organization/activate-organization.handler.js';
import { AddBranchMemberHandler } from './application/commands/add-branch-member/add-branch-member.handler.js';
import { AddOrganizationMemberHandler } from './application/commands/add-organization-member/add-organization-member.handler.js';
import { CreateBranchHandler } from './application/commands/create-branch/create-branch.handler.js';
import { CreateMembershipInvitationCommandHandler } from './application/commands/create-membership-invitation/create-membership-invitation.handler.js';
import { CreateOrganizationHandler } from './application/commands/create-organization/create-organization.handler.js';
import { DeactivateBranchHandler } from './application/commands/deactivate-branch/deactivate-branch.handler.js';
import { RemoveBranchMemberHandler } from './application/commands/remove-branch-member/remove-branch-member.handler.js';
import { RemoveOrganizationMemberHandler } from './application/commands/remove-organization-member/remove-organization-member.handler.js';
import { RevokeMembershipInvitationHandler } from './application/commands/revoke-membership-invitation/revoke-membership-invitation.handler.js';
import { SetBranchWorkingHoursHandler } from './application/commands/set-branch-working-hours/set-branch-working-hours.handler.js';
import { SuspendBranchMemberHandler } from './application/commands/suspend-branch-member/suspend-branch-member.handler.js';
import { SuspendOrganizationMemberHandler } from './application/commands/suspend-organization-member/suspend-organization-member.handler.js';
import { SuspendOrganizationHandler } from './application/commands/suspend-organization/suspend-organization.handler.js';
import { TransferOrganizationOwnershipHandler } from './application/commands/transfer-organization-ownership/transfer-organization-ownership.handler.js';
import { UpdateBranchHandler } from './application/commands/update-branch/update-branch.handler.js';
import { UpdateOrganizationHandler } from './application/commands/update-organization/update-organization.handler.js';
import { BRANCH_CREATION_AUTHORIZATION_PORT } from './application/ports/branch-creation-authorization.port.js';
import { BRANCH_MEMBER_ADDITION_AUTHORIZATION_PORT } from './application/ports/branch-member-addition-authorization.port.js';
import { BRANCH_MEMBER_ADDITION_UNIT_OF_WORK } from './application/ports/branch-member-addition-unit-of-work.port.js';
import { BRANCH_MEMBER_MANAGEMENT_AUTHORIZATION_PORT } from './application/ports/branch-member-management-authorization.port.js';
import { BRANCH_MEMBERSHIP_READ_PORT } from './application/ports/branch-membership-read.port.js';
import { BRANCH_MEMBERSHIP_PORT } from './application/ports/branch-membership.port.js';
import { BRANCH_READ_AUTHORIZATION_PORT } from './application/ports/branch-read-authorization.port.js';
import { BRANCH_READ_PORT } from './application/ports/branch-read.port.js';
import { BRANCH_STATUS_AUTHORIZATION_PORT } from './application/ports/branch-status-authorization.port.js';
import { BRANCH_UPDATE_AUTHORIZATION_PORT } from './application/ports/branch-update-authorization.port.js';
import { BRANCH_WORKING_HOURS_PORT } from './application/ports/branch-working-hours.port.js';
import { BRANCH_REPOSITORY } from './application/ports/branch.repository.js';
import { MEMBERSHIP_INVITATION_ACCEPTANCE_UNIT_OF_WORK } from './application/ports/membership-invitation-acceptance-unit-of-work.port.js';
import { MEMBERSHIP_INVITATION_AUTHORIZATION_PORT } from './application/ports/membership-invitation-authorization.port.js';
import { MEMBERSHIP_INVITATION_READ_PORT } from './application/ports/membership-invitation-read.port.js';
import { MEMBERSHIP_INVITATION_PORT } from './application/ports/membership-invitation.port.js';
import { ORGANIZATION_LOOKUP_PORT } from './application/ports/organization-lookup.port.js';
import { ORGANIZATION_MANAGEMENT_UNIT_OF_WORK } from './application/ports/organization-management-unit-of-work.port.js';
import { ORGANIZATION_MEMBER_ADDITION_AUTHORIZATION_PORT } from './application/ports/organization-member-addition-authorization.port.js';
import { ORGANIZATION_MEMBER_MANAGEMENT_AUTHORIZATION_PORT } from './application/ports/organization-member-management-authorization.port.js';
import { ORGANIZATION_MEMBERSHIP_READ_PORT } from './application/ports/organization-membership-read.port.js';
import { ORGANIZATION_MEMBERSHIP_PORT } from './application/ports/organization-membership.port.js';
import { ORGANIZATION_OWNERSHIP_UNIT_OF_WORK } from './application/ports/organization-ownership-unit-of-work.port.js';
import { ORGANIZATION_READ_AUTHORIZATION_PORT } from './application/ports/organization-read-authorization.port.js';
import { ORGANIZATION_READ_PORT } from './application/ports/organization-read.port.js';
import { ORGANIZATION_UPDATE_AUTHORIZATION_PORT } from './application/ports/organization-update-authorization.port.js';
import { ORGANIZATION_REPOSITORY } from './application/ports/organization.repository.js';
import { USER_IDENTITY_READER_PORT } from './application/ports/user-identity-reader.port.js';
import { GetBranchByIdHandler } from './application/queries/get-branch-by-id/get-branch-by-id.handler.js';
import { GetBranchMemberByIdHandler } from './application/queries/get-branch-member-by-id/get-branch-member-by-id.handler.js';
import { GetBranchMembersHandler } from './application/queries/get-branch-members/get-branch-members.handler.js';
import { GetBranchWorkingHoursHandler } from './application/queries/get-branch-working-hours/get-branch-working-hours.handler.js';
import { GetMembershipInvitationsHandler } from './application/queries/get-membership-invitations/get-membership-invitations.handler.js';
import { GetMyOrganizationsHandler } from './application/queries/get-my-organizations/get-my-organizations.handler.js';
import { GetOrganizationBranchesHandler } from './application/queries/get-organization-branches/get-organization-branches.handler.js';
import { GetOrganizationByIdHandler } from './application/queries/get-organization-by-id/get-organization-by-id.handler.js';
import { GetOrganizationMemberByIdHandler } from './application/queries/get-organization-member-by-id/get-organization-member-by-id.handler.js';
import { GetOrganizationMembersHandler } from './application/queries/get-organization-members/get-organization-members.handler.js';
import { AccessControlBranchCreationAuthorizationAdapter } from './infrastructure/authorization/access-control-branch-creation.adapter.js';
import { AccessControlBranchMemberAdditionAuthorizationAdapter } from './infrastructure/authorization/access-control-branch-member-addition-authorization.adapter.js';
import { AccessControlBranchMemberManagementAuthorizationAdapter } from './infrastructure/authorization/access-control-branch-member-management.adapter.js';
import { AccessControlBranchReadAuthorizationAdapter } from './infrastructure/authorization/access-control-branch-read.adapter.js';
import { AccessControlBranchStatusAuthorizationAdapter } from './infrastructure/authorization/access-control-branch-status.adapter.js';
import { AccessControlBranchUpdateAuthorizationAdapter } from './infrastructure/authorization/access-control-branch-update.adapter.js';
import { AccessControlMembershipInvitationAuthorizationAdapter } from './infrastructure/authorization/access-control-membership-invitation-authorization.adapter.js';
import { AccessControlOrganizationMemberAdditionAuthorizationAdapter } from './infrastructure/authorization/access-control-organization-member-addition.adapter.js';
import { AccessControlOrganizationMemberManagementAuthorizationAdapter } from './infrastructure/authorization/access-control-organization-member-management.adapter.js';
import { AccessControlOrganizationReadAuthorizationAdapter } from './infrastructure/authorization/access-control-organization-read.adapter.js';
import { AccessControlOrganizationUpdateAuthorizationAdapter } from './infrastructure/authorization/access-control-organization-update.adapter.js';
import { PrismaBranchMemberAdditionUnitOfWork } from './infrastructure/persistence/prisma-branch-member-addition.unit-of-work.js';
import { PrismaBranchMembershipReadRepository } from './infrastructure/persistence/prisma-branch-membership-read.repository.js';
import { PrismaBranchMembershipRepository } from './infrastructure/persistence/prisma-branch-membership.repository.js';
import { PrismaBranchReadRepository } from './infrastructure/persistence/prisma-branch-read.repository.js';
import { PrismaBranchWorkingHoursRepository } from './infrastructure/persistence/prisma-branch-working-hours.repository.js';
import { PrismaBranchRepository } from './infrastructure/persistence/prisma-branch.repository.js';
import { PrismaMembershipInvitationAcceptanceUnitOfWork } from './infrastructure/persistence/prisma-membership-invitation-acceptance.unit-of-work.js';
import { PrismaMembershipInvitationReadRepository } from './infrastructure/persistence/prisma-membership-invitation-read.repository.js';
import { PrismaMembershipInvitationRepository } from './infrastructure/persistence/prisma-membership-invitation.repository.js';
import { PrismaOrganizationLookupAdapter } from './infrastructure/persistence/prisma-organization-lookup.adapter.js';
import { PrismaOrganizationManagementUnitOfWork } from './infrastructure/persistence/prisma-organization-management.unit-of-work.js';
import { PrismaOrganizationMembershipReadRepository } from './infrastructure/persistence/prisma-organization-membership-read.repository.js';
import { PrismaOrganizationMembershipRepository } from './infrastructure/persistence/prisma-organization-membership.repository.js';
import { PrismaOrganizationOwnershipUnitOfWork } from './infrastructure/persistence/prisma-organization-ownership.unit-of-work.js';
import { PrismaOrganizationReadRepository } from './infrastructure/persistence/prisma-organization-read.repository.js';
import { PrismaOrganizationRepository } from './infrastructure/persistence/prisma-organization.repository.js';
import { PrismaUserIdentityReaderAdapter } from './infrastructure/persistence/prisma-user-identity-reader.adapter.js';
import { MembershipInvitationsController } from './presentation/http/controllers/membership-invitations.controller.js';
import { OrganizationBranchesController } from './presentation/http/controllers/organization-branches.controller.js';
import { OrganizationMembersController } from './presentation/http/controllers/organization-members.controller.js';
import { OrganizationsController } from './presentation/http/controllers/organizations.controller.js';

@Module({
  imports: [
    CqrsModule,
    PrismaModule,
    AccessControlModule,
    IdentityAccessModule,
    SharedModule,
    OutboundEmailModule,
  ],
  controllers: [
    OrganizationsController,
    OrganizationBranchesController,
    OrganizationMembersController,
    MembershipInvitationsController,
  ],
  providers: [
    // Organization Command Handlers
    CreateOrganizationHandler,
    UpdateOrganizationHandler,
    SuspendOrganizationHandler,
    ActivateOrganizationHandler,
    TransferOrganizationOwnershipHandler,
    // Branch Command Handlers
    CreateBranchHandler,
    UpdateBranchHandler,
    ActivateBranchHandler,
    DeactivateBranchHandler,
    SetBranchWorkingHoursHandler,
    // Organization Membership Command Handlers
    AddOrganizationMemberHandler,
    ActivateOrganizationMemberHandler,
    SuspendOrganizationMemberHandler,
    RemoveOrganizationMemberHandler,
    // Branch Membership Command Handlers
    AddBranchMemberHandler,
    ActivateBranchMemberHandler,
    SuspendBranchMemberHandler,
    RemoveBranchMemberHandler,
    // Membership Invitation Command Handlers
    CreateMembershipInvitationCommandHandler,
    AcceptMembershipInvitationHandler,
    RevokeMembershipInvitationHandler,
    // Query Handlers
    GetMyOrganizationsHandler,
    GetOrganizationByIdHandler,
    GetOrganizationBranchesHandler,
    GetBranchByIdHandler,
    GetBranchWorkingHoursHandler,
    GetOrganizationMembersHandler,
    GetOrganizationMemberByIdHandler,
    GetBranchMembersHandler,
    GetBranchMemberByIdHandler,
    GetMembershipInvitationsHandler,
    // Units of Work
    PrismaOrganizationManagementUnitOfWork,
    PrismaBranchMemberAdditionUnitOfWork,
    PrismaOrganizationOwnershipUnitOfWork,
    PrismaMembershipInvitationAcceptanceUnitOfWork,
    // Authorization Adapters
    AccessControlOrganizationReadAuthorizationAdapter,
    AccessControlOrganizationUpdateAuthorizationAdapter,
    AccessControlBranchCreationAuthorizationAdapter,
    AccessControlBranchUpdateAuthorizationAdapter,
    AccessControlBranchReadAuthorizationAdapter,
    AccessControlBranchStatusAuthorizationAdapter,
    AccessControlOrganizationMemberAdditionAuthorizationAdapter,
    AccessControlOrganizationMemberManagementAuthorizationAdapter,
    AccessControlBranchMemberAdditionAuthorizationAdapter,
    AccessControlBranchMemberManagementAuthorizationAdapter,
    AccessControlMembershipInvitationAuthorizationAdapter,

    // Cross-context Adapters
    PrismaOrganizationBranchLookupRepository,
    // Persistence & Read Ports
    {
      provide: ORGANIZATION_REPOSITORY,
      useClass: PrismaOrganizationRepository,
    },
    {
      provide: ORGANIZATION_LOOKUP_PORT,
      useClass: PrismaOrganizationLookupAdapter,
    },
    {
      provide: ORGANIZATION_READ_PORT,
      useClass: PrismaOrganizationReadRepository,
    },
    {
      provide: BRANCH_REPOSITORY,
      useClass: PrismaBranchRepository,
    },
    {
      provide: BRANCH_READ_PORT,
      useClass: PrismaBranchReadRepository,
    },
    {
      provide: BRANCH_WORKING_HOURS_PORT,
      useClass: PrismaBranchWorkingHoursRepository,
    },
    {
      provide: ORGANIZATION_MEMBERSHIP_PORT,
      useFactory: (prisma: PrismaService) =>
        new PrismaOrganizationMembershipRepository(prisma),
      inject: [PrismaService],
    },
    {
      provide: ORGANIZATION_MEMBERSHIP_READ_PORT,
      useClass: PrismaOrganizationMembershipReadRepository,
    },
    {
      provide: BRANCH_MEMBERSHIP_PORT,
      useFactory: (prisma: PrismaService) =>
        new PrismaBranchMembershipRepository(prisma),
      inject: [PrismaService],
    },
    {
      provide: BRANCH_MEMBERSHIP_READ_PORT,
      useClass: PrismaBranchMembershipReadRepository,
    },
    {
      provide: MEMBERSHIP_INVITATION_PORT,
      useFactory: (prisma: PrismaService) =>
        new PrismaMembershipInvitationRepository(prisma),
      inject: [PrismaService],
    },
    {
      provide: MEMBERSHIP_INVITATION_READ_PORT,
      useClass: PrismaMembershipInvitationReadRepository,
    },
    {
      provide: USER_IDENTITY_READER_PORT,
      useClass: PrismaUserIdentityReaderAdapter,
    },
    {
      provide: ORGANIZATION_MANAGEMENT_UNIT_OF_WORK,
      useExisting: PrismaOrganizationManagementUnitOfWork,
    },
    {
      provide: BRANCH_MEMBER_ADDITION_UNIT_OF_WORK,
      useExisting: PrismaBranchMemberAdditionUnitOfWork,
    },
    {
      provide: ORGANIZATION_OWNERSHIP_UNIT_OF_WORK,
      useExisting: PrismaOrganizationOwnershipUnitOfWork,
    },
    {
      provide: MEMBERSHIP_INVITATION_ACCEPTANCE_UNIT_OF_WORK,
      useExisting: PrismaMembershipInvitationAcceptanceUnitOfWork,
    },
    // Authorization Ports
    {
      provide: ORGANIZATION_READ_AUTHORIZATION_PORT,
      useExisting: AccessControlOrganizationReadAuthorizationAdapter,
    },
    {
      provide: ORGANIZATION_UPDATE_AUTHORIZATION_PORT,
      useExisting: AccessControlOrganizationUpdateAuthorizationAdapter,
    },
    {
      provide: BRANCH_CREATION_AUTHORIZATION_PORT,
      useExisting: AccessControlBranchCreationAuthorizationAdapter,
    },
    {
      provide: BRANCH_UPDATE_AUTHORIZATION_PORT,
      useExisting: AccessControlBranchUpdateAuthorizationAdapter,
    },
    {
      provide: BRANCH_READ_AUTHORIZATION_PORT,
      useExisting: AccessControlBranchReadAuthorizationAdapter,
    },
    {
      provide: BRANCH_STATUS_AUTHORIZATION_PORT,
      useExisting: AccessControlBranchStatusAuthorizationAdapter,
    },
    {
      provide: ORGANIZATION_MEMBER_ADDITION_AUTHORIZATION_PORT,
      useExisting: AccessControlOrganizationMemberAdditionAuthorizationAdapter,
    },
    {
      provide: ORGANIZATION_MEMBER_MANAGEMENT_AUTHORIZATION_PORT,
      useExisting:
        AccessControlOrganizationMemberManagementAuthorizationAdapter,
    },
    {
      provide: BRANCH_MEMBER_ADDITION_AUTHORIZATION_PORT,
      useExisting: AccessControlBranchMemberAdditionAuthorizationAdapter,
    },
    {
      provide: BRANCH_MEMBER_MANAGEMENT_AUTHORIZATION_PORT,
      useExisting: AccessControlBranchMemberManagementAuthorizationAdapter,
    },
    {
      provide: MEMBERSHIP_INVITATION_AUTHORIZATION_PORT,
      useExisting: AccessControlMembershipInvitationAuthorizationAdapter,
    },
    {
      provide: ORGANIZATION_BRANCH_LOOKUP,
      useExisting: PrismaOrganizationBranchLookupRepository,
    },
  ],
  exports: [ORGANIZATION_BRANCH_LOOKUP],
})
export class OrganizationManagementModule {}
