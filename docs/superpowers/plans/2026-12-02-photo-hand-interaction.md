# Photo Hand Interaction Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans. Steps use checkbox syntax for tracking.

**Goal:** Add palm-direction steering, fixed gift ornaments that become orbiting photo cards, pinch-to-enlarge, release-to-return, and one local custom photo.

**Architecture:** Extend the existing `core.js` gesture model, `scene.js` Three.js scene, and `app.js` camera/UI controller. Keep the current HandLandmarker VIDEO pipeline and smooth spread state.

**Tech Stack:** Three.js r128, MediaPipe Tasks Vision 1.2.3, vanilla JavaScript, Node test runner, Playwright Core.

**Spec:** `docs/superpowers/specs/2026-12-02-photo-hand-interaction-design.md`

## Global Constraints

- Tree gift count is fixed at 16 on desktop and 12 on mobile; the photo card count always equals that gift count.
- Custom photos remain local and are never uploaded.
- Open palm continues to spread particles persistently; pinch and release operate only while spread is active.
- Camera recognition must continue to work from `file://`, localhost, and GitHub Pages HTTPS.
- Palm x must be mirrored to match the camera preview.
- Pinch must use `distance(thumbTip,indexTip) / distance(wrist,middleMCP)`.
- Fist classification must be evaluated before pinch classification.

## Review Focus

- Pinch at different hand distances: `tests/core.test.cjs::pinch uses normalized thumb-index distance`.
- One-shot pinch events: `tests/core.test.cjs::gesture engine emits pinch start and end once`.
- Palm movement: `tests/core.test.cjs::gesture engine reports palm motion`.
- Fixed count: `tests/browser-smoke.mjs::photo card count equals gift count`.
- Selection and return: `tests/browser-smoke.mjs::selected photo returns to orbit`.
- Custom photo: `tests/browser-smoke.mjs::custom photo replaces one card`.
- Degraded camera: `tests/browser-smoke.mjs::photo controls work without camera`.

## Tasks

### Task 1: Normalized pinch and palm steering

**Files:**
- Modify: `src/core.js`
- Test: `tests/core.test.cjs`

**Interfaces:**
- Produces: `classifyHand()` returns `{isPinching, pinchRatio, extensionRatio, palmAngle, palmX, palmY}`.
- Produces: `GestureEngine.update()` emits `{type:"pinchStart"|"pinchEnd"|"spread"|"collapse"|"presence", motion:{x,y,angle,speed}}`.

- [ ] Write failing tests for normalized pinch, pinch start/end, and palm motion.
- [ ] Run `npm test` and verify the new tests fail.
- [ ] Implement normalized gesture math and temporal pinch state.
- [ ] Run `npm test` and verify all tests pass.

### Task 2: Fixed gifts and orbiting photo cards

**Files:**
- Modify: `src/scene.js`
- Test: `tests/browser-smoke.mjs`

**Interfaces:**
- Produces: `scene.giftCount`, `scene.photoCards`, `scene.selectedPhoto`.
- Produces: `scene.selectPhotoAtHand(rawX, rawY)`, `scene.releasePhoto()`, `scene.setHandSteer(steer)`, `scene.setCustomPhoto(file)`.

- [ ] Write failing browser tests for fixed count, selection, release, and hand steer.
- [ ] Run the browser test and verify failure.
- [ ] Implement gift fade, photo-card textures, non-fixed orbit, pinch selection, and palm steering.
- [ ] Run browser tests and verify success.

### Task 3: Camera gesture wiring and custom-photo UI

**Files:**
- Modify: `src/app.js`
- Modify: `index.html`
- Modify: `src/styles.css`
- Test: `tests/browser-smoke.mjs`

**Interfaces:**
- Consumes: `GestureEngine` pinch events and `scene` card APIs.
- Produces: palm cursor overlay, custom-photo file input, and pinch/release event handling.

- [ ] Write failing UI tests for photo upload control and pinch event wiring.
- [ ] Run browser tests and verify failure.
- [ ] Implement gesture-to-card wiring, custom photo upload, and palm cursor.
- [ ] Run browser tests and verify success.

### Task 4: Research note and full regression

**Files:**
- Create: `docs/gesture-research.md`
- Test: `npm run test:all`

- [ ] Record the relevant GitHub projects and adopted recognition techniques.
- [ ] Run unit, file, browser, and camera suites.
- [ ] Verify public Pages URL and privacy exclusions remain intact.

## Completion Contract

All four tasks are complete only when the full test suite is green, the online HTTPS page loads, the camera path still starts, and a user-selected local photo is visible as one fixed-count card.
