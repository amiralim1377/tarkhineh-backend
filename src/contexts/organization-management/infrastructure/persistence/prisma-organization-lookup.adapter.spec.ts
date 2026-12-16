import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PrismaOrganizationLookupAdapter } from './prisma-organization-lookup.adapter.js';

describe('PrismaOrganizationLookupAdapter', () => {
  const prisma = {
    organization: {
      findUnique: vi.fn(),
    },
  };

  let repository: PrismaOrganizationLookupAdapter;

  beforeEach(() => {
    vi.clearAllMocks();
    repository = new PrismaOrganizationLookupAdapter(
      prisma as unknown as PrismaService,
    );
  });

  describe('findStatusById', () => {
    it('should find a organization-status by id and return status', async () => {
      // arrange
      const organizationId = 'organizationId-123';

      prisma.organization.findUnique.mockResolvedValue({
        status: 'ACTIVE',
      });

      //   ACT
      const actual = await repository.findStatusById(organizationId);

      expect(actual).toBe('ACTIVE');
      expect(prisma.organization.findUnique).toHaveBeenCalledTimes(1);

      expect(prisma.organization.findUnique).toHaveBeenCalledWith({
        where: {
          id: organizationId,
        },
        select: {
          status: true,
        },
      });
    });

    it('should return null when organization does not exist', async () => {
      prisma.organization.findUnique.mockResolvedValue(null);

      const actual = await repository.findStatusById('missing-org-id');

      expect(actual).toBeNull();
    });
  });

  describe('findSummaryById', () => {
    it('should find an organization summary by id and return id, name, and status', async () => {
      const organizationId = 'organizationId-123';

      prisma.organization.findUnique.mockResolvedValue({
        id: organizationId,
        name: 'Tarkhineh Group',
        status: 'ACTIVE',
      });

      const actual = await repository.findSummaryById(organizationId);

      expect(actual).toEqual({
        id: organizationId,
        name: 'Tarkhineh Group',
        status: 'ACTIVE',
      });
      expect(prisma.organization.findUnique).toHaveBeenCalledWith({
        where: {
          id: organizationId,
        },
        select: {
          id: true,
          name: true,
          status: true,
        },
      });
    });

    it('should return null when organization does not exist', async () => {
      prisma.organization.findUnique.mockResolvedValue(null);

      const actual = await repository.findSummaryById('missing-org-id');

      expect(actual).toBeNull();
    });
  });
});
