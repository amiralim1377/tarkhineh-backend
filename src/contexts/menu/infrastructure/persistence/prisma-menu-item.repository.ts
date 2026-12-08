import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { Prisma } from '../../../../generated/prisma/client.js';
import type { MenuItemPort } from '../../application/ports/menu-item.port.js';
import { MenuItem } from '../../domain/entities/menu-item.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { PrismaMenuItemMapper } from './mappers/prisma-menu-item.mapper.js';

type MenuItemPrismaClient = Pick<Prisma.TransactionClient, 'menuItem'>;

@Injectable()
export class PrismaMenuItemRepository implements MenuItemPort {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: MenuItemPrismaClient,
  ) {}

  async findById(
    organizationId: string,
    menuItemId: string,
  ): Promise<MenuItem | null> {
    let menuItemRecord;

    try {
      menuItemRecord = await this.prisma.menuItem.findUnique({
        where: {
          id_organizationId: {
            id: menuItemId,
            organizationId,
          },
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      ) {
        throw error;
      }

      throw normalizePrismaError(error);
    }

    if (!menuItemRecord) {
      return null;
    }

    return PrismaMenuItemMapper.toDomain(menuItemRecord);
  }

  async save(menuItem: MenuItem): Promise<void> {
    const data = PrismaMenuItemMapper.toPersistence(menuItem);

    try {
      await this.prisma.menuItem.create({
        data,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      ) {
        throw error;
      }

      throw normalizePrismaError(error);
    }
  }

  async update(menuItem: MenuItem): Promise<void> {
    const data = PrismaMenuItemMapper.toPersistence(menuItem);

    try {
      await this.prisma.menuItem.update({
        where: {
          id_organizationId: {
            id: menuItem.id,
            organizationId: menuItem.organizationId,
          },
        },
        data: {
          nameFa: data.nameFa,
          nameEn: data.nameEn,
          descriptionFa: data.descriptionFa,
          descriptionEn: data.descriptionEn,
          imageId: data.imageId,
          basePrice: data.basePrice,
          status: data.status,
          updatedAt: data.updatedAt,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      ) {
        throw error;
      }

      throw normalizePrismaError(error);
    }
  }
}
