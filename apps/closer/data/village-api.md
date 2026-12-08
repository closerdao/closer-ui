# Village API (Ambassador program)

Villages are served by the tRPC `village` router. The client wrappers live in
`packages/closer/utils/village.utils.ts`.

## Procedures

| Procedure             | Purpose                                                    |
| --------------------- | ---------------------------------------------------------- |
| `village.create`      | Create village                                             |
| `village.list`        | List, filtered                                             |
| `village.get`         | Read one by `idOrSlug`                                     |
| `village.update`      | Update (managers in `managedBy` + creator)                 |
| `village.approve`     | Publish a draft onto the map                               |
| `village.deploy`      | Ask procurement to build the village                       |
| `village.resetDeploy` | Admin: drop a stuck, unmanaged deploy back to `subscribed` |
| `village.inviteOwner` | Send the founder their first-login invite                  |
| `village.suspend`     | Take a managed live village offline (admin/team)           |
| `village.reactivate`  | Bring a managed suspended village back (admin/team)        |
| `village.retire`      | Soft-delete a managed village for good (admin/team)        |

A refusal carries its HTTP status and `code` in the tRPC error's `data.debug`. `deployVillage`,
`resetVillageDeploy` and the lifecycle wrappers throw a `DeployVillageError` with top-level `status`,
`code` and message; the other wrappers throw `{ response: { status, data: { error } } }` through
`throwApiError`, without `code`.

## Deploy

`village.deploy`, input `{ id, notes? }`. Allowed for `admin`, the `team` role, or a member of
the village's `managedBy`. Founders (`createdBy`) are **not** authorized yet — there is a TODO on the
API for when the subscription gate lands, so the UI shows them the deploy card read-only.

The route writes `deployRequest` + `onboardingStatus: deploy_requested`, freezes the slug, and calls
procurement. Every later state is written onto the Village by procurement itself; nothing is marked
by hand.

Success returns `{ results, warning? }`, `results` being the Village; `deployVillage` returns it as
`{ village, warning }`.

| Status                | Meaning                                                                            |
| --------------------- | ---------------------------------------------------------------------------------- |
| `results`             | Recorded and handed to procurement                                                 |
| `results` + `warning` | Recorded, but procurement did not answer (5xx / timeout). Still `deploy_requested` |
| `403`                 | Caller may not deploy this village                                                 |
| `409`                 | A deploy is already requested or running                                           |
| `422`                 | No founder email, or an invalid slug                                               |
| `503`                 | Procurement is not configured                                                      |

A 4xx from procurement is passed through verbatim as `{ error, code }` — surface that text.

## Reset deploy

`village.resetDeploy`, input `{ id }`. Admin only — 403 otherwise. Escape hatch for a village
stuck in the pipeline that procurement never actually picked up: a client-side `deployVillage`
call that raced, or a deploy request that died before reaching procurement.

Requires `managed !== true` and `onboardingStatus` in `deploy_requested | deploying | failed`;
otherwise `409` with `{ error, code: 'reset_deploy_not_allowed' }`. The guard is enforced
atomically in the update filter (not a separate read-then-write) to avoid a race against a
concurrent procurement write-back flipping `managed`. `404` for an unknown village.

On success, writes `onboardingStatus: 'subscribed'`, `deployRequest.status: 'none'`,
`deployError: null`, and returns the updated village. This is what unfreezes the slug again (`isVillageSlugFrozen` follows
`onboardingStatus` + `managed`, with no special-casing needed for reset).

## Attribution

```js
{
  name: 'referredBy',
  public: true,
  editable: false,
  type: mongoose.Schema.Types.ObjectId,
  ref: 'User',
  default: null,
}
```

`referredBy` is the referring ambassador (attribution). Access is `managedBy`, the assigned
ambassador. `ambassadorId` is an optional alias on Village for the referring Ambassador; it is
not on the model, so nothing returns it today.

## Identity

- `slug`: required, unique. 2–40 chars of `[a-z0-9-]`, reserved names refused. Generated from `name`
  on create; admin-editable until the slug freezes, and never editable by anyone else.
  Frozen once `onboardingStatus` is `deploy_requested` or later, or `managed` is true — it is
  procurement's join key with the deployed village.

## Verification & onboarding

- `verificationBadge`: enum `unverified | pending | verified | resonant`, default `unverified`
- `onboardingStatus`: enum, in pipeline order,
  `map_only | pre_assessed | intro_scheduled | subscribed | deploy_requested | deploying | failed | live | suspended`,
  default `map_only`. Closer moves a village up to `deploy_requested`; procurement writes
  `deploying`, `failed`, `live` and `suspended`. `suspended` sits after `live` so a suspended
  village keeps its (frozen) subdomain for reactivation.
- `deploy_requested` and `deploying` cannot be set by hand — `village.update` rejects them.

## Criteria & project manager

- `criteria`: object with booleans/numbers for Appendix A hard + soft fit
- `projectManager`: `{ name, email, role }`. Its email is the first candidate for the founder
  address the deploy route resolves (`projectManager.email` → `contact.email` → the creator's).

## Deploy state

All of these are pipeline-owned: written by `village.deploy` or by procurement, never via `village.update`.

- `deployRequest`: `{ status, requestedAt, requestedBy, notes, processedAt }`, where `status` is
  `none | requested | completed | failed`. There is no approve/reject step — pressing the CTA is the
  approval, so there is no `processedBy`. `processedAt` is set when procurement picks the request up.
- `deployError`: the last provisioning error message, or null
- `deployedAt`: set when the village reaches `live`
- `managed`: true once procurement owns this village's deployment. An unmanaged village runs Closer
  but predates procurement (e.g. TDF) — its status and URLs are admin-typed.
- `appUrl` / `apiUrl`: procurement-authoritative once `managed`

`platformSubscription`: `{ status, planPriceEur, trialStartedAt, subscribedAt, stripeSubscriptionId }`.
Not on the model yet — `village.deploy` carries a `TODO(platformSubscription)` for the founder
gate. The client type is in place ahead of it; nothing returns it today.

## Lifecycle actions (suspend / reactivate / retire)

ADR 0023 §3 (closer-procurement). `village.suspend`, `village.reactivate`, `village.retire`, input `{ id }`, admin or the
`team` role only — 403 otherwise, narrower than Deploy's ACL (a village's own `managedBy`
ambassador or its founder may deploy but not these).

| Action       | Precondition                          | Extra input                                          |
| ------------ | ------------------------------------- | ---------------------------------------------------- |
| `suspend`    | `onboardingStatus: live`              | —                                                    |
| `reactivate` | `onboardingStatus: suspended`         | —                                                    |
| `retire`     | `onboardingStatus: live \| suspended` | `{ confirmSlug }`, must equal the village's own slug |

None of the three change `onboardingStatus` themselves — unlike Deploy, there is nothing to record
optimistically. The status change arrives later through procurement's write-back, so the UI must
refetch rather than assume the request already landed.

Success returns the same `{ results, warning? }` as Deploy, and the wrappers `{ village, warning }`.

| Status                               | Meaning                                                    |
| ------------------------------------ | ---------------------------------------------------------- |
| `results`                            | Recorded and handed to procurement (`deployError` cleared) |
| `results` + `warning`                | Recorded, but procurement did not answer (5xx / timeout)   |
| `400` `confirm_slug_mismatch`        | `confirmSlug` did not equal the slug (retire only)         |
| `400` `{action}_precondition_failed` | Village is not in the required status                      |
| `403`                                | Caller is not admin/team                                   |
| `409` `not_procurement_managed`      | Village is not `managed`                                   |
| `503`                                | Procurement is not configured                              |

A 4xx from procurement is passed through verbatim as `{ error, code }`, same as Deploy.

`retired` is a terminal `onboardingStatus`, ranked after `suspended` — it
freezes the slug the same way `suspended` does (`isVillageSlugFrozen`) and is never hand-settable
via `village.update`, managed or not. Procurement retains a retired village's data for 90 days; Redeploy
(the same `village.deploy` as any other redeploy) revives it within that window.

## ACL

`managedBy` (baseFields) must include Ambassador and village owner. `village.update` authorizes managers, not only `createdBy`.
