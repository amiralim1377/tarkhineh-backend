import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CreateMenuCategoryHandler } from './create-menu-category.handler.js';
import { CreateMenuCategoryCommand } from './create-menu-category.command.js';
import { MenuCategory } from '../../../domain/entities/menu-category.js';
import { MenuCategoryActorRequiredError } from '../../errors/menu-category-actor-required.error.js';
import { MenuCategoryForbiddenError } from '../../errors/menu-category-forbidden.error.js';
import type { MenuCategoryPort } from '../../ports/menu-category.port.js';
import type { MenuCategoryCreationAuthorizationPort } from '../../ports/menu-category-creation-authorization.port.js';
import type { LoggerPort } from '../../../../../shared/application/ports/logger.port.js';

type CreateMenuCategoryInput = ConstructorParameters<
  typeof CreateMenuCategoryCommand
>[1];

const defaultInput: CreateMenuCategoryInput = {
  organizationId: 'organization-1',
  ownerBranchId: null,
  nameFa: 'دسته‌بندی تست',
  nameEn: 'Test Category',
  descriptionFa: 'توضیحات فارسی',
  descriptionEn: 'English description',
  imageId: 'image-1',
};

const createCommand = (
  actorUserId = 'user-1',
  input: Partial<CreateMenuCategoryInput> = {},
) =>
  new CreateMenuCategoryCommand(actorUserId, {
    ...defaultInput,
    ...input,
  });

describe('CreateMenuCategoryHandler', () => {
  let handler: CreateMenuCategoryHandler;

  const saveMock = vi.fn().mockResolvedValue(undefined);
  const authorizationMock = vi.fn().mockResolvedValue(true);

  const loggerMock = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };

  const menuCategoryPort = {
    save: saveMock,
  } as unknown as MenuCategoryPort;

  const authorizationPort = {
    canCreateMenuCategory: authorizationMock,
  } as unknown as MenuCategoryCreationAuthorizationPort;

  const loggerPort = loggerMock as unknown as LoggerPort;

  beforeEach(() => {
    vi.clearAllMocks();
    saveMock.mockResolvedValue(undefined);
    authorizationMock.mockResolvedValue(true);

    handler = new CreateMenuCategoryHandler(
      menuCategoryPort,
      authorizationPort,
      loggerPort,
    );
  });

  describe('Actor validation', () => {
    it('should throw an error when actor ID is empty', async () => {
      await expect(handler.execute(createCommand(''))).rejects.toBeInstanceOf(
        MenuCategoryActorRequiredError,
      );

      expect(authorizationMock).not.toHaveBeenCalled();
      expect(saveMock).not.toHaveBeenCalled();
      expect(loggerMock.info).not.toHaveBeenCalled();
    });

    it('should throw an error when actor ID contains only whitespace', async () => {
      await expect(
        handler.execute(createCommand('   ')),
      ).rejects.toBeInstanceOf(MenuCategoryActorRequiredError);

      expect(authorizationMock).not.toHaveBeenCalled();
      expect(saveMock).not.toHaveBeenCalled();
      expect(loggerMock.info).not.toHaveBeenCalled();
    });
  });

  describe('Authorization', () => {
    it('should check organization-level permission for an organization-owned category', async () => {
      await handler.execute(
        createCommand('user-1', {
          ownerBranchId: null,
        }),
      );

      expect(authorizationMock).toHaveBeenCalledWith({
        actorUserId: 'user-1',
        organizationId: 'organization-1',
        ownerBranchId: null,
      });
    });

    it('should check permission for the requested branch', async () => {
      await handler.execute(
        createCommand('user-1', {
          ownerBranchId: 'branch-1',
        }),
      );

      expect(authorizationMock).toHaveBeenCalledWith({
        actorUserId: 'user-1',
        organizationId: 'organization-1',
        ownerBranchId: 'branch-1',
      });
    });

    it('should throw an error when the actor is not authorized', async () => {
      authorizationMock.mockResolvedValue(false);

      await expect(handler.execute(createCommand())).rejects.toBeInstanceOf(
        MenuCategoryForbiddenError,
      );

      expect(saveMock).not.toHaveBeenCalled();
      expect(loggerMock.info).not.toHaveBeenCalled();
    });
  });

  describe('Entity creation and persistence', () => {
    it('should create and persist a menu category', async () => {
      await handler.execute(
        createCommand('user-1', {
          ownerBranchId: 'branch-1',
        }),
      );

      expect(saveMock).toHaveBeenCalledTimes(1);

      const savedCategory = saveMock.mock.calls[0]?.[0];

      expect(savedCategory).toBeInstanceOf(MenuCategory);
      expect(savedCategory.organizationId).toBe('organization-1');
      expect(savedCategory.ownerBranchId).toBe('branch-1');
      expect(savedCategory.nameFa).toBe('دسته‌بندی تست');
      expect(savedCategory.nameEn).toBe('Test Category');
    });

    it('should persist the category only after authorization succeeds', async () => {
      authorizationMock.mockResolvedValue(false);

      await expect(handler.execute(createCommand())).rejects.toBeInstanceOf(
        MenuCategoryForbiddenError,
      );

      expect(authorizationMock).toHaveBeenCalledTimes(1);
      expect(saveMock).not.toHaveBeenCalled();
    });

    it('should not log success when persistence fails', async () => {
      saveMock.mockRejectedValueOnce(new Error('Database unavailable'));

      await expect(handler.execute(createCommand())).rejects.toThrow(
        'Database unavailable',
      );

      expect(loggerMock.info).not.toHaveBeenCalled();
    });
  });

  describe('Logging', () => {
    it('should log the successful category creation', async () => {
      await handler.execute(
        createCommand('user-1', {
          ownerBranchId: 'branch-1',
        }),
      );

      expect(loggerMock.info).toHaveBeenCalledTimes(1);
      expect(loggerMock.info).toHaveBeenCalledWith(
        'Menu category created',
        expect.objectContaining({
          event: 'menu.category.created',
          context: 'menu',
          organizationId: 'organization-1',
          ownerBranchId: 'branch-1',
          actorUserId: 'user-1',
        }),
      );

      const savedCategory = saveMock.mock.calls[0]?.[0];

      expect(loggerMock.info).toHaveBeenCalledWith(
        'Menu category created',
        expect.objectContaining({
          menuCategoryId: savedCategory.id,
        }),
      );
    });
  });

  describe('Result', () => {
    it('should return the newly created category ID', async () => {
      const result = await handler.execute(createCommand());

      const savedCategory = saveMock.mock.calls[0]?.[0];

      expect(result).toEqual({
        menuCategoryId: savedCategory.id,
      });
    });
  });
});
