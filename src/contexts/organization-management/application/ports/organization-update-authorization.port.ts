export const ORGANIZATION_UPDATE_AUTHORIZATION_PORT = Symbol(
  'ORGANIZATION_UPDATE_AUTHORIZATION_PORT',
);

export interface OrganizationUpdateAuthorizationPort {
  canUpdateOrganization(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
  }): Promise<boolean>;
}
