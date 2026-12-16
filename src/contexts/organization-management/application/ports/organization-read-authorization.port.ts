export const ORGANIZATION_READ_AUTHORIZATION_PORT = Symbol(
  'ORGANIZATION_READ_AUTHORIZATION_PORT',
);

export interface OrganizationReadAuthorizationPort {
  canReadOrganization(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
  }): Promise<boolean>;
}
