export const routes = {
  CheckoutResultRoute: { build: ({ search }: { search: Record<string, string> }) => "/checkout?" + new URLSearchParams(search) },
  AccountRoute: { to: "/account" },
};
