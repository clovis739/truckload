import { pageMetadata } from "@/lib/seo";
import { PageHero } from "@/components/content/PageHero";
export const generateMetadata = () => pageMetadata({ title: "Shipping policy", description: "Flat $100 shipping per order on pallets, truckloads and case packs, delivered across the US. Transit times, tracking and delivery details.", path: "/shipping" });
export default function ShippingPolicy() {
  return <><PageHero bg="semiTruck" size="sm" eyebrow="Delivery" title="Shipping policy" subtitle="Flat $100 shipping per order for pallets, truckloads and case packs." />
  <main className="container-pp py-12"><article className="max-w-2xl space-y-5">
    <p>Delivery costs $100 USD per order for pallets, truckloads and case packs within our supported delivery area. The fee applies once to the entire order, regardless of order value, quantity, weight or the number of shipments.</p>
    <p>Liftgate and residential delivery are included where applicable, with no additional shipping surcharge. Full truckloads require a loading dock and forklift; liftgate delivery is not available for a full trailer.</p>
    <p>Every order ships to the buyer; there is no pickup option. Enter your delivery ZIP code at checkout and provide accurate dock and residential information so we can arrange delivery.</p>
    <p>Orders ship after payment is confirmed. Estimated transit after dispatch is 2-8 business days for pallets, 1-5 business days for domestic truckloads and 2-5 business days for case packs, depending on destination. These are estimates; appointment scheduling may require additional time. Contact us before ordering if you need a confirmed delivery date.</p>
    <p>Tracking is provided on your order page when available. Inspect your shipment and record any damage on the delivery receipt before signing.</p>
  </article></main></>;
}
