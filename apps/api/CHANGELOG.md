# Changelog

## [1.7.0](https://github.com/RepliMap/replimap-mono/compare/replimap-api-v1.6.0...replimap-api-v1.7.0) (2026-12-22)


### Features

* **api:** add a switch to pause new checkouts, on in prod ([aecd505](https://github.com/RepliMap/replimap-mono/commit/aecd50548d3d27097d5d5ce0051c8f612ae76e32))

## [1.6.0](https://github.com/RepliMap/replimap-mono/compare/replimap-api-v1.5.0...replimap-api-v1.6.0) (2026-11-30)


### Features

* **api,web:** show pending cancellation as "Ends &lt;date&gt;" on the dashboard ([95b2b5e](https://github.com/RepliMap/replimap-mono/commit/95b2b5e65638163f4c59adc66d8f26f9bed0502f))


### Bug Fixes

* **api:** accept the license key from an X-License-Key header on /v1/me/* ([3247788](https://github.com/RepliMap/replimap-mono/commit/3247788550961f11c422b4a31b12155f2fe15c3a))
* **api:** add the migration 010 columns to the Drizzle schema ([a5b29fd](https://github.com/RepliMap/replimap-mono/commit/a5b29fd3e456a3e3de75f4c0c70ef8ac801f32b0))
* **api:** alert ops when a subscription charge is refunded ([19eac9d](https://github.com/RepliMap/replimap-mono/commit/19eac9db603dd1b85b7cd2858c781e925aaabce5))
* **api:** allow past_due licenses for 7 days after the period end ([405a088](https://github.com/RepliMap/replimap-mono/commit/405a088f73787a198f316144966a697915b62373))
* **api:** apply the current Stripe subscription on customer.subscription.updated ([470ae95](https://github.com/RepliMap/replimap-mono/commit/470ae95657526ffd1c4c88efe2aefe1e1eb33c9c))
* **api:** check the Clerk azp claim and require a verified primary email ([c4bf65a](https://github.com/RepliMap/replimap-mono/commit/c4bf65a169e744c9420168eebebcc8edc74f5881))
* **api:** CORS fail-closed, atomic device limit, gentler downgrade, 7-day past-due cap ([a6b4b40](https://github.com/RepliMap/replimap-mono/commit/a6b4b403286616415c5bcd8ef83278f7a7407792))
* **api:** end access when a subscription is terminated early or unpaid ([63d4aea](https://github.com/RepliMap/replimap-mono/commit/63d4aeaecc3f1bf43def1fd3316f57901e983898))
* **api:** enforce device limit when re-activating a known machine ([73e6367](https://github.com/RepliMap/replimap-mono/commit/73e6367c4619c3d557654b528569adab1c571595))
* **api:** enforce the device limit atomically when re-activating a machine ([41e846e](https://github.com/RepliMap/replimap-mono/commit/41e846eaa3c539712a4ff4c9d15aee4804faa68b))
* **api:** fail closed on CORS in production when CORS_ORIGIN is unset ([eb9db05](https://github.com/RepliMap/replimap-mono/commit/eb9db05dfb0ade4c569cd6cbc8ba5c623c700e89))
* **api:** fail-open rate limiter on Workers Rate Limiting binding ([04ccbfd](https://github.com/RepliMap/replimap-mono/commit/04ccbfd444ad7f3f03f1770815944bb55fa6b87c))
* **api:** ignore payment failures for invoices older than the paid period ([828657d](https://github.com/RepliMap/replimap-mono/commit/828657d0bda2aa5b14465642dd7381ce0f9cda4c))
* **api:** ignore payment_failed delivered after invoice.paid for the same invoice ([d36d03d](https://github.com/RepliMap/replimap-mono/commit/d36d03d3ef5c7d1c8afd5c3770437934a8aee27c))
* **api:** keep the most recent devices up to the new limit on plan downgrade ([fffea4c](https://github.com/RepliMap/replimap-mono/commit/fffea4c9e4391919b6373a652026f51b4336d49c))
* **api:** keep validate's background writes alive with waitUntil ([64e9e18](https://github.com/RepliMap/replimap-mono/commit/64e9e1896fad1d4bd0fb00b79a0fae03f75eaa97))
* **api:** make PRO and TEAM AWS accounts unlimited ([71ca3a5](https://github.com/RepliMap/replimap-mono/commit/71ca3a54d442714631c6aa1df9c0fa3422fdd8af))
* **api:** name both license key inputs in the /v1/me/* missing-key error ([8f85826](https://github.com/RepliMap/replimap-mono/commit/8f85826aeff5e313738d73e764277286a9b25d6d))
* **api:** never un-revoke a license from a Stripe webhook ([ff462d9](https://github.com/RepliMap/replimap-mono/commit/ff462d9db25757e7bc3ec0e7e4b6f43ca480664b))
* **api:** only expire subscription licenses on customer.deleted ([bedf4c5](https://github.com/RepliMap/replimap-mono/commit/bedf4c53bb45d0a47dbdbb10db465629644f70e2))
* **api:** per-email limit and uniform response for resend-key ([216c709](https://github.com/RepliMap/replimap-mono/commit/216c7090efa9abe2df1cf79a0bb45bf4f34decb7))
* **api:** refuse a second subscription checkout before the first webhook lands ([0267ff5](https://github.com/RepliMap/replimap-mono/commit/0267ff53e1e4a0b1e9f188807a03a0376afabf0e))
* **api:** refuse lifetime and unknown billing periods at checkout ([38e032a](https://github.com/RepliMap/replimap-mono/commit/38e032a250b9c34daa550828f5ff02f85866722b))
* **api:** register a new machine atomically against the device limit ([06729ad](https://github.com/RepliMap/replimap-mono/commit/06729ad2af92762542ad9512d034560f33f4dde6))
* **api:** require the license owner's Clerk session for the billing portal ([7e86865](https://github.com/RepliMap/replimap-mono/commit/7e8686587a5b28ae98ee429a6baf03cb1076b3ac))
* **api:** resolve refunded charges to the exact license they paid for ([e264840](https://github.com/RepliMap/replimap-mono/commit/e264840d2506f4b201b97f86ee74df5e60b18382))
* **api:** return the best usable license for the dashboard ([4929b01](https://github.com/RepliMap/replimap-mono/commit/4929b0131274396dadfc697d3821697b662f1212))
* **api:** reuse the Stripe customer and refuse a second subscription at checkout ([cae2006](https://github.com/RepliMap/replimap-mono/commit/cae20064df6e252cf6eec8541df40d0ff48be820))
* **api:** reveal less on public routes and in Stripe errors ([8594f27](https://github.com/RepliMap/replimap-mono/commit/8594f27c6e7e37e2ed930dae5c6664b9c21c8c87))
* **api:** revoke license and alert ops on charge.dispute.created ([0a4d237](https://github.com/RepliMap/replimap-mono/commit/0a4d237055296c668138cc5824b396b1af1a2aed))
* **api:** revoke lifetime licenses only on a full refund ([07c45bb](https://github.com/RepliMap/replimap-mono/commit/07c45bb2d75bfeabd539290d9e7c4356b5565fb8))
* **api:** revoke only the disputed license and handle dispute closure ([a084ebb](https://github.com/RepliMap/replimap-mono/commit/a084ebbd9f36e6c43f29d9f570311592ab982d4b))
* **api:** stop treating a license as active 7 days after it entered past_due ([908a702](https://github.com/RepliMap/replimap-mono/commit/908a7023edf730746b5db6966a24ea3a229712f2))
* **api:** time out Stripe/Clerk calls and cache Clerk JWKS ([0ec282a](https://github.com/RepliMap/replimap-mono/commit/0ec282ac774d53c91e261c87fdac84605d4fd800))

## [1.5.0](https://github.com/RepliMap/replimap-mono/compare/replimap-api-v1.4.1...replimap-api-v1.5.0) (2026-10-01)


### Features

* **api:** add email channel to ops alerts ([8ff3bbd](https://github.com/RepliMap/replimap-mono/commit/8ff3bbd6a9dbacc03dde70baa5faa9b822174008))
* **api:** admin-issued offline license blob for Sovereign ([dab533f](https://github.com/RepliMap/replimap-mono/commit/dab533f198b579e93878ad37b1dad5e78a462f03))
* **api:** enforce data retention with a daily cron ([e0d5ba7](https://github.com/RepliMap/replimap-mono/commit/e0d5ba726e00ce20a7e205838623bdf4fae20e7c))


### Bug Fixes

* **api:** correct device-limit advice and stop logging key material ([1e97cf1](https://github.com/RepliMap/replimap-mono/commit/1e97cf1b09d7cb1f295691574c2f103935f3c9a5))
* **api:** reduce Sovereign offline grace from 365 to 30 days ([6c2932b](https://github.com/RepliMap/replimap-mono/commit/6c2932b878b37fa92bbbc8a1f7e5df5dc5725352))
* **api:** require Clerk auth and session binding for checkout and license lookup ([f0bd0e8](https://github.com/RepliMap/replimap-mono/commit/f0bd0e817adb701dc8ded57756dce45cde2823b9))
* **api:** treat machines = -1 as unlimited ([8f86394](https://github.com/RepliMap/replimap-mono/commit/8f863946e94c1ca7b2dcefe85b37c8d828df5953))
* **deps:** clear critical/high prod advisories (next, clerk, hono, drizzle, transitive) ([5c6aeb7](https://github.com/RepliMap/replimap-mono/commit/5c6aeb743f4b92a3a9ab2c8ed0d3eb50e3e1026d))


### Documentation

* **api:** drop unimplemented SSO/signature/white-label wording from feature comments ([8017733](https://github.com/RepliMap/replimap-mono/commit/8017733a9f88d984894874a7b32dcc106038eed6))


### Refactoring

* **api:** remove endpoints no shipped CLI calls and freeze usage counters ([a9018a0](https://github.com/RepliMap/replimap-mono/commit/a9018a066d63231a9f02badd943cedac13c4857e))

## [1.4.1](https://github.com/RepliMap/replimap-mono/compare/replimap-api-v1.4.0...replimap-api-v1.4.1) (2026-09-27)


### Bug Fixes

* **api:** move dev routes above [vars] so wrangler binds api-dev custom domain ([d0658eb](https://github.com/RepliMap/replimap-mono/commit/d0658eb8f2242c6c6af2d0ecb57c52286ababcaa))
* **api:** point error-message links at pages that exist ([eda36f4](https://github.com/RepliMap/replimap-mono/commit/eda36f46da9b2830187cec8bcce94b4373394185))

## [1.4.0](https://github.com/RepliMap/replimap-mono/compare/replimap-api-v1.3.0...replimap-api-v1.4.0) (2026-08-10)


### Features

* **api:** push [Stripe][MANUAL_REVIEW] to an ops-alert webhook (B-3) ([a66ea8e](https://github.com/RepliMap/replimap-mono/commit/a66ea8e2ff012134407fdb781d9880ebf5e39ac6))


### Bug Fixes

* **api:** backdate license blob nbf by 300s to tolerate client clock skew ([fa105b8](https://github.com/RepliMap/replimap-mono/commit/fa105b8e077caf440e765e787ad3f9803a306095))
* **api:** exclude free-tier plans from Path B post-checkout license lookup ([6ef4d4f](https://github.com/RepliMap/replimap-mono/commit/6ef4d4f466ededfc9dbf5fae320d60cea3044684))
* **funnel:** post-purchase last-mile — real activation command, license email delivery, honest tier claims ([c90b75c](https://github.com/RepliMap/replimap-mono/commit/c90b75c963b2ee107de003ab01cff53e2b4098bb))

## [1.3.0](https://github.com/RepliMap/replimap-mono/compare/replimap-api-v1.2.8...replimap-api-v1.3.0) (2026-07-07)


### Features

* **api:** add GET /v1/checkout/session/:id/license post-payment lookup ([ffdb8b4](https://github.com/RepliMap/replimap-mono/commit/ffdb8b475bbbec401b17a720b820cb3782f87533))
* **api:** add getLicenseByUserEmailLatest helper ([1f4134e](https://github.com/RepliMap/replimap-mono/commit/1f4134ebea41473bcbdb56218377be525f7e96ba))
* **api:** add POST /v1/license/provision-community for free-tier auto-signup ([c7d71e5](https://github.com/RepliMap/replimap-mono/commit/c7d71e5d3e1a83e5338b5951670f2153367b77e6))
* **api:** add RATE_LIMIT_DISABLED env flag for local dev/e2e ([7fbff44](https://github.com/RepliMap/replimap-mono/commit/7fbff449a531e2b7c7b0d735c241b9bd56c664ed))
* **api:** extend handleCreateCheckout to support lifetime billing ([704ded8](https://github.com/RepliMap/replimap-mono/commit/704ded807d0335efb58252f134ccd93181e6d924))
* **api:** sign /v1/license/validate license_blob per Blob Format Contract v1 ([cd58f29](https://github.com/RepliMap/replimap-mono/commit/cd58f29819c91cb41d4bdb0e6861e6fb44bfb883))
* **billing:** switch to live Stripe price IDs, allow www + apex CORS, ([b39d4ac](https://github.com/RepliMap/replimap-mono/commit/b39d4ac62f131257677cd30f01f68422ef809abd))
* **payments:** harden Stripe webhook flow, add license CSPRNG, and require auth on community provisioning ([a570276](https://github.com/RepliMap/replimap-mono/commit/a5702768272a4c9d565056827c3b8dc55fe3e9cc))


### Bug Fixes

* **api:** add migration to bootstrap Drizzle schema on local D1 ([aa29216](https://github.com/RepliMap/replimap-mono/commit/aa29216bd7410de1edb72df95a23d286563e2db0))
* **api:** guard checkout-license route so it doesn't swallow all GET requests ([6aa25dc](https://github.com/RepliMap/replimap-mono/commit/6aa25dc329fbdc8269fefeb13aa4b29e291b4d43))
* **api:** self-heal subscription.created when user not yet in DB ([df74f99](https://github.com/RepliMap/replimap-mono/commit/df74f99c851e18ec90183a274c245b108586ff25))
* **dashboard:** populate device list, per-plan limits, grace days, expiry (followups [#6](https://github.com/RepliMap/replimap-mono/issues/6)/[#7](https://github.com/RepliMap/replimap-mono/issues/7)) ([2e4b6d0](https://github.com/RepliMap/replimap-mono/commit/2e4b6d02abce4829ff0686775b18d95878db733d))
* **web:** add X-Internal-Auth header to provision-community request ([8f83d6f](https://github.com/RepliMap/replimap-mono/commit/8f83d6f9d04b64f3feb9f6950d51b12f672247c8))
* **webhook:** backfill billing period from subscription items, retry ([2134d8b](https://github.com/RepliMap/replimap-mono/commit/2134d8b65e7d236a114605d0c71093f156013612))
* **webhook:** resolve customer email via customer_details fallback, refuse to guess plan on unresolvable lifetime payments ([3164b1b](https://github.com/RepliMap/replimap-mono/commit/3164b1bbafa674dd3fed161b5bae64dae160be53))
* **webhook:** resolve invoice subscription id via parent.subscription_details on API &gt;=2025-03-31 ([7640f4a](https://github.com/RepliMap/replimap-mono/commit/7640f4a39491cfa599086b53f42cc74774fed11f))
* **webhook:** resolve refunded charges to licenses via payment_intent, always create customers on lifetime checkout ([06e8111](https://github.com/RepliMap/replimap-mono/commit/06e81116b62509706c21007dcb69036efb2b496c))
* **web:** move license fetch/provision to client-side (Cloudflare Bot Fight Mode blocks Vercel SSR requests) ([e6bd1c9](https://github.com/RepliMap/replimap-mono/commit/e6bd1c9f820b58ff4cae61631bfd13c88bb9d9cb))


### Documentation

* mark followups [#6](https://github.com/RepliMap/replimap-mono/issues/6)/[#7](https://github.com/RepliMap/replimap-mono/issues/7) fixed; add [#8](https://github.com/RepliMap/replimap-mono/issues/8) (license key as URL query param — ([2e4b6d0](https://github.com/RepliMap/replimap-mono/commit/2e4b6d02abce4829ff0686775b18d95878db733d))

## [1.2.8](https://github.com/RepliMap/replimap-mono/compare/replimap-api-v1.2.7...replimap-api-v1.2.8) (2026-01-23)

## [1.2.7](https://github.com/RepliMap/replimap-mono/compare/replimap-api-v1.2.6...replimap-api-v1.2.7) (2026-01-22)

## [1.2.6](https://github.com/RepliMap/replimap-mono/compare/replimap-api-v1.2.5...replimap-api-v1.2.6) (2026-01-22)

## [1.2.5](https://github.com/RepliMap/replimap-mono/compare/replimap-api-v1.2.4...replimap-api-v1.2.5) (2026-01-22)

## [1.2.4](https://github.com/RepliMap/replimap-mono/compare/replimap-api-v1.2.3...replimap-api-v1.2.4) (2026-01-20)

## [1.2.3](https://github.com/RepliMap/replimap-mono/compare/replimap-api-v1.2.2...replimap-api-v1.2.3) (2026-01-20)

## [1.2.2](https://github.com/RepliMap/replimap-mono/compare/replimap-api-v1.2.1...replimap-api-v1.2.2) (2026-01-20)

## [1.2.1](https://github.com/RepliMap/replimap-mono/compare/replimap-api-v1.2.0...replimap-api-v1.2.1) (2026-01-20)


### Bug Fixes

* **api:** use PKCS8/SPKI format for Ed25519 keys ([37d90af](https://github.com/RepliMap/replimap-mono/commit/37d90af14df7daae981a888e142301df56e2c4e5))
* **api:** use PKCS8/SPKI format for Ed25519 keys ([904d9a0](https://github.com/RepliMap/replimap-mono/commit/904d9a0eecee2c382a4f2a04662d06454a967a20))

## [1.2.0](https://github.com/RepliMap/replimap-mono/compare/replimap-api-v1.1.2...replimap-api-v1.2.0) (2026-01-20)


### Features

* **api:** implement backend license system for CLI Phase 3 ([4030a1b](https://github.com/RepliMap/replimap-mono/commit/4030a1bd5d5efcf5bf18aba7f0325f9d6e7d6bd2))
* **api:** implement backend/frontend license system for CLI Phase 3 ([41abb0c](https://github.com/RepliMap/replimap-mono/commit/41abb0c49f0a0765c599fe6c032de8686992d36e))


### Bug Fixes

* **api:** SQLite cannot add UNIQUE column directly ([5fb172a](https://github.com/RepliMap/replimap-mono/commit/5fb172ae63667b1a45087bb29f59dcc7a18d7ea2))

## [1.1.2](https://github.com/RepliMap/replimap-mono/compare/replimap-api-v1.1.1...replimap-api-v1.1.2) (2026-01-16)


### Bug Fixes

* **api:** update billing handler to use v4.0 plan names ([18417ac](https://github.com/RepliMap/replimap-mono/commit/18417ac234c62273f2440c239a67073d8a40a0c9))


### Refactoring

* **api:** remove legacy plan names and fix test mocks ([ae411c1](https://github.com/RepliMap/replimap-mono/commit/ae411c103871656157736ea7ecf7284bc9caa160))

## [1.1.1](https://github.com/RepliMap/replimap-mono/compare/replimap-api-v1.1.0...replimap-api-v1.1.1) (2026-01-16)


### Documentation

* update documentation for v4.0 pricing tiers ([d5d341a](https://github.com/RepliMap/replimap-mono/commit/d5d341a4f8293fd9579d350ade0798f5a914b4d8))
* update documentation for v4.0 pricing tiers ([44a1c8f](https://github.com/RepliMap/replimap-mono/commit/44a1c8f8281e7f7c651b9e9da919e847cfcd3f72))

## [1.1.0](https://github.com/RepliMap/replimap-mono/compare/replimap-api-v1.0.3...replimap-api-v1.1.0) (2026-01-15)


### Features

* **pricing:** implement v4.0 pricing transformation ([8e59f51](https://github.com/RepliMap/replimap-mono/commit/8e59f510b7cec4ede843accaddf7c3e0d96bf1dd))
* **pricing:** implement v4.0 pricing transformation ([114b844](https://github.com/RepliMap/replimap-mono/commit/114b844b07ace38c350cc8126150eb2bd8816e56))

## [1.0.3](https://github.com/RepliMap/replimap-mono/compare/replimap-api-v1.0.2...replimap-api-v1.0.3) (2026-01-15)

## [1.0.2](https://github.com/RepliMap/replimap-mono/compare/replimap-api-v1.0.1...replimap-api-v1.0.2) (2026-01-15)

## [1.0.1](https://github.com/RepliMap/replimap-mono/compare/replimap-api-v1.0.0...replimap-api-v1.0.1) (2026-01-15)
