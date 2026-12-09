import type { PaymentProcessorClient } from "../paymentProcessorClient";
import { redirectToCheckout } from "../redirectToCheckout";

export const pocketsflowPaymentProcessorClient: PaymentProcessorClient = {
  id: "pocketsflow",
  openCheckout: redirectToCheckout,
};
