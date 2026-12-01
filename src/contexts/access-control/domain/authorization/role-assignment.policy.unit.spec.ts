import { describe, expect, it } from 'vitest';
import { PERMISSION_CODE } from '../permissions/permission-catalog.js';
import { Role } from '../roles/role.js';
import {
  ROLE_ASSIGNMENT_TARGET,
  ROLE_DEFINITION_SOURCE,
} from '../roles/role.types.js';
import { RoleAssignmentPolicy } from './role-assignment.policy.js';

const ORGANIZATION_ID = 'organization-1';
const policy = new RoleAssignmentPolicy();

function branchManagerRole(): Role {
  return Role.create({
    id: 'branch-manager-role',
    code: 'BRANCH_MANAGER',
    name: 'Branch Manager',
    definitionSource: ROLE_DEFINITION_SOURCE.SYSTEM,
    assignmentTarget: ROLE_ASSIGNMENT_TARGET.BRANCH,
    organizationId: null,
    isAssignable: true,
    permissionCodes: [
      PERMISSION_CODE.BRANCH_DASHBOARD_READ,
      PERMISSION_CODE.BRANCH_STAFF_INVITE,
    ],
  });
}

function organizationRole(): Role {
  return Role.create({
    id: 'organization-role',
    code: 'OPERATIONS_DEPUTY',
    name: 'Operations Deputy',
    definitionSource: ROLE_DEFINITION_SOURCE.ORGANIZATION_DEFINED,
    assignmentTarget: ROLE_ASSIGNMENT_TARGET.ORGANIZATION,
    organizationId: ORGANIZATION_ID,
    isAssignable: true,
    permissionCodes: [PERMISSION_CODE.ORGANIZATION_READ],
  });
}

describe('RoleAssignmentPolicy', () => {
  it('allows a Branch role assignment when the actor has assignment authority but none of the target role capabilities', () => {
    const role = branchManagerRole();

    const decision = policy.canAssign({
      role,
      targetOrganizationId: ORGANIZATION_ID,
      assignmentTarget: ROLE_ASSIGNMENT_TARGET.BRANCH,
      actorEffectivePermissionCodes: [PERMISSION_CODE.BRANCH_ROLES_ASSIGN],
    });

    expect(decision).toEqual({
      allowed: true,
      reasonCode: 'ALLOWED',
    });
  });

  it('requires branch assignment authority in the Branch target context', () => {
    const decision = policy.canAssign({
      role: branchManagerRole(),
      targetOrganizationId: ORGANIZATION_ID,
      assignmentTarget: ROLE_ASSIGNMENT_TARGET.BRANCH,
      actorEffectivePermissionCodes: [
        PERMISSION_CODE.ORGANIZATION_ROLES_ASSIGN,
      ],
    });

    expect(decision.allowed).toBe(false);
    expect(decision.reasonCode).toBe('MANAGEMENT_PERMISSION_MISSING');
    expect(decision.permissionCode).toBe(PERMISSION_CODE.BRANCH_ROLES_ASSIGN);
  });

  it('allows an Organization role assignment without requiring its operational permissions', () => {
    const decision = policy.canAssign({
      role: organizationRole(),
      targetOrganizationId: ORGANIZATION_ID,
      assignmentTarget: ROLE_ASSIGNMENT_TARGET.ORGANIZATION,
      actorEffectivePermissionCodes: [
        PERMISSION_CODE.ORGANIZATION_ROLES_ASSIGN,
      ],
    });

    expect(decision.allowed).toBe(true);
  });

  it('does not accept Organization assignment authority for a Branch role', () => {
    const decision = policy.canAssign({
      role: branchManagerRole(),
      targetOrganizationId: ORGANIZATION_ID,
      assignmentTarget: ROLE_ASSIGNMENT_TARGET.BRANCH,
      actorEffectivePermissionCodes: [
        PERMISSION_CODE.ORGANIZATION_ROLES_ASSIGN,
      ],
    });

    expect(decision.reasonCode).toBe('MANAGEMENT_PERMISSION_MISSING');
  });

  it('rejects a Role whose assignment target does not match the membership target', () => {
    const decision = policy.canAssign({
      role: branchManagerRole(),
      targetOrganizationId: ORGANIZATION_ID,
      assignmentTarget: ROLE_ASSIGNMENT_TARGET.ORGANIZATION,
      actorEffectivePermissionCodes: [
        PERMISSION_CODE.BRANCH_ROLES_ASSIGN,
        PERMISSION_CODE.ORGANIZATION_ROLES_ASSIGN,
      ],
    });

    expect(decision.reasonCode).toBe('ROLE_ASSIGNMENT_TARGET_MISMATCH');
  });

  it('rejects an Organization-defined Role from another Organization', () => {
    const decision = policy.canAssign({
      role: organizationRole(),
      targetOrganizationId: 'organization-2',
      assignmentTarget: ROLE_ASSIGNMENT_TARGET.ORGANIZATION,
      actorEffectivePermissionCodes: [
        PERMISSION_CODE.ORGANIZATION_ROLES_ASSIGN,
      ],
    });

    expect(decision.reasonCode).toBe('ROLE_ORGANIZATION_MISMATCH');
  });

  it('rejects a non-assignable reserved Role', () => {
    const role = Role.create({
      id: 'owner-role',
      code: 'ORGANIZATION_OWNER',
      name: 'Organization Owner',
      definitionSource: ROLE_DEFINITION_SOURCE.SYSTEM,
      assignmentTarget: ROLE_ASSIGNMENT_TARGET.ORGANIZATION,
      organizationId: null,
      isAssignable: false,
      permissionCodes: [],
    });

    const decision = policy.canAssign({
      role,
      targetOrganizationId: ORGANIZATION_ID,
      assignmentTarget: ROLE_ASSIGNMENT_TARGET.ORGANIZATION,
      actorEffectivePermissionCodes: [
        PERMISSION_CODE.ORGANIZATION_ROLES_ASSIGN,
      ],
    });

    expect(decision.reasonCode).toBe('ROLE_NOT_ASSIGNABLE');
  });
});
