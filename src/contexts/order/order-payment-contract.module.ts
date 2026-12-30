import { Module } from '@nestjs/common';

import { PrismaModule } from '../../prisma/prisma.module.js';
import { ORDER_PAYMENT_CONTRACT } from './contracts/order-payment.contract.js';
import { PrismaOrderPaymentContractService } from './infrastructure/payment/prisma-order-payment.contract-service.js';

/**
 * Minimal contract-only module exporting ORDER_PAYMENT_CONTRACT so PaymentModule
 * can depend on Order's public payment contract without introducing a circular
 * import with OrderModule.
 */
@Module({
  imports: [PrismaModule],
  providers: [
    PrismaOrderPaymentContractService,
    {
      provide: ORDER_PAYMENT_CONTRACT,
      useExisting: PrismaOrderPaymentContractService,
    },
  ],
  exports: [ORDER_PAYMENT_CONTRACT],
})
export class OrderPaymentContractModule {}
