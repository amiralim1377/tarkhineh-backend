export const ORGANIZATION_MEMBER_MANAGEMENT_AUTHORIZATION_PORT = Symbol(
  'ORGANIZATION_MEMBER_MANAGEMENT_AUTHORIZATION_PORT',
);

export interface OrganizationMemberManagementAuthorizationPort {
  canReadOrganizationMembers(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
  }): Promise<boolean>;

  canUpdateOrganizationMember(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
  }): Promise<boolean>;

  canRemoveOrganizationMember(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
  }): Promise<boolean>;
}
