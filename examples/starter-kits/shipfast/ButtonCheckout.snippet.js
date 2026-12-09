// components/ButtonCheckout.js: two changes.
// 1. Take a `productId` prop instead of `priceId` (and drop `mode`:
//    Pocketsflow knows if the product is one-time or a subscription).
// 2. Post to the Pocketsflow route.
const handlePayment = async () => {
  setIsLoading(true);
  try {
    const { url } = await apiClient.post("/pocketsflow/create-checkout", {
      productId,
      successUrl: window.location.href,
      cancelUrl: window.location.href,
    });
    window.location.href = url;
  } catch (e) {
    console.error(e);
  }
  setIsLoading(false);
};

// components/Pricing.js: render it from the new config block:
//   {config.pocketsflow.plans.map((plan) => ( ... <ButtonCheckout productId={plan.productId} /> ... ))}

// components/ButtonAccount.js: the "Billing" item posts to the new portal route:
//   const { url } = await apiClient.post("/pocketsflow/create-portal", {});
//   window.location.href = url;
