# Release notes TODO

Items cut from the v1 App Store build that must come back before a later release.

## Before subscriptions ship

- Bring back the Restore Purchases row in Settings (required by App Review once in-app purchases exist), wire it to StoreKit/RevenueCat restore, restore the price + Subscribe button on the Subscription screen, and update privacy.html section 6.
- Re-add the "Leave Review" row on the About screen once the App Store ID exists (see `APP_STORE_URL` in `components/ForceUpdateModal.tsx`).
- Re-add the "Website" row on the About screen once a site exists.

## Seasonal splash screen
The splash image is set by hand in `app.json` (the `splash`, `ios.splash` and `android.splash` entries all use the same plate) and needs a native rebuild to change. Swap it every three months to match the season:
- Winter (Dec to Feb): `fin_plate_winter.png`, background `#748bce` (v1.0.0 ships with this)
- Spring: `fin_plate_spring.png`
- Summer: `fin_plate_summer.png`, background `#e8a020`
- Autumn: `fin_plate_autumn.png`
