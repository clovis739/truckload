import { DEFAULTS, type CheckoutSettings } from "./settings-schema";

/** Reset legacy methods once; subsequent admin saves may add, remove, or disable methods freely. */
export function upgradeCheckoutSettings(value: Record<string, unknown>): Record<string, unknown> {
  if (value.paymentMethodsVersion === 2) return value;
  const methods = Array.isArray(value.paymentMethods) ? value.paymentMethods : [];
  return {
    ...value,
    paymentMethodsVersion: 2,
    paymentMethods: DEFAULTS.checkout.paymentMethods.map(defaultMethod => {
      const saved = methods.find((method): method is CheckoutSettings["paymentMethods"][number] =>
        !!method && typeof method === "object" && method.id === defaultMethod.id);
      return { ...defaultMethod, ...saved, enabled: true };
    }),
  };
}
