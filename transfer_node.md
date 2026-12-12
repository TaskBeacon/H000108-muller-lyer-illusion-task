# T000108 -> H000108 Transfer Audit

## Canonical Source

`T000108-muller-lyer-illusion-task` is canonical. H000108 is a browser-native re-authoring of its stable metadata, configuration, orchestration, vector geometry, trial procedure, and summary formulas after the Python build and task-flow plot passed all gates.

## Alignment Matrix

| Contract | Python canonical | Web port | Status |
|---|---|---|---|
| Identity | T000108 / `muller-lyer-illusion-task` | H000108 / same slug | aligned |
| Conditions | `start_short`, `start_long` | same | aligned |
| Scheduling | 1 block, 20 trials, equal weights, randomized | same native weighted block schedule | aligned |
| Stimulus | 8-deg inward-fin reference left; adjustable outward-fin comparison right; 2-deg fins at 30 deg | same calibrated geometry with browser vector rectangles | aligned |
| Starts / bounds / step | 6.0 / 10.0 deg; 4.0-12.0 deg; 0.10 deg | same | aligned |
| Trial order | fixation -> adjustment -> ITI | same | aligned |
| Timing | 0.5 s -> 15 s total max -> 0.5 s | same, including total adjustment deadline across multiple key steps | aligned |
| Response semantics | Left shortens, Right lengthens, Space confirms | same | aligned |
| Feedback/scoring | none; no correctness | same | aligned |
| Derived data | PSE mean, sample-SD DL, reference-PSE illusion and percent | same formulas | aligned |
| Reduced output | one logical row per trial | same; setup and signal trials excluded | aligned |

## Intentional Web-Only Differences

- Serial triggers are represented by the shared runner's `browser_event` driver.
- Fullscreen, cursor behavior, force quit, participant shell, and export are owned by `psyflow-web`.
- PsychoPy's 4-px line width is represented by a 0.10-deg browser vector thickness to remain visible across browser/device pixel densities.
- Browser font fallbacks and pixel-oriented instruction wrapping replace PsychoPy-specific text layout.
- The web task precompiles up to 100 public `captureResponse` stages; only the next active step runs. Remaining duration is resolved as 15 s minus elapsed active steps, preserving the canonical total deadline without task-local browser plumbing.

The two-trial demo uses both starting conditions and keeps production timing. Only formal sessions run all 20 trials. Both platforms report an early response cap separately as `step_limit`.

## Historical validation of the original transfer

- Task-local TypeScript compilation: PASS.
- Task-local alignment/analysis tests: 3 PASS (bidirectional step logic, exact fin-direction geometry, and PSE/DL/illusion formulas).
- TAPS Web validation: 5 PASS, 0 WARN, 0 FAIL.
- Shared-runner production build: PASS; H000108 is present in the generated 100-task manifest.
- Browser visual audit: PASS for inward reference fins (`>---<`), outward comparison fins (`<--->`), short-start length ratio, Chinese labels, and non-overlapping layout.
- End-to-end browser test used route-level preview overrides only (2 trials; 50-ms fixation/ITI; 1-s deadline): PASS for Right then Left then Space confirmation, timeout, one row per logical trial, equal condition coverage, summary values, and raw JSONL/reduced CSV/reduced JSON downloads. Committed counts and timing remain canonical at 20 trials and 0.5 s / 15 s / 0.5 s.

## Integration

`.github/workflows/notify-psyflow-web.yml` dispatches a shared-runner refresh on pushes to `main`. It expects `TASKBEACON_ORG_DISPATCH_TOKEN` with access to `TaskBeacon/psyflow-web` and `Contents: Read and write`.
