# GFoundation — G Guardian & G Performance 0.1
Local, portable Swift policy module. No dependency on G Alarm, AlarmKit, UIKit, network, storage or external libraries.
- Guardian: deterministic diagnostic precedence; never schedules, cancels, rewrites or repairs alarms. Verified means current observations match, not actual playback.
- Performance: gate optional work during foreground/critical activity and cap failure retry delays at one hour (15/30/60 min). No own timers or background work. Never use to throttle alarm scheduling, archive writes, recovery or required system checks.
- G Alarm uses pinned, byte-identical source copies, so runtime and build do not depend on network access or g-core availability. Sync only after explicit review and regression tests.
- Run `swift test --package-path Modules/GFoundation` twice, plus independent policy tests. G Alarm's existing critical CI is unchanged.
- No claims of actual battery improvement or physical-device readiness until measured. No publication or paid resources required.

## Guardian 2.0
- Pure five-second diagnostic freshness policy; monotonic observation stamps invalidate on revision change or clock anomalies. Observations are never proof of actual sound playback.
- Bounded in-memory history of up to 16 diagnostic issue transitions. Repeated identical issues are deduplicated; recovery allows a later recurrence to be recorded. Busy is not an error. No personal data, disk persistence or telemetry.
- Callers own event invalidation and UI expiration. No timer, polling, system mutation or AlarmKit dependency is introduced by this module. Retain all Guardian 0.1 and Performance tests.

## Performance 2.0
- Pure optional-request admission gate includes archive availability, foreground, busy and critical activity. Monotonic request budget rejects invalid clocks, enforces 30-second manual spacing and caller-selected automatic interval; manual retry may bypass longer automatic backoff, never the minimum spacing or safety gate. Successful requests reset only failure backoff. Separate budgets may be used for geocoding and forecasts. No timers, networking or critical-alarm APIs in this module.
- Tests cover every gate combination, time boundaries, first failure, reset and 100000 synthetic admissions. Benchmark reports observed CPU elapsed time, not an iPhone battery claim.
