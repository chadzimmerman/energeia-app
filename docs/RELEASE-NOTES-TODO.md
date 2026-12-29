# Release notes TODO

Items cut from the v1 App Store build that must come back before a later release.

## Before subscriptions ship

- Bring back the Restore Purchases row in Settings (required by App Review once in-app purchases exist), wire it to StoreKit/RevenueCat restore, restore the price + Subscribe button on the Subscription screen, and update privacy.html section 6.
- Re-add the "Leave Review" row on the About screen once the App Store ID exists (see `APP_STORE_URL` in `components/ForceUpdateModal.tsx`).
- Re-add the "Website" row on the About screen once a site exists.
