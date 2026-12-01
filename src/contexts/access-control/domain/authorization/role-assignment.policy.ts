import {
  PERMISSION_CODE,
  type PermissionCode,
} from '../permissions/permission-catalog.js';
import {
  ROLE_ASSIGNMENT_TARGET,
  ROLE_DEFINITION_SOURCE,
  type RoleAssignmentTarget,
} from '../roles/role.types.js';
import { Role } from '../roles/role.js';

export const ROLE_ASSIGNMENT_DECISION_REASON = {
  ALLOWED: 'ALLOWED',
  MANAGEMENT_PERMISSION_MISSING: 'MANAGEMENT_PERMISSION_MISSING',
  ROLE_NOT_ASSIGNABLE: 'ROLE_NOT_ASSIGNABLE',
  ROLE_ORGANIZATION_MISMATCH: 'ROLE_ORGANIZATION_MISMATCH',
  ROLE_ASSIGNMENT_TARGET_MISMATCH: 'ROLE_ASSIGNMENT_TARGET_MISMATCH',
} as const;

export type RoleAssignmentDecisionReason =
  (typeof ROLE_ASSIGNMENT_DECISION_REASON)[keyof typeof ROLE_ASSIGNMENT_DECISION_REASON];

export interface RoleAssignmentDecision {
  readonly allowed: boolean;
  readonly reasonCode: RoleAssignmentDecisionReason;
  readonly permissionCode?: PermissionCode;
}

export interface CanAssignRoleInput {
  readonly role: Role;
  readonly targetOrganizationId: string;
  readonly assignmentTarget: RoleAssignmentTarget;
  readonly actorEffectivePermissionCodes: readonly string[];
}

function allowed(): RoleAssignmentDecision {
  return {
    allowed: true,
    reasonCode: ROLE_ASSIGNMENT_DECISION_REASON.ALLOWED,
  };
}

function denied(
  reasonCode: RoleAssignmentDecisionReason,
  permissionCode?: PermissionCode,
): RoleAssignmentDecision {
  return {
    allowed: false,
    reasonCode,
    ...(permissionCode === undefined ? {} : { permissionCode }),
  };
}

/**
 * Administrative policy for User-to-Role assignment.
 *
 * It deliberately does not require the actor to hold the operational
 * Permissions contained in the Role. The assignment-management Permission
 * authorizes granting an already-defined Role within its target scope.
 *
 * This policy is pure: the Application layer supplies a current effective
 * Permission snapshot and owns all persistence/transaction boundaries.
 */
export class RoleAssignmentPolicy {
  requiredManagementPermission(
    assignmentTarget: RoleAssignmentTarget,
  ): PermissionCode {
    return assignmentTarget === ROLE_ASSIGNMENT_TARGET.ORGANIZATION
      ? PERMISSION_CODE.ORGANIZATION_ROLES_ASSIGN
      : PERMISSION_CODE.BRANCH_ROLES_ASSIGN;
  }

  canAssign(input: CanAssignRoleInput): RoleAssignmentDecision {
    const { role } = input;

    if (
      !(role instanceof Role) ||
      !role.canBeAssignedThroughGenericWorkflow()
    ) {
      return denied(ROLE_ASSIGNMENT_DECISION_REASON.ROLE_NOT_ASSIGNABLE);
    }

    if (role.getAssignmentTarget() !== input.assignmentTarget) {
      return denied(
        ROLE_ASSIGNMENT_DECISION_REASON.ROLE_ASSIGNMENT_TARGET_MISMATCH,
      );
    }

    if (
      role.getDefinitionSource() ===
        ROLE_DEFINITION_SOURCE.ORGANIZATION_DEFINED &&
      role.getOrganizationId() !== input.targetOrganizationId.trim()
    ) {
      return denied(
        ROLE_ASSIGNMENT_DECISION_REASON.ROLE_ORGANIZATION_MISMATCH,
      );
    }

    const requiredPermission = this.requiredManagementPermission(
      input.assignmentTarget,
    );

    if (
      !input.actorEffectivePermissionCodes.includes(requiredPermission)
    ) {
      return denied(
        ROLE_ASSIGNMENT_DECISION_REASON.MANAGEMENT_PERMISSION_MISSING,
        requiredPermission,
      );
    }

    return allowed();
  }
}
