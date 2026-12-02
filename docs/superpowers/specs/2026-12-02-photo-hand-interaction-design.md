# Photo Hand Interaction Design

## Intent

Extend the particle Christmas tree so hand motion controls the scene, gifts become matted photo cards when the palm opens, and a pinch gesture enlarges a card for viewing.

## Approaches

- Extend the existing Three.js scene and HandLandmarker stack. This preserves the current performance and visual system, and can adopt the scale-normalized gesture technique from `Timo8848/gesture-Christmas_tree-3d_with_photo`.
- Port the external Christmas-tree project wholesale. This would duplicate its styling and build a second scene instead of improving the current one.
- Add a separate gesture framework. This would increase bundle size and create another state model without fixing recognition.

The first approach is selected because the current project already has a tested camera pipeline, smooth spread animation, file protocol support, and GitHub Pages deployment.

## Behavior

- Tree gifts: a fixed 16 gift ornaments are attached to the tree. Gift particles fade as the spread animation starts.
- Photo cards: the same 16 gifts become gold-matted photo cards. Cards orbit a center cluster in three lanes with varying radius, height, phase, and slow self-rotation.
- Custom photo: one user-selected local image replaces the first card. No image is uploaded to the server.
- Palm direction: palm tilt and horizontal/vertical motion steer the card orbit and the tree rotation. A visible compass cursor follows the palm.
- Pinch: normalized thumb-index distance selects the card under the palm. Pinching enlarges it in front of the camera; releasing returns it to the orbit.
- Robust recognition: hand size is normalized from wrist to middle MCP; fist is checked before pinch; x is mirrored to match the camera preview; short inference gaps do not immediately drop hand presence.

## Interfaces

- `core.classifyHand(landmarks)` adds `isPinching`, `pinchRatio`, `extensionRatio`, and `palmAngle`.
- `core.GestureEngine.update()` emits `pinchStart` and `pinchEnd`.
- `scene.giftCount` and `scene.photoCards` expose the fixed count.
- `scene.selectPhotoAtHand(rawPalmX, rawPalmY)` selects a card.
- `scene.releasePhoto()` returns the selected card.
- `scene.setHandSteer({x, y, angle, speed})` updates orbit and rotation influence.
- `scene.setCustomPhoto(file)` replaces the first card image.

## Non-goals

- No remote photo storage or account system.
- No exact hand-pose pose estimation beyond MediaPipe landmarks.
- No change to the existing spread persistence or camera permission flow.
