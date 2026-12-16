import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { BranchNotFoundError } from '../../../src/contexts/organization-management/application/errors/branch-not-found.error.js';
import { BranchSlugAlreadyExistsError } from '../../../src/contexts/organization-management/application/errors/branch-slug-already-exists.error.js';
import { BRANCH_STATUS } from '../../../src/contexts/organization-management/contracts/lifecycle-status.contract.js';
import { Branch } from '../../../src/contexts/organization-management/domain/entities/branch.js';
import { WEEK_DAY } from '../../../src/contexts/organization-management/domain/types/week-day.js';
import { BranchWorkingSchedule } from '../../../src/contexts/organization-management/domain/value-objects/branch-working-schedule.vo.js';
import { PrismaBranchReadRepository } from '../../../src/contexts/organization-management/infrastructure/persistence/prisma-branch-read.repository.js';
import { PrismaBranchWorkingHoursRepository } from '../../../src/contexts/organization-management/infrastructure/persistence/prisma-branch-working-hours.repository.js';
import { PrismaBranchRepository } from '../../../src/contexts/organization-management/infrastructure/persistence/prisma-branch.repository.js';
import type { PrismaService } from '../../../src/prisma/prisma.service.js';
import { registerIdentityAccessIntegrationTestContext } from '../identity-access/identity-access-integration-test-context.js';
import { registerIntegrationTestInfrastructure } from '../infrastructure/testing/integration-test-infrastructure.js';
import { registerOrganizationIntegrationTestContext } from '../organization/organization-integration-test-context.js';

const infrastructure = registerIntegrationTestInfrastructure();
const identityContext =
  registerIdentityAccessIntegrationTestContext(infrastructure);
const organizationContext =
  registerOrganizationIntegrationTestContext(infrastructure);

describe('Branch & Working Hours Repositories (Integration)', () => {
  let branchRepository: PrismaBranchRepository;
  let branchReadRepository: PrismaBranchReadRepository;
  let branchWorkingHoursRepository: PrismaBranchWorkingHoursRepository;

  beforeEach(() => {
    const prisma = infrastructure.database.client as unknown as PrismaService;
    branchRepository = new PrismaBranchRepository(prisma);
    branchReadRepository = new PrismaBranchReadRepository(prisma);
    branchWorkingHoursRepository = new PrismaBranchWorkingHoursRepository(prisma);
  });

  function scheduleBranchCleanup(branchId: string) {
    infrastructure.cleanup.add(async () => {
      await infrastructure.database.client.branch.deleteMany({
        where: { id: branchId },
      });
    });
  }

  it('persists, queries, isolates by organization, updates, and enforces slug uniqueness for Branch', async () => {
    const owner = await identityContext.factories.user.create();
    const org1 = await organizationContext.factories.organization.create({
      ownerUserId: owner.id,
    });
    const org2 = await organizationContext.factories.organization.create({
      ownerUserId: owner.id,
    });

    const slug = `vanak-${randomUUID()}`;
    const branch = Branch.create({
      organizationId: org1.id,
      nameFa: 'شعبه ونک',
      nameEn: 'Vanak Branch',
      slug,
      phoneNumber: '+982188888888',
      addressFa: 'تهران، میدان ونک',
      addressEn: 'Vanak Square, Tehran',
      cityFa: 'تهران',
      cityEn: 'Tehran',
      postalCode: '1998765432',
      countryCode: 'IR',
      latitude: 35.7575,
      longitude: 51.4106,
      timeZoneId: 'Asia/Tehran',
    });

    scheduleBranchCleanup(branch.id);
    await branchRepository.save(branch);

    expect(await branchRepository.existsBySlug(org1.id, slug)).toBe(true);
    expect(await branchRepository.existsBySlug(org2.id, slug)).toBe(false);

    const foundInOrg1 = await branchRepository.findById(org1.id, branch.id);
    expect(foundInOrg1?.id).toBe(branch.id);
    expect(await branchRepository.findById(org2.id, branch.id)).toBeNull();

    branch.deactivate();
    branch.rename('شعبه ونک جدید', 'New Vanak');
    await branchRepository.update(branch);

    const readModel = await branchReadRepository.findById(org1.id, branch.id);
    expect(readModel?.nameFa).toBe('شعبه ونک جدید');
    expect(readModel?.status).toBe(BRANCH_STATUS.INACTIVE);

    const page = await branchReadRepository.findPage({
      organizationId: org1.id,
      status: BRANCH_STATUS.INACTIVE,
      search: 'Vanak',
      offset: 0,
      limit: 10,
    });
    expect(page.totalItems).toBe(1);
    expect(page.items[0]?.id).toBe(branch.id);

    const duplicateSlugBranch = Branch.create({
      organizationId: org1.id,
      nameFa: 'تکراری',
      slug,
      addressFa: 'آدرس',
      cityFa: 'تهران',
      countryCode: 'IR',
      timeZoneId: 'Asia/Tehran',
    });
    await expect(
      branchRepository.save(duplicateSlugBranch),
    ).rejects.toBeInstanceOf(BranchSlugAlreadyExistsError);
  });

  it('replaces and reads BranchWorkingSchedule cleanly in PostgreSQL with cross-tenant isolation', async () => {
    const owner = await identityContext.factories.user.create();
    const org1 = await organizationContext.factories.organization.create({
      ownerUserId: owner.id,
    });
    const org2 = await organizationContext.factories.organization.create({
      ownerUserId: owner.id,
    });
    const branch = await organizationContext.factories.branch.create({
      organizationId: org1.id,
    });

    const initialSchedule = BranchWorkingSchedule.create([
      {
        dayOfWeek: WEEK_DAY.FRIDAY,
        isClosed: true,
        periods: [],
      },
      {
        dayOfWeek: WEEK_DAY.SATURDAY,
        isClosed: false,
        periods: [
          { startMinute: 720, endMinute: 900, endsNextDay: false },
          { startMinute: 540, endMinute: 660, endsNextDay: false },
          { startMinute: 1320, endMinute: 60, endsNextDay: true },
        ],
      },
    ]);

    await branchWorkingHoursRepository.replaceSchedule(
      org1.id,
      branch.id,
      initialSchedule,
    );

    const loaded = await branchWorkingHoursRepository.findByBranchId(
      org1.id,
      branch.id,
    );
    expect(loaded).not.toBeNull();
    expect(loaded?.days.map((d) => d.dayOfWeek)).toEqual([
      WEEK_DAY.SATURDAY,
      WEEK_DAY.FRIDAY,
    ]);
    expect(loaded?.days[0]?.periods.map((p) => p.startMinute)).toEqual([
      540, 720, 1320,
    ]);
    expect(loaded?.days[1]?.isClosed).toBe(true);
    expect(loaded?.days[1]?.periods).toEqual([]);

    // Replace with new schedule and ensure old days/periods are removed.
    const nextSchedule = BranchWorkingSchedule.create([
      {
        dayOfWeek: WEEK_DAY.MONDAY,
        isClosed: false,
        periods: [{ startMinute: 600, endMinute: 1200, endsNextDay: false }],
      },
    ]);
    await branchWorkingHoursRepository.replaceSchedule(
      org1.id,
      branch.id,
      nextSchedule,
    );

    const reloaded = await branchWorkingHoursRepository.findByBranchId(
      org1.id,
      branch.id,
    );
    expect(reloaded?.days).toHaveLength(1);
    expect(reloaded?.days[0]?.dayOfWeek).toBe(WEEK_DAY.MONDAY);

    // Cross-tenant access denied/not found.
    expect(
      await branchWorkingHoursRepository.findByBranchId(org2.id, branch.id),
    ).toBeNull();
    await expect(
      branchWorkingHoursRepository.replaceSchedule(
        org2.id,
        branch.id,
        nextSchedule,
      ),
    ).rejects.toBeInstanceOf(BranchNotFoundError);
  });
});
