"use client";

import { useActionState } from "react";
import { updateStoreSettings, type AdminFormState } from "@/app/actions/seller";
import { FormSection } from "@/components/admin/FormField";
import { ActionMessage } from "@/components/admin/Flash";
import { SaveBar } from "@/components/admin/SaveBar";

export function StoreSettingsForm({ minOrder, bio }: { minOrder: number; pickup?: boolean; bio: string }) {
  const [state, action] = useActionState<AdminFormState, FormData>(updateStoreSettings, undefined);
  return (
    <form action={action}>
      <FormSection title="Checkout" description="Rules applied when buyers place an order.">
        <div className="max-w-xs">
          <label htmlFor="minOrder" className="label">Minimum order value (USD)</label>
          <input id="minOrder" name="minOrder" type="number" min={0} step="1" defaultValue={minOrder} className="input" aria-describedby="minOrder-hint" />
          <p id="minOrder-hint" className="mt-1 text-xs text-muted">Cart subtotal (before freight) needed to check out. 0 = no minimum.</p>
        </div>
      </FormSection>
      <FormSection title="Store bio" description="Short description of the business, shown on lot pages and as the default text of the homepage About card.">
        <div>
          <label htmlFor="bio" className="label">Bio</label>
          <textarea id="bio" name="bio" rows={4} minLength={20} maxLength={1000} defaultValue={bio} className="input resize-y" required />
        </div>
      </FormSection>
      {state?.ok && <ActionMessage state={{ ok: state.ok }} className="mt-4" />}
      <SaveBar bleed={false} resetKey={state?.savedAt} message={state?.error} />
    </form>
  );
}
