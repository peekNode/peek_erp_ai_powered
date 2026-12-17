import { connection } from 'next/server';
import type { SubscriptionPlan } from '@/services/subscription.service';
import { PricingCards } from './PricingCards';

export type OfferedPlan = SubscriptionPlan & { currency_code: string };

/** The plans the super admin offers, so that a new price is on the website within five minutes. */
async function getPlans(): Promise<OfferedPlan[]> {
  // Not while the image is built: the server with the prices does not run then
  await connection();
  try {
    const res = await fetch(`${process.env.API_GATEWAY_URL || 'http://localhost:8000'}/api/v1/subscription-plans/public`, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return [];
    return ((await res.json()) as { data?: OfferedPlan[] }).data ?? [];
  } catch {
    return [];
  }
}

export async function Pricing() {
  const plans = await getPlans();
  return (
    <section id="pricing" className="scroll-mt-16 border-t border-border py-20 md:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <h2 className="max-w-2xl font-display text-3xl font-bold tracking-tight text-balance sm:text-4xl">One price for the whole shop</h2>
        {plans.length ? (
          <PricingCards plans={plans} />
        ) : (
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted-foreground">
            Tell us how many branches and users you have, and we send you the price.{' '}
            <a href="#application" className="font-semibold text-primary hover:underline">Ask for a price</a>
          </p>
        )}
      </div>
    </section>
  );
}
