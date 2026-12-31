import { describe, expect, it, vi } from 'vitest';

import { PaginationProvider } from '../../../../shared/application/pagination/pagination.provider.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import { OrderItem } from '../../domain/entities/order-item.entity.js';
import { Order } from '../../domain/entities/order.entity.js';
import { ORDER_FULFILLMENT_TYPE } from '../../domain/types/order-fulfillment-type.type.js';
import {
  ORDER_PRICE_SOURCE,
  ORDER_ROUNDING_MODE,
  ORDER_TAX_CALCULATION_BASIS,
} from '../../domain/types/order-pricing-snapshot.type.js';
import { OrderBranchSnapshot } from '../../domain/value-objects/order-branch-snapshot.vo.js';
import { OrderCustomerContact } from '../../domain/value-objects/order-customer-contact.vo.js';
import { OrderFulfillmentDetails } from '../../domain/value-objects/order-fulfillment-details.vo.js';
import { OrderItemPricing } from '../../domain/value-objects/order-item-pricing.vo.js';
import { OrderPricingBreakdown } from '../../domain/value-objects/order-pricing-breakdown.vo.js';
import { OrderQuantity } from '../../domain/value-objects/order-quantity.vo.js';
import { OrderAuthorizationDeniedError } from '../errors/order-authorization-denied.error.js';
import { OrderBranchNotFoundError } from '../errors/order-branch-not-found.error.js';
import { OrderNotFoundError } from '../errors/order-not-found.error.js';
import type { OrderAuthorizationPort } from '../ports/order-authorization.port.js';
import type { OrderOrganizationBranchPort } from '../ports/order-organization-branch.port.js';
import type { OrderReadRepository } from '../ports/order-read.repository.port.js';
import type { OrderRepository } from '../ports/order.repository.port.js';
import { GetBranchOrderByIdHandler } from './get-branch-order-by-id/get-branch-order-by-id.handler.js';
import { GetBranchOrderByIdQuery } from './get-branch-order-by-id/get-branch-order-by-id.query.js';
import { GetCustomerOrderByIdHandler } from './get-customer-order-by-id/get-customer-order-by-id.handler.js';
import { GetCustomerOrderByIdQuery } from './get-customer-order-by-id/get-customer-order-by-id.query.js';
import { ListBranchOrdersHandler } from './list-branch-orders/list-branch-orders.handler.js';
import { ListBranchOrdersQuery } from './list-branch-orders/list-branch-orders.query.js';
import { ListCustomerOrdersHandler } from './list-customer-orders/list-customer-orders.handler.js';
import { ListCustomerOrdersQuery } from './list-customer-orders/list-customer-orders.query.js';
import { ListOrganizationOrdersHandler } from './list-organization-orders/list-organization-orders.handler.js';
import { ListOrganizationOrdersQuery } from './list-organization-orders/list-organization-orders.query.js';

function createSampleOrder(): Order {
  const qty = OrderQuantity.create(1);
  return Order.create({
    id: new UniqueId('order-1'),
    branchSnapshot: OrderBranchSnapshot.create({
      branchId: 'branch-1',
      organizationId: 'org-1',
      nameFa: 'شعبه ۱',
    }),
    customerId: 'customer-1',
    placedByUserId: 'customer-1',
    fulfillment: OrderFulfillmentDetails.create({
      type: ORDER_FULFILLMENT_TYPE.PICKUP,
      contact: OrderCustomerContact.create({ name: 'Ali' }),
    }),
    items: [
      OrderItem.create({
        lineOrder: 0,
        branchMenuItemId: 'bmi-1',
        menuItemId: 'mi-1',
        nameFa: 'پیتزا',
        quantity: qty,
        pricing: OrderItemPricing.create({
          basePriceInToman: 120_000,
          branchOverridePriceInToman: null,
          effectiveUnitPriceInToman: 120_000,
          priceSource: ORDER_PRICE_SOURCE.BASE_PRICE,
          quantity: qty,
          lineTotalInToman: 120_000,
          lineDiscountTotalInToman: 0,
          orderDiscountAllocatedInToman: 0,
          totalDiscountInToman: 0,
          discountedLineTotalInToman: 120_000,
        }),
      }),
    ],
    pricingSnapshot: OrderPricingBreakdown.create({
      pricingQuoteId: 'q-1',
      isPolicyConfigured: false,
      itemsSubtotalInToman: 120_000,
      lineDiscountsTotalInToman: 0,
      orderDiscountsTotalInToman: 0,
      discountsTotalInToman: 0,
      discountedItemsSubtotalInToman: 120_000,
      chargesTotalInToman: 0,
      taxRateBps: 0,
      taxCalculationBasis: ORDER_TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
      roundingMode: ORDER_ROUNDING_MODE.HALF_UP,
      taxableAmountInToman: 120_000,
      taxAmountInToman: 0,
      finalTotalInToman: 120_000,
      appliedCharges: [],
      appliedPromotions: [],
    }),
  });
}

describe('Order Queries Handlers (Unit)', () => {
  const sampleOrder = createSampleOrder();
  const paginationProvider = new PaginationProvider();

  function createDeps() {
    const orderRepository: OrderRepository = {
      findById: vi.fn().mockImplementation(async (id) =>
        id === sampleOrder.id ? sampleOrder : null,
      ),
      findByIdForUpdate: vi.fn().mockResolvedValue(null),
      findByOrderNumber: vi.fn(),
      findByIdempotencyKey: vi.fn(),
      findBySourceCartId: vi.fn(),
      save: vi.fn(),
      update: vi.fn(),
    };

    const orderReadRepository: OrderReadRepository = {
      findCustomerOrdersPage: vi
        .fn()
        .mockResolvedValue({ items: [], totalItems: 0 }),
      findOrganizationOrdersPage: vi
        .fn()
        .mockResolvedValue({ items: [], totalItems: 0 }),
      findBranchOrdersPage: vi
        .fn()
        .mockResolvedValue({ items: [], totalItems: 0 }),
    };

    const authorizationPort: OrderAuthorizationPort = {
      canReadOrganizationOrders: vi.fn().mockResolvedValue(true),
      canReadBranchOrders: vi.fn().mockResolvedValue(true),
      canManageBranchOrders: vi.fn().mockResolvedValue(true),
    };

    const organizationBranchPort: OrderOrganizationBranchPort = {
      findOrganizationById: vi
        .fn()
        .mockResolvedValue({ id: 'org-1', status: 'ACTIVE' }),
      findBranchById: vi.fn().mockResolvedValue({
        id: 'branch-1',
        organizationId: 'org-1',
        status: 'ACTIVE',
      }),
    };

    return {
      orderRepository,
      orderReadRepository,
      authorizationPort,
      organizationBranchPort,
    };
  }

  it('enforces customer ownership on GetCustomerOrderById', async () => {
    const deps = createDeps();
    const handler = new GetCustomerOrderByIdHandler(deps.orderRepository);

    const owned = await handler.execute(
      new GetCustomerOrderByIdQuery({
        customerId: 'customer-1',
        orderId: 'order-1',
      }),
    );
    expect(owned.id).toBe('order-1');

    await expect(
      handler.execute(
        new GetCustomerOrderByIdQuery({
          customerId: 'other-user',
          orderId: 'order-1',
        }),
      ),
    ).rejects.toThrow(OrderAuthorizationDeniedError);

    await expect(
      handler.execute(
        new GetCustomerOrderByIdQuery({
          customerId: 'customer-1',
          orderId: 'missing',
        }),
      ),
    ).rejects.toThrow(OrderNotFoundError);
  });

  it('enforces org/branch scoping and RBAC across branch and org queries', async () => {
    const deps = createDeps();
    const getBranchOrder = new GetBranchOrderByIdHandler(
      deps.orderRepository,
      deps.authorizationPort,
      deps.organizationBranchPort,
    );
    const listBranchOrders = new ListBranchOrdersHandler(
      deps.orderReadRepository,
      deps.authorizationPort,
      deps.organizationBranchPort,
      paginationProvider,
    );
    const listOrgOrders = new ListOrganizationOrdersHandler(
      deps.orderReadRepository,
      deps.authorizationPort,
      deps.organizationBranchPort,
      paginationProvider,
    );
    const listCustomerOrders = new ListCustomerOrdersHandler(
      deps.orderReadRepository,
      paginationProvider,
    );

    const found = await getBranchOrder.execute(
      new GetBranchOrderByIdQuery({
        actorUserId: 'manager-1',
        organizationId: 'org-1',
        branchId: 'branch-1',
        orderId: 'order-1',
      }),
    );
    expect(found.id).toBe('order-1');

    vi.mocked(deps.authorizationPort.canReadBranchOrders).mockResolvedValueOnce(
      false,
    );
    await expect(
      listBranchOrders.execute(
        new ListBranchOrdersQuery({
          actorUserId: 'unauthorized',
          organizationId: 'org-1',
          branchId: 'branch-1',
        }),
      ),
    ).rejects.toThrow(OrderAuthorizationDeniedError);

    vi.mocked(
      deps.organizationBranchPort.findBranchById,
    ).mockResolvedValueOnce({
      id: 'branch-other-org',
      organizationId: 'org-2',
      status: 'ACTIVE',
    });
    await expect(
      listOrgOrders.execute(
        new ListOrganizationOrdersQuery({
          actorUserId: 'owner-1',
          organizationId: 'org-1',
          branchId: 'branch-other-org',
        }),
      ),
    ).rejects.toThrow(OrderBranchNotFoundError);

    const customerPage = await listCustomerOrders.execute(
      new ListCustomerOrdersQuery({
        customerId: 'customer-1',
        page: 2,
        pageSize: 10,
      }),
    );
    expect(customerPage.pagination.page).toBe(2);
    expect(customerPage.pagination.pageSize).toBe(10);
  });
});
