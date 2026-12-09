// In config.js, next to (or instead of) the `stripe` / `lemonsqueezy` block.
// productId: a Pocketsflow product id (one-time payment, ShipFast's default)
// or a subscription offer id (monthly / yearly plan).
const config = {
  // ...
  pocketsflow: {
    plans: [
      {
        productId:
          process.env.NODE_ENV === "development"
            ? "<test mode product id>"
            : "<live mode product id>",
        isFeatured: false,
        name: "Starter",
        description: "Perfect for small projects",
        price: 79,
        priceAnchor: 99,
        features: [{ name: "NextJS boilerplate" }, { name: "User oauth" }],
      },
      {
        productId:
          process.env.NODE_ENV === "development"
            ? "<test mode product id>"
            : "<live mode product id>",
        isFeatured: true,
        name: "Advanced",
        description: "You need more power",
        price: 99,
        priceAnchor: 149,
        features: [{ name: "Everything in Starter" }, { name: "Lifetime updates" }],
      },
    ],
  },
  // ...
};

export default config;
