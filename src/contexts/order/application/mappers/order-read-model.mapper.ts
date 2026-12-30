import type { Order } from '../../domain/entities/order.entity.js';
import type { OrderDetailReadModel } from '../read-models/order.read-model.js';

export class OrderReadModelMapper {
  static toDetailReadModel(order: Order): OrderDetailReadModel {
    return {
      id: order.id,
      orderNumber: order.orderNumber.value,
      organizationId: order.organizationId,
      branchId: order.branchId,
      branch: {
        branchId: order.branchSnapshot.branchId,
        organizationId: order.branchSnapshot.organizationId,
        nameFa: order.branchSnapshot.nameFa,
        nameEn: order.branchSnapshot.nameEn,
      },
      customerId: order.customerId,
      placedByUserId: order.placedByUserId,
      sourceCartId: order.sourceCartId,
      status: order.status,
      paymentStatus: order.paymentStatus,
      paidAt: order.paidAt,
      fulfillment: {
        type: order.fulfillment.type,
        deliveryAddress: order.fulfillment.deliveryAddress
          ? {
              addressLine: order.fulfillment.deliveryAddress.addressLine,
              city: order.fulfillment.deliveryAddress.city,
              postalCode: order.fulfillment.deliveryAddress.postalCode,
              unit: order.fulfillment.deliveryAddress.unit,
              deliveryNotes: order.fulfillment.deliveryAddress.deliveryNotes,
            }
          : null,
        tableNumber: order.fulfillment.tableNumber,
        customerNote: order.fulfillment.customerNote,
        contact: {
          name: order.fulfillment.contact.name,
          phoneNumber: order.fulfillment.contact.phoneNumber,
        },
      },
      items: order.items.map((item) => ({
        id: item.id,
        lineOrder: item.lineOrder,
        branchMenuItemId: item.branchMenuItemId,
        menuItemId: item.menuItemId,
        nameFa: item.nameFa,
        nameEn: item.nameEn,
        imageId: item.imageId,
        quantity: item.quantity.value,
        basePriceInToman: item.pricing.basePrice.amountInToman,
        branchOverridePriceInToman:
          item.pricing.branchOverridePrice?.amountInToman ?? null,
        effectiveUnitPriceInToman:
          item.pricing.effectiveUnitPrice.amountInToman,
        priceSource: item.pricing.priceSource,
        lineTotalInToman: item.pricing.lineTotal.amountInToman,
        lineDiscountTotalInToman: item.pricing.lineDiscountTotal.amountInToman,
        orderDiscountAllocatedInToman:
          item.pricing.orderDiscountAllocated.amountInToman,
        totalDiscountInToman: item.pricing.totalDiscount.amountInToman,
        discountedLineTotalInToman:
          item.pricing.discountedLineTotal.amountInToman,
      })),
      pricing: {
        pricingQuoteId: order.pricingSnapshot.pricingQuoteId,
        isPolicyConfigured: order.pricingSnapshot.isPolicyConfigured,
        currency: order.pricingSnapshot.currency,
        itemsSubtotalInToman: order.pricingSnapshot.itemsSubtotal.amountInToman,
        lineDiscountsTotalInToman:
          order.pricingSnapshot.lineDiscountsTotal.amountInToman,
        orderDiscountsTotalInToman:
          order.pricingSnapshot.orderDiscountsTotal.amountInToman,
        discountsTotalInToman:
          order.pricingSnapshot.discountsTotal.amountInToman,
        discountedItemsSubtotalInToman:
          order.pricingSnapshot.discountedItemsSubtotal.amountInToman,
        chargesTotalInToman: order.pricingSnapshot.chargesTotal.amountInToman,
        taxRateBps: order.pricingSnapshot.taxRateBps,
        taxCalculationBasis: order.pricingSnapshot.taxCalculationBasis,
        roundingMode: order.pricingSnapshot.roundingMode,
        taxableAmountInToman: order.pricingSnapshot.taxableAmount.amountInToman,
        taxAmountInToman: order.pricingSnapshot.taxAmount.amountInToman,
        finalTotalInToman: order.pricingSnapshot.finalTotal.amountInToman,
        appliedCharges: order.pricingSnapshot.appliedCharges.map((charge) => ({
          code: charge.code,
          type: charge.type,
          label: charge.label,
          amountInToman: charge.amount.amountInToman,
          taxable: charge.taxable,
        })),
        appliedPromotions: order.pricingSnapshot.appliedPromotions.map(
          (promo) => ({
            promotionId: promo.promotionId,
            promotionName: promo.promotionName,
            promotionVersion: promo.promotionVersion,
            campaignId: promo.campaignId,
            campaignName: promo.campaignName,
            activationSource: promo.activationSource,
            couponId: promo.couponId,
            couponCode: promo.couponCode,
            targetType: promo.targetType,
            effectType: promo.effectType,
            percentageBps: promo.percentageBps,
            fixedAmountInToman: promo.fixedAmountInToman,
            applicationBasis: promo.applicationBasis,
            maxDiscountAmountInToman: promo.maxDiscountAmountInToman,
            priority: promo.priority,
            stackingMode: promo.stackingMode,
            exclusivityGroup: promo.exclusivityGroup,
            discountAmountInToman: promo.discountAmount.amountInToman,
            lineAllocations: promo.lineAllocations.map((allocation) => ({
              branchMenuItemId: allocation.branchMenuItemId,
              allocatedDiscountInToman:
                allocation.allocatedDiscount.amountInToman,
            })),
          }),
        ),
      },
      promotionReservationKey: order.promotionReservationKey,
      promotionReservationStatus: order.promotionReservationStatus,
      cancellation: order.cancellation
        ? {
            cancelledByActorType: order.cancellation.cancelledByActorType,
            cancelledByUserId: order.cancellation.cancelledByUserId,
            cancellationCategory: order.cancellation.cancellationCategory,
            reason: order.cancellation.reason,
            cancelledAt: order.cancellation.cancelledAt,
          }
        : null,
      statusHistory: order.statusHistory.map((entry) => ({
        fromStatus: entry.fromStatus,
        toStatus: entry.toStatus,
        changedByActorType: entry.changedByActorType,
        changedByUserId: entry.changedByUserId,
        reason: entry.reason,
        occurredAt: entry.occurredAt,
      })),
      placedAt: order.placedAt,
      confirmedAt: order.confirmedAt,
      preparingStartedAt: order.preparingStartedAt,
      readyAt: order.readyAt,
      completedAt: order.completedAt,
      cancelledAt: order.cancelledAt,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
      version: order.version,
    };
  }
}
