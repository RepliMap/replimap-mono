# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.10.0](https://github.com/RepliMap/replimap-mono/compare/replimap-mono-v1.9.0...replimap-mono-v1.10.0) (2026-12-22)


### Features

* **api,web:** show pending cancellation as "Ends &lt;date&gt;" on the dashboard ([95b2b5e](https://github.com/RepliMap/replimap-mono/commit/95b2b5e65638163f4c59adc66d8f26f9bed0502f))
* **api:** add a switch to pause new checkouts, on in prod ([aecd505](https://github.com/RepliMap/replimap-mono/commit/aecd50548d3d27097d5d5ce0051c8f612ae76e32))
* **web:** add a Manage billing button on the license page ([df0e571](https://github.com/RepliMap/replimap-mono/commit/df0e571077858b7dde5dcfa605c9d5f14e370620))
* **web:** add free plan limits table to pricing page ([6f63ec1](https://github.com/RepliMap/replimap-mono/commit/6f63ec1136103d27ae2559c06ddf25b024abd14f))
* **web:** add llms.txt ([0f672cf](https://github.com/RepliMap/replimap-mono/commit/0f672cf6c541a4e70e7ae045012ae8ef007cd64b))
* **web:** add real /pricing page and drop the redirect ([f7247ad](https://github.com/RepliMap/replimap-mono/commit/f7247ad0820a24a47ef9452dd9f2c340c3dbd6a0))
* **web:** add Terraformer alternative page ([5e9fa44](https://github.com/RepliMap/replimap-mono/commit/5e9fa4473d6a6123c56e34bd17d28029bf4df694))
* **web:** state the free one-VPC scope for import blocks ([9897726](https://github.com/RepliMap/replimap-mono/commit/98977264328a2517cb3480073c08564aeccf97c4))
* **web:** stop selling lifetime plans ([eb08d60](https://github.com/RepliMap/replimap-mono/commit/eb08d60184e65d7e1ca98c635f51852b70a9b58f))
* **web:** Terraformer alternative page, llms.txt, free plan table ([77214ab](https://github.com/RepliMap/replimap-mono/commit/77214ab743bde6caf4b2890a8e74de3ec6a97c15))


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
* **web:** correct plan, account, offline and license claims on pricing and FAQ ([b3d90fc](https://github.com/RepliMap/replimap-mono/commit/b3d90fc753fe60fe282f22b819da66d87089fda9))
* **web:** generate sitemap docs from source, add /pricing; allow /_next/ in robots ([1f62ae7](https://github.com/RepliMap/replimap-mono/commit/1f62ae78095aea76eaa69a6ded21c5511f7b4af7))
* **web:** hide Cancel anytime for lifetime checkout ([15fb949](https://github.com/RepliMap/replimap-mono/commit/15fb949027d411e933fefc4d816d495d725cb7a7))
* **web:** list Clerk and Cloudflare in privacy page ([9b036e9](https://github.com/RepliMap/replimap-mono/commit/9b036e9df22ee33280ffe533bdb7a4d1a294c4eb))
* **web:** redirect legacy CLI checkout and contact URLs ([3828b24](https://github.com/RepliMap/replimap-mono/commit/3828b24c80601f5ed95ff8f23d375da46d315187))
* **web:** remove the hardcoded GitHub star count from the header ([4f0736c](https://github.com/RepliMap/replimap-mono/commit/4f0736cde1fa5a2c08c43d340a8c1d773cca2749))
* **web:** send Strict-Transport-Security ([e0818ce](https://github.com/RepliMap/replimap-mono/commit/e0818ce056ffe69408b1543ecd58875c37631cf6))
* **web:** send the Clerk token when opening the billing portal ([6f7d866](https://github.com/RepliMap/replimap-mono/commit/6f7d866a90162c0700828ab98823b837eb5ba71d))
* **web:** send the license key in X-License-Key instead of the URL ([4d80cc3](https://github.com/RepliMap/replimap-mono/commit/4d80cc38b80ffa64959273e5a550751117445e84))
* **web:** show renewal or end date for subscription licenses ([8046128](https://github.com/RepliMap/replimap-mono/commit/8046128050447db2fb44af395cb34d7cfa108259))
* **web:** use real CI flag names in plan features ([c196892](https://github.com/RepliMap/replimap-mono/commit/c196892562973d1788f96d820dffb47c62909643))
* **web:** www URLs, availability, Sovereign offer in JSON-LD; drop stale softwareVersion ([b1ac7a6](https://github.com/RepliMap/replimap-mono/commit/b1ac7a69a3eb40f763a1709c2f60f1a8c74bec84))


### Documentation

* **web:** 0.8.0 changelog highlights and release wording ([b72acb0](https://github.com/RepliMap/replimap-mono/commit/b72acb0423a79935628a158e895dcd04db8d7274))
* **web:** 0.8.0 changelog highlights and release wording ([5438ee3](https://github.com/RepliMap/replimap-mono/commit/5438ee3c60ff19f06152028581d13f509d551d52))
* **web:** 0.9.0 highlights, 41 resource types, iam:GetRolePolicy ([24f30f1](https://github.com/RepliMap/replimap-mono/commit/24f30f13f82dc87800fb73d8c45d07b48f38a5b7))
* **web:** 0.9.0 highlights, 41 resource types, iam:GetRolePolicy ([c5fde35](https://github.com/RepliMap/replimap-mono/commit/c5fde35ec845bd89ec6d557a365b024160679dc1))
* **web:** add CI and AI agents page ([f0f3e15](https://github.com/RepliMap/replimap-mono/commit/f0f3e15bc584fcd4011e656857bcca2353e4bf40))
* **web:** drop validate (removed from the CLI), install-first footer CTA, compliance-platform FAQ ([57d222d](https://github.com/RepliMap/replimap-mono/commit/57d222dfdf10aff62727a0ec884b8a8bd5795498))
* **web:** license refresh ships in CLI 0.8.0 ([c8ab596](https://github.com/RepliMap/replimap-mono/commit/c8ab596392e24f547de23c091d59f8d254eedd6a))
* **web:** Python 3.11, tier labels, 0.7.0 changelog, demo version label ([299193a](https://github.com/RepliMap/replimap-mono/commit/299193a12b3cf7d567da7a0fe31b27a47c482913))
* **web:** say what stays local precisely ([981cf15](https://github.com/RepliMap/replimap-mono/commit/981cf15a2879d5bb454c97b602cf6605bd5d0048))

## [1.9.0](https://github.com/RepliMap/replimap-mono/compare/replimap-mono-v1.8.0...replimap-mono-v1.9.0) (2026-11-30)


### Features

* **api,web:** show pending cancellation as "Ends &lt;date&gt;" on the dashboard ([95b2b5e](https://github.com/RepliMap/replimap-mono/commit/95b2b5e65638163f4c59adc66d8f26f9bed0502f))
* **web:** add a Manage billing button on the license page ([df0e571](https://github.com/RepliMap/replimap-mono/commit/df0e571077858b7dde5dcfa605c9d5f14e370620))
* **web:** add free plan limits table to pricing page ([6f63ec1](https://github.com/RepliMap/replimap-mono/commit/6f63ec1136103d27ae2559c06ddf25b024abd14f))
* **web:** add llms.txt ([0f672cf](https://github.com/RepliMap/replimap-mono/commit/0f672cf6c541a4e70e7ae045012ae8ef007cd64b))
* **web:** add real /pricing page and drop the redirect ([f7247ad](https://github.com/RepliMap/replimap-mono/commit/f7247ad0820a24a47ef9452dd9f2c340c3dbd6a0))
* **web:** add Terraformer alternative page ([5e9fa44](https://github.com/RepliMap/replimap-mono/commit/5e9fa4473d6a6123c56e34bd17d28029bf4df694))
* **web:** state the free one-VPC scope for import blocks ([9897726](https://github.com/RepliMap/replimap-mono/commit/98977264328a2517cb3480073c08564aeccf97c4))
* **web:** stop selling lifetime plans ([eb08d60](https://github.com/RepliMap/replimap-mono/commit/eb08d60184e65d7e1ca98c635f51852b70a9b58f))
* **web:** Terraformer alternative page, llms.txt, free plan table ([77214ab](https://github.com/RepliMap/replimap-mono/commit/77214ab743bde6caf4b2890a8e74de3ec6a97c15))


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
* **web:** correct plan, account, offline and license claims on pricing and FAQ ([b3d90fc](https://github.com/RepliMap/replimap-mono/commit/b3d90fc753fe60fe282f22b819da66d87089fda9))
* **web:** generate sitemap docs from source, add /pricing; allow /_next/ in robots ([1f62ae7](https://github.com/RepliMap/replimap-mono/commit/1f62ae78095aea76eaa69a6ded21c5511f7b4af7))
* **web:** hide Cancel anytime for lifetime checkout ([15fb949](https://github.com/RepliMap/replimap-mono/commit/15fb949027d411e933fefc4d816d495d725cb7a7))
* **web:** list Clerk and Cloudflare in privacy page ([9b036e9](https://github.com/RepliMap/replimap-mono/commit/9b036e9df22ee33280ffe533bdb7a4d1a294c4eb))
* **web:** redirect legacy CLI checkout and contact URLs ([3828b24](https://github.com/RepliMap/replimap-mono/commit/3828b24c80601f5ed95ff8f23d375da46d315187))
* **web:** send Strict-Transport-Security ([e0818ce](https://github.com/RepliMap/replimap-mono/commit/e0818ce056ffe69408b1543ecd58875c37631cf6))
* **web:** send the Clerk token when opening the billing portal ([6f7d866](https://github.com/RepliMap/replimap-mono/commit/6f7d866a90162c0700828ab98823b837eb5ba71d))
* **web:** send the license key in X-License-Key instead of the URL ([4d80cc3](https://github.com/RepliMap/replimap-mono/commit/4d80cc38b80ffa64959273e5a550751117445e84))
* **web:** show renewal or end date for subscription licenses ([8046128](https://github.com/RepliMap/replimap-mono/commit/8046128050447db2fb44af395cb34d7cfa108259))
* **web:** use real CI flag names in plan features ([c196892](https://github.com/RepliMap/replimap-mono/commit/c196892562973d1788f96d820dffb47c62909643))
* **web:** www URLs, availability, Sovereign offer in JSON-LD; drop stale softwareVersion ([b1ac7a6](https://github.com/RepliMap/replimap-mono/commit/b1ac7a69a3eb40f763a1709c2f60f1a8c74bec84))


### Documentation

* **web:** 0.8.0 changelog highlights and release wording ([b72acb0](https://github.com/RepliMap/replimap-mono/commit/b72acb0423a79935628a158e895dcd04db8d7274))
* **web:** 0.8.0 changelog highlights and release wording ([5438ee3](https://github.com/RepliMap/replimap-mono/commit/5438ee3c60ff19f06152028581d13f509d551d52))
* **web:** add CI and AI agents page ([f0f3e15](https://github.com/RepliMap/replimap-mono/commit/f0f3e15bc584fcd4011e656857bcca2353e4bf40))
* **web:** drop validate (removed from the CLI), install-first footer CTA, compliance-platform FAQ ([57d222d](https://github.com/RepliMap/replimap-mono/commit/57d222dfdf10aff62727a0ec884b8a8bd5795498))
* **web:** license refresh ships in CLI 0.8.0 ([c8ab596](https://github.com/RepliMap/replimap-mono/commit/c8ab596392e24f547de23c091d59f8d254eedd6a))
* **web:** Python 3.11, tier labels, 0.7.0 changelog, demo version label ([299193a](https://github.com/RepliMap/replimap-mono/commit/299193a12b3cf7d567da7a0fe31b27a47c482913))
* **web:** say what stays local precisely ([981cf15](https://github.com/RepliMap/replimap-mono/commit/981cf15a2879d5bb454c97b602cf6605bd5d0048))

## [1.8.0](https://github.com/RepliMap/replimap-mono/compare/replimap-mono-v1.7.0...replimap-mono-v1.8.0) (2026-10-01)


### Features

* **api:** add email channel to ops alerts ([8ff3bbd](https://github.com/RepliMap/replimap-mono/commit/8ff3bbd6a9dbacc03dde70baa5faa9b822174008))
* **api:** admin-issued offline license blob for Sovereign ([dab533f](https://github.com/RepliMap/replimap-mono/commit/dab533f198b579e93878ad37b1dad5e78a462f03))
* **api:** enforce data retention with a daily cron ([e0d5ba7](https://github.com/RepliMap/replimap-mono/commit/e0d5ba726e00ce20a7e205838623bdf4fae20e7c))
* **web:** add /demo page with the synthetic account graph and generated Terraform ([a94674a](https://github.com/RepliMap/replimap-mono/commit/a94674affdb2faa21c236d3399a602795fb9b73f))
* **web:** add /security page listing every network destination ([09bb587](https://github.com/RepliMap/replimap-mono/commit/09bb58762a93ca6700a7af2e8e92324721baf95a))
* **web:** add production CSP and hardening headers ([68b8a09](https://github.com/RepliMap/replimap-mono/commit/68b8a0940afc761231289d95949e2795fe5e64c7))
* **web:** contractor-takeover hero with copyable install command ([7c9c797](https://github.com/RepliMap/replimap-mono/commit/7c9c7978497f30809f3de5203f541767dc1e4eb4))


### Bug Fixes

* **api:** correct device-limit advice and stop logging key material ([1e97cf1](https://github.com/RepliMap/replimap-mono/commit/1e97cf1b09d7cb1f295691574c2f103935f3c9a5))
* **api:** reduce Sovereign offline grace from 365 to 30 days ([6c2932b](https://github.com/RepliMap/replimap-mono/commit/6c2932b878b37fa92bbbc8a1f7e5df5dc5725352))
* **api:** require Clerk auth and session binding for checkout and license lookup ([f0bd0e8](https://github.com/RepliMap/replimap-mono/commit/f0bd0e817adb701dc8ded57756dce45cde2823b9))
* **api:** treat machines = -1 as unlimited ([8f86394](https://github.com/RepliMap/replimap-mono/commit/8f863946e94c1ca7b2dcefe85b37c8d828df5953))
* **deps:** clear critical/high prod advisories (next, clerk, hono, drizzle, transitive) ([5c6aeb7](https://github.com/RepliMap/replimap-mono/commit/5c6aeb743f4b92a3a9ab2c8ed0d3eb50e3e1026d))
* **web:** align offline and air-gapped claims; drop unimplemented signature and white-label claims ([1eb7e14](https://github.com/RepliMap/replimap-mono/commit/1eb7e1434ae82241f3ae716cb7a171590f5ba727))
* **web:** align privacy policy with what is actually collected ([4369f08](https://github.com/RepliMap/replimap-mono/commit/4369f08e49c079877860ba72b9cf7cbdc05e8bac))
* **web:** list only implemented Team features; show device limits ([59d1499](https://github.com/RepliMap/replimap-mono/commit/59d149997aed99d4d825549e14761f91c82a6d23))
* **web:** retry 5xx on checkout success poll and distinguish end states ([b45dc8a](https://github.com/RepliMap/replimap-mono/commit/b45dc8a0db1600d0530ca97ba323d1bbd4b9ba6e))
* **web:** send Clerk bearer token on checkout create and license lookup ([b0fbfcc](https://github.com/RepliMap/replimap-mono/commit/b0fbfcc00d67725e732a90aff570f12c01c59061))


### Documentation

* **api:** drop unimplemented SSO/signature/white-label wording from feature comments ([8017733](https://github.com/RepliMap/replimap-mono/commit/8017733a9f88d984894874a7b32dcc106038eed6))
* **web:** 0.6.1 version and changelog highlights ([170ef0d](https://github.com/RepliMap/replimap-mono/commit/170ef0d05bf94ffcbe0eeeea9b1314bca32f2f8a))
* **web:** document air-gapped license activation commands ([8179f1d](https://github.com/RepliMap/replimap-mono/commit/8179f1da6315307c0ec2ff04e9bb8b58ed4a5833))
* **web:** privacy retention section, air-gapped activation, grace values ([41c6ace](https://github.com/RepliMap/replimap-mono/commit/41c6ace53837099fb7846f9657fe1b5e20e8a510))
* **web:** sync docs with RepliMap CLI 0.6.0 ([1d22199](https://github.com/RepliMap/replimap-mono/commit/1d22199682b2227f605b58126bf5bdeacde00851))


### Refactoring

* **api:** remove endpoints no shipped CLI calls and freeze usage counters ([a9018a0](https://github.com/RepliMap/replimap-mono/commit/a9018a066d63231a9f02badd943cedac13c4857e))

## [1.7.0](https://github.com/RepliMap/replimap-mono/compare/replimap-mono-v1.6.0...replimap-mono-v1.7.0) (2026-09-27)


### Features

* **web:** convert apps/web to a Next.js static export for Cloudflare ([e3db5d6](https://github.com/RepliMap/replimap-mono/commit/e3db5d659d0f93607f93f74ae947055d7bc31cef))


### Bug Fixes

* **api:** move dev routes above [vars] so wrangler binds api-dev custom domain ([d0658eb](https://github.com/RepliMap/replimap-mono/commit/d0658eb8f2242c6c6af2d0ecb57c52286ababcaa))
* **api:** point error-message links at pages that exist ([eda36f4](https://github.com/RepliMap/replimap-mono/commit/eda36f46da9b2830187cec8bcce94b4373394185))
* **web:** serve opengraph-image as image/png on static assets ([e7edaf9](https://github.com/RepliMap/replimap-mono/commit/e7edaf9de82546875300564b7e5692f7ebd509da))


### Documentation

* record web hosting decision (static export on Workers Static Assets) ([9952862](https://github.com/RepliMap/replimap-mono/commit/9952862d53f942cb1464d3946cc7ebf8673f848f))

## [1.6.0](https://github.com/RepliMap/replimap-mono/compare/replimap-mono-v1.5.0...replimap-mono-v1.6.0) (2026-08-10)


### Features

* **api:** push [Stripe][MANUAL_REVIEW] to an ops-alert webhook (B-3) ([a66ea8e](https://github.com/RepliMap/replimap-mono/commit/a66ea8e2ff012134407fdb781d9880ebf5e39ac6))


### Bug Fixes

* **api:** backdate license blob nbf by 300s to tolerate client clock skew ([fa105b8](https://github.com/RepliMap/replimap-mono/commit/fa105b8e077caf440e765e787ad3f9803a306095))
* **api:** exclude free-tier plans from Path B post-checkout license lookup ([6ef4d4f](https://github.com/RepliMap/replimap-mono/commit/6ef4d4f466ededfc9dbf5fae320d60cea3044684))
* **funnel:** post-purchase last-mile — real activation command, license email delivery, honest tier claims ([c90b75c](https://github.com/RepliMap/replimap-mono/commit/c90b75c963b2ee107de003ab01cff53e2b4098bb))
* **web:** align marketing copy with shipped product and ratified positioning ([8d61856](https://github.com/RepliMap/replimap-mono/commit/8d6185677190d0f4b76ab59eaa178ad886e3d178))
* **web:** full-site accuracy pass — docs verified against CLI v0.4.11 ([56bd074](https://github.com/RepliMap/replimap-mono/commit/56bd0740349be1d97494f75db089dac86d555cb1))


### Documentation

* B-3 shipped (ops-alert webhook, needs receiver secret) + B-4 resolved in CLI repo ([f93d0df](https://github.com/RepliMap/replimap-mono/commit/f93d0dfbbe161d42f1e882d04a5b4c67758d90e5))
* checklist §1.1-§1.5 updated with 2026-07-09 verification evidence ([6610d60](https://github.com/RepliMap/replimap-mono/commit/6610d606ea478183138feb2a0f5e45ab6c68482d))
* close A-2/A-3 residuals — live-verified via Vercel prod env credentials ([81d8931](https://github.com/RepliMap/replimap-mono/commit/81d89311f90d810f026e4b1d941cc200d928b9dd))
* payment prod-hardening TODO from 2026-07-09 code inventory ([511faf2](https://github.com/RepliMap/replimap-mono/commit/511faf233608c98e27f47d5790bcf6bae80aea5f))
* record 2026-07-09 execution — group A complete, B-1/B-2/B-5 done, deployed ([38726e1](https://github.com/RepliMap/replimap-mono/commit/38726e1e95eaee6bed15a8ffbc561549aa84f042))
* runbook state update — signing live on dev+prod; nbf leeway follow-ups ([e581a22](https://github.com/RepliMap/replimap-mono/commit/e581a22a4da2770615a70bf8d3cb314a6965fd13))
* **web:** sync CLI reference to v0.5.x ([d809544](https://github.com/RepliMap/replimap-mono/commit/d809544fba2c10d236aab2cfb6bf9dd5ca67aab4))

## [1.5.0](https://github.com/RepliMap/replimap-mono/compare/replimap-mono-v1.4.3...replimap-mono-v1.5.0) (2026-07-07)


### Features

* **api:** add GET /v1/checkout/session/:id/license post-payment lookup ([ffdb8b4](https://github.com/RepliMap/replimap-mono/commit/ffdb8b475bbbec401b17a720b820cb3782f87533))
* **api:** add getLicenseByUserEmailLatest helper ([1f4134e](https://github.com/RepliMap/replimap-mono/commit/1f4134ebea41473bcbdb56218377be525f7e96ba))
* **api:** add POST /v1/license/provision-community for free-tier auto-signup ([c7d71e5](https://github.com/RepliMap/replimap-mono/commit/c7d71e5d3e1a83e5338b5951670f2153367b77e6))
* **api:** add RATE_LIMIT_DISABLED env flag for local dev/e2e ([7fbff44](https://github.com/RepliMap/replimap-mono/commit/7fbff449a531e2b7c7b0d735c241b9bd56c664ed))
* **api:** extend handleCreateCheckout to support lifetime billing ([704ded8](https://github.com/RepliMap/replimap-mono/commit/704ded807d0335efb58252f134ccd93181e6d924))
* **api:** sign /v1/license/validate license_blob per Blob Format Contract v1 ([cd58f29](https://github.com/RepliMap/replimap-mono/commit/cd58f29819c91cb41d4bdb0e6861e6fb44bfb883))
* **billing:** switch to live Stripe price IDs, allow www + apex CORS, ([b39d4ac](https://github.com/RepliMap/replimap-mono/commit/b39d4ac62f131257677cd30f01f68422ef809abd))
* **payments:** harden Stripe webhook flow, add license CSPRNG, and require auth on community provisioning ([a570276](https://github.com/RepliMap/replimap-mono/commit/a5702768272a4c9d565056827c3b8dc55fe3e9cc))
* **web:** add cta-links helper with checkoutHref/freeSignupHref ([a276fbf](https://github.com/RepliMap/replimap-mono/commit/a276fbf96c743466ce30be196e721ac45fdb2064))
* **web:** add getCheckoutLicense + provisionCommunityLicense api clients ([3e18dba](https://github.com/RepliMap/replimap-mono/commit/3e18dba37a51adb7f91f3b222dffa3b4802233f7))
* **web:** poll and display license key on /checkout/success page ([06ba075](https://github.com/RepliMap/replimap-mono/commit/06ba075cc399642fbfcb4cabfbe403a5595354a7))
* **web:** route header + bottom CTAs to sign-up instead of Tally ([aee075c](https://github.com/RepliMap/replimap-mono/commit/aee075c9b05f3de057c64422e76dee6d6a1eb402))
* **web:** route hero 'Get Started Free' to Clerk sign-up ([d8226e6](https://github.com/RepliMap/replimap-mono/commit/d8226e6c9c82d6378b329e01f93a9cf1e8b582b0))
* **web:** route pricing CTAs to checkout + support lifetime in /checkout ([556db81](https://github.com/RepliMap/replimap-mono/commit/556db819e6f81b45e6b134b0852174cf489d32d7))


### Bug Fixes

* **api:** add migration to bootstrap Drizzle schema on local D1 ([aa29216](https://github.com/RepliMap/replimap-mono/commit/aa29216bd7410de1edb72df95a23d286563e2db0))
* **api:** guard checkout-license route so it doesn't swallow all GET requests ([6aa25dc](https://github.com/RepliMap/replimap-mono/commit/6aa25dc329fbdc8269fefeb13aa4b29e291b4d43))
* **api:** self-heal subscription.created when user not yet in DB ([df74f99](https://github.com/RepliMap/replimap-mono/commit/df74f99c851e18ec90183a274c245b108586ff25))
* **dashboard:** populate device list, per-plan limits, grace days, expiry (followups [#6](https://github.com/RepliMap/replimap-mono/issues/6)/[#7](https://github.com/RepliMap/replimap-mono/issues/7)) ([2e4b6d0](https://github.com/RepliMap/replimap-mono/commit/2e4b6d02abce4829ff0686775b18d95878db733d))
* **web:** add X-Internal-Auth header to provision-community request ([8f83d6f](https://github.com/RepliMap/replimap-mono/commit/8f83d6f9d04b64f3feb9f6950d51b12f672247c8))
* **web:** force-dynamic on /checkout to fix SSG prerender of Clerk hooks ([8c846b5](https://github.com/RepliMap/replimap-mono/commit/8c846b56b79260f98243eeaebae2828663b3a531))
* **web:** guard license.fingerprints access against undefined ([7b829cd](https://github.com/RepliMap/replimap-mono/commit/7b829cdbd65cb09be00bc9ac0f5a7e20cbf09d4c))
* **webhook:** backfill billing period from subscription items, retry ([2134d8b](https://github.com/RepliMap/replimap-mono/commit/2134d8b65e7d236a114605d0c71093f156013612))
* **webhook:** resolve customer email via customer_details fallback, refuse to guess plan on unresolvable lifetime payments ([3164b1b](https://github.com/RepliMap/replimap-mono/commit/3164b1bbafa674dd3fed161b5bae64dae160be53))
* **webhook:** resolve invoice subscription id via parent.subscription_details on API &gt;=2025-03-31 ([7640f4a](https://github.com/RepliMap/replimap-mono/commit/7640f4a39491cfa599086b53f42cc74774fed11f))
* **webhook:** resolve refunded charges to licenses via payment_intent, always create customers on lifetime checkout ([06e8111](https://github.com/RepliMap/replimap-mono/commit/06e81116b62509706c21007dcb69036efb2b496c))
* **web:** link Clerk user to license via email, auto-provision community ([30d088f](https://github.com/RepliMap/replimap-mono/commit/30d088f068391b828f949371e3686beba23d3caa))
* **web:** move license fetch/provision to client-side (Cloudflare Bot Fight Mode blocks Vercel SSR requests) ([e6bd1c9](https://github.com/RepliMap/replimap-mono/commit/e6bd1c9f820b58ff4cae61631bfd13c88bb9d9cb))
* **web:** pass license_key as query param to /v1/me/license ([1051aaa](https://github.com/RepliMap/replimap-mono/commit/1051aaa860838207fc156ca596eb72c7069cd144))


### Documentation

* add commercial flow testing guide ([a1db780](https://github.com/RepliMap/replimap-mono/commit/a1db780a52331396e1bac88c4b8ece21348c1068))
* add production deployment checklist ([3eb9a03](https://github.com/RepliMap/replimap-mono/commit/3eb9a03485422645bd8e1ab3d717a35d067ff2cd))
* add production rollback playbook + follow-ups tracker ([cb38f0e](https://github.com/RepliMap/replimap-mono/commit/cb38f0eb97e0bec90f51b239aff2593bf9a79f5f))
* add repo CLAUDE.md (ops landmines + doc index), sync status across docs ([5a44b75](https://github.com/RepliMap/replimap-mono/commit/5a44b75f1d0c0c494df2ea27fe5954a7ae6580ee))
* complete A6 e2e dev validation log (items 9 + cleanup, D1 restored to baseline) ([b89cf98](https://github.com/RepliMap/replimap-mono/commit/b89cf989444836ca43938d84ed076891709c62cb))
* correct §1.3 — prod D1 needs ledger alignment, not migration apply ([a145d42](https://github.com/RepliMap/replimap-mono/commit/a145d42f82555c697c8dc5d59248b0252e7c3fb9))
* deploy runbook for Ed25519 license-blob signing go-live (Phase 4) ([611f106](https://github.com/RepliMap/replimap-mono/commit/611f106f02038507a0270cc27d2f5cbe110e0a74))
* document commercial flow e2e harness and update README ([7ad9b2e](https://github.com/RepliMap/replimap-mono/commit/7ad9b2e10be8232fbfd5cb7f509a9dc0ea652300))
* mark §5 rollout complete (prod deployed f62bd94c) ([cbdc51d](https://github.com/RepliMap/replimap-mono/commit/cbdc51db956ac55c58f7df09133d203331e86233))
* mark checklist §1.5 (post-deploy smoke test) done, link live e2e evidence ([61fb196](https://github.com/RepliMap/replimap-mono/commit/61fb1965b3c2042d306165e91590edc565b7a5a7))
* mark followups [#6](https://github.com/RepliMap/replimap-mono/issues/6)/[#7](https://github.com/RepliMap/replimap-mono/issues/7) deployed to prod (API 90bfc4ca), CI green ([04b86eb](https://github.com/RepliMap/replimap-mono/commit/04b86ebf34de4a89c9866af5f24a26b450a45779))
* mark followups [#6](https://github.com/RepliMap/replimap-mono/issues/6)/[#7](https://github.com/RepliMap/replimap-mono/issues/7) fixed; add [#8](https://github.com/RepliMap/replimap-mono/issues/8) (license key as URL query param — ([2e4b6d0](https://github.com/RepliMap/replimap-mono/commit/2e4b6d02abce4829ff0686775b18d95878db733d))
* record first live production end-to-end smoke test (payment + refund/cancel) ([0a098f4](https://github.com/RepliMap/replimap-mono/commit/0a098f4029d13f47e6e4eecba4db6be3bffa5b3c))

## [1.4.3](https://github.com/RepliMap/replimap-mono/compare/replimap-mono-v1.4.2...replimap-mono-v1.4.3) (2026-01-23)


### Bug Fixes

* remove broken footer links and redirect to GitHub ([ae36c39](https://github.com/RepliMap/replimap-mono/commit/ae36c3942f6959da6ec6cfd636e969d328a2f41f))
* remove broken footer links and redirect to GitHub ([336c4af](https://github.com/RepliMap/replimap-mono/commit/336c4af69a1be60d3355fcf0635b3db49ba402a8))
* update Changelog link to CHANGELOG.md ([7f468ac](https://github.com/RepliMap/replimap-mono/commit/7f468ac7b6a5a84af0aa8d065e58605f1d005bb6))

## [1.4.2](https://github.com/RepliMap/replimap-mono/compare/replimap-mono-v1.4.1...replimap-mono-v1.4.2) (2026-01-22)


### Bug Fixes

* add Firefox compatibility for CSS colors, scrollbar, and backdrop-filter ([d04ff5c](https://github.com/RepliMap/replimap-mono/commit/d04ff5c462cebbc675cd09b2cdf6c8de51cbde08))
* add Firefox compatibility for CSS colors, scrollbar, and backdrop-filter ([49249f7](https://github.com/RepliMap/replimap-mono/commit/49249f78b6dcfc68ba277b2a67915e0a03e643ee))

## [1.4.1](https://github.com/RepliMap/replimap-mono/compare/replimap-mono-v1.4.0...replimap-mono-v1.4.1) (2026-01-22)


### Bug Fixes

* correct FUNDING.yml pricing link and remove enterprise ([b23a6cb](https://github.com/RepliMap/replimap-mono/commit/b23a6cba964076de510cc9d10a1feb3630f6fff2))
* correct FUNDING.yml pricing link and remove enterprise ([c6b9176](https://github.com/RepliMap/replimap-mono/commit/c6b9176791fde8328fe880cdf9a512d302fd8477))

## [1.4.0](https://github.com/RepliMap/replimap-mono/compare/replimap-mono-v1.3.2...replimap-mono-v1.4.0) (2026-01-22)


### Features

* **web:** update GitHub links to use public community repo ([a6072a6](https://github.com/RepliMap/replimap-mono/commit/a6072a6982e55c8757457c217da2181ce9c62d68))
* **web:** update GitHub links to use public community repo ([c1e2d86](https://github.com/RepliMap/replimap-mono/commit/c1e2d860721cfa7b055d8c1edb5082e35161e40c))

## [1.3.2](https://github.com/RepliMap/replimap-mono/compare/replimap-mono-v1.3.1...replimap-mono-v1.3.2) (2026-01-20)


### Bug Fixes

* **web:** bypass Clerk middleware for sitemap.xml and robots.txt ([02eb8fc](https://github.com/RepliMap/replimap-mono/commit/02eb8fcf2a706ee50306383217b3d943d04d2098))
* **web:** bypass Clerk middleware for sitemap.xml and robots.txt ([1c0dc38](https://github.com/RepliMap/replimap-mono/commit/1c0dc38d4e20118410bf6ee23295e5a482b57d0e))

## [1.3.1](https://github.com/RepliMap/replimap-mono/compare/replimap-mono-v1.3.0...replimap-mono-v1.3.1) (2026-01-20)


### Bug Fixes

* **web:** resolve sitemap and middleware issues for Vercel deployment ([8b53d25](https://github.com/RepliMap/replimap-mono/commit/8b53d25384064f2b1059632e765ccb6006fcee8e))
* **web:** resolve sitemap and middleware issues for Vercel deployment ([e22d8d6](https://github.com/RepliMap/replimap-mono/commit/e22d8d6f9611cc7170da52ade87f651c4d4cea4d))

## [1.3.0](https://github.com/RepliMap/replimap-mono/compare/replimap-mono-v1.2.1...replimap-mono-v1.3.0) (2026-01-20)


### Features

* **web:** fix critical SEO issues and add AI-friendly infrastructure ([72f0c2b](https://github.com/RepliMap/replimap-mono/commit/72f0c2b385ec7be74853a829e3f237aada3de81c))
* **web:** fix critical SEO issues and add AI-friendly infrastructure ([cc61b9e](https://github.com/RepliMap/replimap-mono/commit/cc61b9e521130b21a447ac10880170ccf7a432d2))
* **web:** implement SEO improvements with SSOT pricing and dynamic OG images ([2afbe41](https://github.com/RepliMap/replimap-mono/commit/2afbe41ad9c9ba38df14b505fc3c52ee78f49278))


### Bug Fixes

* **web:** remove docs opengraph-image incompatible with catch-all route ([033dab9](https://github.com/RepliMap/replimap-mono/commit/033dab901ddfd8a6b6be1461149e5054e47f4fcc))

## [1.2.1](https://github.com/RepliMap/replimap-mono/compare/replimap-mono-v1.2.0...replimap-mono-v1.2.1) (2026-01-20)


### Bug Fixes

* **api:** use PKCS8/SPKI format for Ed25519 keys ([37d90af](https://github.com/RepliMap/replimap-mono/commit/37d90af14df7daae981a888e142301df56e2c4e5))
* **api:** use PKCS8/SPKI format for Ed25519 keys ([904d9a0](https://github.com/RepliMap/replimap-mono/commit/904d9a0eecee2c382a4f2a04662d06454a967a20))

## [1.2.0](https://github.com/RepliMap/replimap-mono/compare/replimap-mono-v1.1.2...replimap-mono-v1.2.0) (2026-01-20)


### Features

* **api:** implement backend license system for CLI Phase 3 ([4030a1b](https://github.com/RepliMap/replimap-mono/commit/4030a1bd5d5efcf5bf18aba7f0325f9d6e7d6bd2))
* **api:** implement backend/frontend license system for CLI Phase 3 ([41abb0c](https://github.com/RepliMap/replimap-mono/commit/41abb0c49f0a0765c599fe6c032de8686992d36e))
* **web:** implement license dashboard for CLI Phase 3 ([bfb822a](https://github.com/RepliMap/replimap-mono/commit/bfb822a9e20edc73fb9641467925282f567d2c2e))


### Bug Fixes

* **api:** SQLite cannot add UNIQUE column directly ([5fb172a](https://github.com/RepliMap/replimap-mono/commit/5fb172ae63667b1a45087bb29f59dcc7a18d7ea2))

## [1.1.2](https://github.com/RepliMap/replimap-mono/compare/replimap-mono-v1.1.1...replimap-mono-v1.1.2) (2026-01-16)


### Bug Fixes

* **api:** update billing handler to use v4.0 plan names ([18417ac](https://github.com/RepliMap/replimap-mono/commit/18417ac234c62273f2440c239a67073d8a40a0c9))


### Refactoring

* **api:** remove legacy plan names and fix test mocks ([ae411c1](https://github.com/RepliMap/replimap-mono/commit/ae411c103871656157736ea7ecf7284bc9caa160))

## [1.1.1](https://github.com/RepliMap/replimap-mono/compare/replimap-mono-v1.1.0...replimap-mono-v1.1.1) (2026-01-16)


### Documentation

* update documentation for v4.0 pricing tiers ([d5d341a](https://github.com/RepliMap/replimap-mono/commit/d5d341a4f8293fd9579d350ade0798f5a914b4d8))
* update documentation for v4.0 pricing tiers ([44a1c8f](https://github.com/RepliMap/replimap-mono/commit/44a1c8f8281e7f7c651b9e9da919e847cfcd3f72))

## [1.1.0](https://github.com/RepliMap/replimap-mono/compare/replimap-mono-v1.0.2...replimap-mono-v1.1.0) (2026-01-15)


### Features

* **pricing:** implement v4.0 pricing transformation ([8e59f51](https://github.com/RepliMap/replimap-mono/commit/8e59f510b7cec4ede843accaddf7c3e0d96bf1dd))
* **pricing:** implement v4.0 pricing transformation ([114b844](https://github.com/RepliMap/replimap-mono/commit/114b844b07ace38c350cc8126150eb2bd8816e56))

## [1.0.2](https://github.com/RepliMap/replimap-mono/compare/replimap-mono-v1.0.1...replimap-mono-v1.0.2) (2026-01-15)


### Bug Fixes

* **ci:** remove redundant Vercel deploy workflow ([bfcdcf4](https://github.com/RepliMap/replimap-mono/commit/bfcdcf4115c28b725661e3b7bfbff0fa1db18b9d))
* **ci:** remove redundant Vercel deploy workflow ([ff0d312](https://github.com/RepliMap/replimap-mono/commit/ff0d3124f7e676e94d0300db54af479e883af2d6))

## [1.0.1](https://github.com/RepliMap/replimap-mono/compare/replimap-mono-v1.0.0...replimap-mono-v1.0.1) (2026-01-15)


### Bug Fixes

* **ci:** remove duplicate pnpm version specification ([791c0f3](https://github.com/RepliMap/replimap-mono/commit/791c0f3a926ad36f6c34d0a0bf747194a9a20cca))
* **ci:** remove duplicate pnpm version specification ([cfa7b36](https://github.com/RepliMap/replimap-mono/commit/cfa7b361a8e20f258abb27c1c4ef27d84c707645))

## 1.0.0 (2026-01-15)


### Bug Fixes

* sync pnpm-lock.yaml with apps/api/package.json ([1b3e3ac](https://github.com/RepliMap/replimap-mono/commit/1b3e3ac72f4c67f187d0a909bc927e8c1485f955))
* sync pnpm-lock.yaml with apps/api/package.json ([75477c9](https://github.com/RepliMap/replimap-mono/commit/75477c91712ffdade636445622da800ec6ac830f))

## [Unreleased]

### Added
- Monorepo structure with Turborepo
- Shared configuration package
- GitHub Actions CI/CD pipelines
- Comprehensive Makefile for development commands
- Cross-platform development support (Linux, macOS, Windows/WSL)

### Changed
- Migrated from multi-repo to monorepo architecture
- Removed CLI from public repo (moved to private repo)

## [0.5.0] - 2025-01-15

### Added
- Initial monorepo release
- Web dashboard (Next.js 16)
- API backend (Hono + Cloudflare Workers)

### Security
- Integrated CodeQL scanning
- Added Dependabot for automated updates

---

[Unreleased]: https://github.com/RepliMap/replimap-mono/compare/v0.5.0...HEAD
[0.5.0]: https://github.com/RepliMap/replimap-mono/releases/tag/v0.5.0
