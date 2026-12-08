# Buying credits — API contract

The credit checkout (`/credits/checkout?amount=N`) sells credits by card.

## What the UI sends

```
POST /credits/payment
  { creditsAmount, email, paymentMethod, currency: 'EUR' }
  -> { results: { paymentIntent } }

POST /credits/payment/confirmation
  { paymentMethod, paymentId }
  -> 200
```

Pricing is client-side: the page multiplies `creditsAmount` by the configured
price. **The API must price the purchase itself from the same config** and
must not trust an amount from the client — the UI only decides how many
credits are asked for.

## Config the endpoint reads

`config.credit` (new group, admin-editable, env-gated behind
`NEXT_PUBLIC_FEATURE_CARROTS`):

| field                | meaning                                                            |
| -------------------- | ------------------------------------------------------------------ |
| `enabled`            | whether credits are on sale at all                                 |
| `creditPricePerUnit` | price of one credit in the platform currency                       |
| `minPurchase`        | smallest purchase the checkout offers (default 1)                  |
| `maxPurchase`        | largest purchase the checkout offers (default 100)                 |
| `packages`           | curated bundles: `title`, `credits`, `bonusCredits`, `description` |
| `volumeDiscounts`    | buy-more-pay-less tiers: `minCredits`, `discountPercent`           |

`fundraiser.creditPricePerUnit` is the legacy home of the price. The UI falls
back to it while nobody has saved a price in `config.credit`
(`utils/credits.helpers.ts`), and the API should resolve the price the same
way so both sides agree on what a purchase costs.

`bonusCredits` are granted free on top of the paid quantity, so the API must
apply the bundle bonus itself when the requested `creditsAmount` matches a
configured package — the UI displays the bonus but does not price it.

## Volume discounts

`volumeDiscounts` is a list of `{ minCredits, discountPercent }` tiers. **They
do not stack**: a purchase gets the single highest-percentage tier whose
`minCredits` it reaches, and nothing below the first tier. The discount comes
off the subtotal (`creditsAmount x creditPricePerUnit`) and the result is
rounded to whole cents.

```
subtotal = creditsAmount * creditPricePerUnit
tier     = best tier where creditsAmount >= tier.minCredits, else none
total    = round2(subtotal - round2(subtotal * tier.discountPercent / 100))
```

`utils/credits.helpers.ts` (`getVolumeDiscounts`, `getCreditPurchasePrice`) is
the reference implementation, including which tiers are ignored: a tier is
dropped, rather than clamped, when `minCredits` is missing or non-positive or
when `discountPercent` falls outside 0-100 exclusive. The API must price the
charge the same way — `/credits/payment` shows the buyer a total before they
pay, and a server that priced it differently would either overcharge them or
sell credits at a loss.
