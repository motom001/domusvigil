# Changelog

## [0.3.0](https://github.com/motom001/domusvigil/compare/v0.2.0...v0.3.0) (2027-01-02)


### Security

**Update to 0.3.0 if you run an earlier version.** Before it, DomusVigil did not check which page a change came from. Another page on the same host (on another port) or on a sister address of the same domain could make changes with the sign-in of an admin who had it open in the same browser: for example replace the key of the reading interface, or start an update that CustosHome allows. It could not read the answers. 0.2.0 and every image `next` built before 0.3.0 are affected.

With Docker Compose: `docker compose pull && docker compose up -d`.


### Features

* accept, mute and note single values ([#8](https://github.com/motom001/domusvigil/issues/8)) ([a4b228e](https://github.com/motom001/domusvigil/commit/a4b228ec592a2c8380431b6a8df4d56cb207715d))
* ask once in CustosHome for a whole update or removal ([#42](https://github.com/motom001/domusvigil/issues/42)) ([8877b5a](https://github.com/motom001/domusvigil/commit/8877b5af3173bfee2b7258df97e7868ed0517da6))
* choose when newer versions are looked up, and watch a search ([#12](https://github.com/motom001/domusvigil/issues/12)) ([349da09](https://github.com/motom001/domusvigil/commit/349da09fcde055a05e2e526f568ceb931d0ae70f))
* give faults and states to MQTT and let another program read them ([#46](https://github.com/motom001/domusvigil/issues/46)) ([eef7439](https://github.com/motom001/domusvigil/commit/eef743909bde8c7821f77e2c47b8fe1b010e9819))
* group the version check by address and allow a status check once a day ([#37](https://github.com/motom001/domusvigil/issues/37)) ([0e3fa63](https://github.com/motom001/domusvigil/commit/0e3fa639a520d0e5d5b1144a9a9560d371fb3aed))
* hide what somebody knows about until its state changes ([#26](https://github.com/motom001/domusvigil/issues/26)) ([cbdfbeb](https://github.com/motom001/domusvigil/commit/cbdfbebcd8930c15a72e7f5234172434772b7162))
* keep settled faults beside the open ones ([#7](https://github.com/motom001/domusvigil/issues/7)) ([d529328](https://github.com/motom001/domusvigil/commit/d529328fbb9300924e2094815a9b11ca6bfd7037))
* know the apps of the family by the labels of their container ([#39](https://github.com/motom001/domusvigil/issues/39)) ([6209c73](https://github.com/motom001/domusvigil/commit/6209c731fb4fe8f505ad8b995d3337d665e4aa74))
* lead from a step to its entry under Monitoring ([#18](https://github.com/motom001/domusvigil/issues/18)) ([0977c66](https://github.com/motom001/domusvigil/commit/0977c66f3baf63e9520694940dc745faf6c5ee5a))
* let a person say which state of a yes or no is normal ([#13](https://github.com/motom001/domusvigil/issues/13)) ([a610fed](https://github.com/motom001/domusvigil/commit/a610fed76f01c266eb2139349d60249a117bd677))
* link values and entries to the system they come from ([#14](https://github.com/motom001/domusvigil/issues/14)) ([950ab24](https://github.com/motom001/domusvigil/commit/950ab245924a5fdce3d72ef402e195d38dd3b73e))
* list the entries behind a value, each with a link to its page ([#30](https://github.com/motom001/domusvigil/issues/30)) ([53c8b4e](https://github.com/motom001/domusvigil/commit/53c8b4ea4c95316e41e7617f7b6fad7bc20dfdcd))
* name newer versions, link their release and let them be skipped ([#10](https://github.com/motom001/domusvigil/issues/10)) ([6ee0344](https://github.com/motom001/domusvigil/commit/6ee03447dd77e9a2ddcd88ff7c817b496d248e6f))
* name the connection in the title of a fault ([#9](https://github.com/motom001/domusvigil/issues/9)) ([c6f73be](https://github.com/motom001/domusvigil/commit/c6f73beb9fb65789463371eb3e77e8d9ebf3f2a7))
* name unknown containers after their image, as the registry writes it ([#20](https://github.com/motom001/domusvigil/issues/20)) ([838e353](https://github.com/motom001/domusvigil/commit/838e35396febbff3158bd2b1eb4404ca84f76efe))
* put a container with the connection that is still watched ([#17](https://github.com/motom001/domusvigil/issues/17)) ([b378efe](https://github.com/motom001/domusvigil/commit/b378efe260db36639d2b00adcb8f56ec875e72f2))
* put the checks and the version check under Settings and give every area an icon ([#31](https://github.com/motom001/domusvigil/issues/31)) ([8f87999](https://github.com/motom001/domusvigil/commit/8f87999462214ab1bfa49d9a9c46e0518b752f5f))
* remove images no container uses ([#40](https://github.com/motom001/domusvigil/issues/40)) ([14d314f](https://github.com/motom001/domusvigil/commit/14d314f630efbec3d913b93cb51a75a4ef67e8e8))
* require a passkey or a second factor, and hold people to it ([#38](https://github.com/motom001/domusvigil/issues/38)) ([1e55c04](https://github.com/motom001/domusvigil/commit/1e55c0491de95f15e502bbf9f528baef892a7e86))
* say what a system checks and how it is now ([#16](https://github.com/motom001/domusvigil/issues/16)) ([10695fe](https://github.com/motom001/domusvigil/commit/10695fe449812d48aab0d55cb143a47fa1bb9b0a))
* say when the home was last checked and check again from the dashboard ([#41](https://github.com/motom001/domusvigil/issues/41)) ([a855fb0](https://github.com/motom001/domusvigil/commit/a855fb03a71a4f1bf031ed9bf6beb05adb96c4f4))
* show code scanning findings of a repository and say what is not checked ([#45](https://github.com/motom001/domusvigil/issues/45)) ([38ebcae](https://github.com/motom001/domusvigil/commit/38ebcae3198df8e5b60f74f6a819eb71c1dc2c47))
* show each version once and say why a newer one is unknown ([#24](https://github.com/motom001/domusvigil/issues/24)) ([9ce9b7c](https://github.com/motom001/domusvigil/commit/9ce9b7c666cf64cb52c447f137b90b1597e16a67))
* show switches and units where monitoring is set ([#11](https://github.com/motom001/domusvigil/issues/11)) ([369c348](https://github.com/motom001/domusvigil/commit/369c3485bd4b038ba6e88ac8954711f3cfe0d8c9))
* show the steps of a check and put the buttons of the connection in one row ([#27](https://github.com/motom001/domusvigil/issues/27)) ([c154a18](https://github.com/motom001/domusvigil/commit/c154a18a3dc03d99698b3359f80e1a89d9877abd))
* show values with their entry and explain the address ([#23](https://github.com/motom001/domusvigil/issues/23)) ([3f701a5](https://github.com/motom001/domusvigil/commit/3f701a58a17271f1a92fb9afe1ff74b4a7483f94))
* show values with their entry and say what in order means ([#15](https://github.com/motom001/domusvigil/issues/15)) ([6726827](https://github.com/motom001/domusvigil/commit/67268276054ca37d4fc80d3f865a71ae1bdf063f))
* take sign-in protection from basis-app ([#43](https://github.com/motom001/domusvigil/issues/43)) ([7e74752](https://github.com/motom001/domusvigil/commit/7e7475262603077c5a796a577bff2e5893a8fd4e))
* try a version search again when a server only hiccups ([#49](https://github.com/motom001/domusvigil/issues/49)) ([50d7bf3](https://github.com/motom001/domusvigil/commit/50d7bf3a04b2db3839c1921043da728ea9ba8982))
* update a container from the page of its new version ([#33](https://github.com/motom001/domusvigil/issues/33)) ([fa6f564](https://github.com/motom001/domusvigil/commit/fa6f564f0d6a1c95be6ec29591f1d8feda462d45))
* watch the home and show it on a dashboard ([#5](https://github.com/motom001/domusvigil/issues/5)) ([8ad2e64](https://github.com/motom001/domusvigil/commit/8ad2e649199018decaa22b686af1cff30c75c0aa))
* write everything DomusVigil does into the log ([#36](https://github.com/motom001/domusvigil/issues/36)) ([ac9fef3](https://github.com/motom001/domusvigil/commit/ac9fef331c8005e515b08bf429855d4be51dec55))


### Bug Fixes

* call entities entities and take the address from CustosHome ([#28](https://github.com/motom001/domusvigil/issues/28)) ([039aed7](https://github.com/motom001/domusvigil/commit/039aed770ba26362a2c69061cffa49237c90a9ea))
* join an app and its container although they write the version differently ([#25](https://github.com/motom001/domusvigil/issues/25)) ([cce8fda](https://github.com/motom001/domusvigil/commit/cce8fdaad9444b865a4822e8a16ad74e66640f5c))
* make only the arrow beside a value the link ([#44](https://github.com/motom001/domusvigil/issues/44)) ([3416ae7](https://github.com/motom001/domusvigil/commit/3416ae74997024466cec3afb0767dfaddc418f2a))
* name the choice of the normal state ([#21](https://github.com/motom001/domusvigil/issues/21)) ([f68f2eb](https://github.com/motom001/domusvigil/commit/f68f2eb7d0f61b18fdb1c93dc54bcd64af235e12))
* name the most severe findings of a repository first ([#48](https://github.com/motom001/domusvigil/issues/48)) ([eb4cfc2](https://github.com/motom001/domusvigil/commit/eb4cfc294cd0fd8d5e9421c55ae778fa299c874e))
* name the tool CustosHome turns down during an update ([#35](https://github.com/motom001/domusvigil/issues/35)) ([58bc043](https://github.com/motom001/domusvigil/commit/58bc043681c47d6503246b326d1db397077584a7))
* no longer show a connection that CustosHome does not name ([#29](https://github.com/motom001/domusvigil/issues/29)) ([7c25fe9](https://github.com/motom001/domusvigil/commit/7c25fe9513becacdc51b21a7cbb060a9b61268a9))
* no longer tell people to sign in with the first account ([#22](https://github.com/motom001/domusvigil/issues/22)) ([1d8752d](https://github.com/motom001/domusvigil/commit/1d8752d410db7662bc2a7fd557b542968ff098cf))
* open the very update and leave out raw firmware numbers ([#32](https://github.com/motom001/domusvigil/issues/32)) ([489adbd](https://github.com/motom001/domusvigil/commit/489adbd20328f48b8ce5e4725155bea2609c3db5))
* show the plain version number without the time of the build ([#19](https://github.com/motom001/domusvigil/issues/19)) ([d2843d8](https://github.com/motom001/domusvigil/commit/d2843d8b0586b699b5afd1b6c18b7fb6acbef5f0))
* stop at once when the container is renewed ([#34](https://github.com/motom001/domusvigil/issues/34)) ([0ae4de9](https://github.com/motom001/domusvigil/commit/0ae4de939be7f4347dfdcd6fe73c379726b6d93e))
* take changes only from pages of the app ([#50](https://github.com/motom001/domusvigil/issues/50)) ([29bd367](https://github.com/motom001/domusvigil/commit/29bd367e1c67f40d2738ca500e93691101d92680))

## [0.2.0](https://github.com/motom001/domusvigil/compare/v0.1.0...v0.2.0) (2026-12-31)


### Features

* start DomusVigil from the starter of basis-app ([204c5d4](https://github.com/motom001/domusvigil/commit/204c5d47476ab1aedba6762cf9a55e44412f2aec))
