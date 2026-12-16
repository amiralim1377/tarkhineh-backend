import { Entity } from '../../../../shared/domain/entities/entity.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';

import {
  ORGANIZATION_MANAGEMENT_ERROR_CODE,
  InvalidOrganizationDataError,
} from '../errors/invalid-organization-data.error.js';

import {
  ORGANIZATION_STATUS,
  type OrganizationStatus,
} from '../types/lifecycle-status.js';

import { OrganizationSlug } from '../value-objects/organization-slug.vo.js';

const MAX_ORGANIZATION_NAME_LENGTH = 200;

// Input required to create a new organization.
export interface CreateOrganizationInput {
  readonly id?: string;
  readonly name: string;
  readonly slug: string;
  readonly ownerUserId: string;
}

// Data used to reconstruct an existing organization.
export interface OrganizationProps {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly ownerUserId: string;
  readonly status: OrganizationStatus;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

// Internal state of the Organization entity.
interface OrganizationState {
  readonly id: string;
  name: string;
  readonly slug: OrganizationSlug;
  ownerUserId: string;
  status: OrganizationStatus;
  readonly createdAt: Date;
  updatedAt: Date;
}

export class Organization extends Entity<UniqueId> {
  private constructor(private readonly props: OrganizationState) {
    super(new UniqueId(props.id));
  }

  // Factory method: creates a new organization.
  static create(input: CreateOrganizationInput): Organization {
    const organizationName = this.validateAndNormalizeName(input.name);
    const ownerUserId = this.validateAndNormalizeOwnerUserId(input.ownerUserId);

    const id = input.id?.trim();

    if (input.id !== undefined && !id) {
      throw new InvalidOrganizationDataError(
        ORGANIZATION_MANAGEMENT_ERROR_CODE.ORGANIZATION.ID_REQUIRED,
        'Organization ID is required.',
      );
    }

    const organizationId = new UniqueId(id);
    const organizationSlug = OrganizationSlug.create(input.slug);
    const now = new Date();

    const state: OrganizationState = {
      id: organizationId.getValue(),
      name: organizationName,
      slug: organizationSlug,
      ownerUserId,
      status: ORGANIZATION_STATUS.ACTIVE,
      createdAt: now,
      updatedAt: now,
    };

    return new Organization(state);
  }

  // Reconstitution method: restores an existing organization.
  static reconstitute(props: OrganizationProps): Organization {
    const id = props.id.trim();

    if (id.length === 0) {
      throw new InvalidOrganizationDataError(
        ORGANIZATION_MANAGEMENT_ERROR_CODE.ORGANIZATION.ID_REQUIRED,
        'Organization ID is required.',
      );
    }

    const organizationName = this.validateAndNormalizeName(props.name);
    const ownerUserId = this.validateAndNormalizeOwnerUserId(props.ownerUserId);

    if (
      props.status !== ORGANIZATION_STATUS.ACTIVE &&
      props.status !== ORGANIZATION_STATUS.SUSPENDED
    ) {
      throw new InvalidOrganizationDataError(
        ORGANIZATION_MANAGEMENT_ERROR_CODE.ORGANIZATION.STATUS_INVALID,
        'Organization status is invalid.',
      );
    }

    // Reconstruct the slug.
    const organizationSlug = OrganizationSlug.create(props.slug);

    // Persisted slug must already be in its canonical form.
    // Reconstitution must not silently change persisted values.
    if (organizationSlug.getValue() !== props.slug) {
      throw new InvalidOrganizationDataError(
        ORGANIZATION_MANAGEMENT_ERROR_CODE.ORGANIZATION.SLUG_INVALID,
        'Persisted organization slug is not in canonical format.',
      );
    }

    if (!this.hasValidTimestamps(props.createdAt, props.updatedAt)) {
      throw new InvalidOrganizationDataError(
        ORGANIZATION_MANAGEMENT_ERROR_CODE.ORGANIZATION.TIMESTAMPS_INVALID,
        'Organization timestamps are invalid.',
      );
    }

    const state: OrganizationState = {
      id,
      name: organizationName,
      slug: organizationSlug,
      ownerUserId,
      status: props.status,
      createdAt: new Date(props.createdAt),
      updatedAt: new Date(props.updatedAt),
    };

    return new Organization(state);
  }

  private static validateAndNormalizeName(name: string): string {
    if (typeof name !== 'string') {
      throw new InvalidOrganizationDataError(
        ORGANIZATION_MANAGEMENT_ERROR_CODE.ORGANIZATION.NAME_REQUIRED,
        'Organization name is required.',
      );
    }

    const normalizedName = name.trim();

    if (normalizedName.length === 0) {
      throw new InvalidOrganizationDataError(
        ORGANIZATION_MANAGEMENT_ERROR_CODE.ORGANIZATION.NAME_REQUIRED,
        'Organization name is required.',
      );
    }

    if (normalizedName.length > MAX_ORGANIZATION_NAME_LENGTH) {
      throw new InvalidOrganizationDataError(
        ORGANIZATION_MANAGEMENT_ERROR_CODE.ORGANIZATION.NAME_INVALID,
        `Organization name cannot exceed ${MAX_ORGANIZATION_NAME_LENGTH} characters.`,
      );
    }

    return normalizedName;
  }

  private static validateAndNormalizeOwnerUserId(ownerUserId: string): string {
    if (typeof ownerUserId !== 'string') {
      throw new InvalidOrganizationDataError(
        ORGANIZATION_MANAGEMENT_ERROR_CODE.ORGANIZATION.OWNER_REQUIRED,
        'Organization owner is required.',
      );
    }

    const normalizedOwnerUserId = ownerUserId.trim();

    if (normalizedOwnerUserId.length === 0) {
      throw new InvalidOrganizationDataError(
        ORGANIZATION_MANAGEMENT_ERROR_CODE.ORGANIZATION.OWNER_REQUIRED,
        'Organization owner is required.',
      );
    }

    return normalizedOwnerUserId;
  }

  private static hasValidTimestamps(createdAt: Date, updatedAt: Date): boolean {
    if (
      !(createdAt instanceof Date) ||
      Number.isNaN(createdAt.getTime()) ||
      !(updatedAt instanceof Date) ||
      Number.isNaN(updatedAt.getTime())
    ) {
      return false;
    }

    return createdAt.getTime() <= updatedAt.getTime();
  }

  // Getters
  get id(): string {
    return this.getId().getValue();
  }

  get name(): string {
    return this.props.name;
  }

  get slug(): string {
    return this.props.slug.getValue();
  }

  get ownerUserId(): string {
    return this.props.ownerUserId;
  }

  get status(): OrganizationStatus {
    return this.props.status;
  }

  get createdAt(): Date {
    return new Date(this.props.createdAt);
  }

  get updatedAt(): Date {
    return new Date(this.props.updatedAt);
  }

  // Domain behaviors
  rename(name: string): void {
    const normalizedName = Organization.validateAndNormalizeName(name);

    if (normalizedName === this.props.name) {
      return;
    }

    this.props.name = normalizedName;
    this.touch();
  }

  suspend(): boolean {
    if (this.props.status === ORGANIZATION_STATUS.SUSPENDED) {
      return false;
    }

    this.props.status = ORGANIZATION_STATUS.SUSPENDED;
    this.touch();

    return true;
  }

  activate(): boolean {
    if (this.props.status === ORGANIZATION_STATUS.ACTIVE) {
      return false;
    }

    this.props.status = ORGANIZATION_STATUS.ACTIVE;
    this.touch();

    return true;
  }

  transferOwnership(newOwnerUserId: string): boolean {
    const normalizedOwnerUserId =
      Organization.validateAndNormalizeOwnerUserId(newOwnerUserId);

    if (normalizedOwnerUserId === this.props.ownerUserId) {
      return false;
    }

    this.props.ownerUserId = normalizedOwnerUserId;
    this.touch();

    return true;
  }

  isActive(): boolean {
    return this.props.status === ORGANIZATION_STATUS.ACTIVE;
  }

  isSuspended(): boolean {
    return this.props.status === ORGANIZATION_STATUS.SUSPENDED;
  }

  isOwnedBy(userId: string): boolean {
    return this.props.ownerUserId === userId.trim();
  }

  private touch(): void {
    this.props.updatedAt = new Date();
  }
}
