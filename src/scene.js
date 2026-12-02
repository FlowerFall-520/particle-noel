(function () {
  "use strict";

  const TAU = Math.PI * 2;
  const GOLD = 0xffc45c;
  const GOLD_HOT = 0xffe8a8;
  const RUBY = 0xff4f61;
  const WARM_WHITE = 0xfff2ce;
  const PINE = 0x1e6a54;

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const smoothstep = (edge0, edge1, value) => {
    const x = clamp((value - edge0) / (edge1 - edge0), 0, 1);
    return x * x * (3 - 2 * x);
  };
  const random = (min, max) => min + Math.random() * (max - min);
  const choose = (values) => values[(Math.random() * values.length) | 0];

  function colorValue(hex, multiplier = 1) {
    const color = new THREE.Color(hex);
    color.multiplyScalar(multiplier);
    return color;
  }

  function makeStarVertices(outer = 1, inner = 0.43) {
    const vertices = [];
    for (let i = 0; i < 10; i += 1) {
      const radius = i % 2 === 0 ? outer : inner;
      const angle = -Math.PI / 2 + (i * Math.PI) / 5;
      vertices.push({ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius });
    }
    return vertices;
  }

  function sampleStarTriangle(vertices) {
    const center = { x: 0, y: 0 };
    const index = (Math.random() * vertices.length) | 0;
    const next = vertices[(index + 1) % vertices.length];
    let u = Math.random();
    let v = Math.random();
    if (u + v > 1) {
      u = 1 - u;
      v = 1 - v;
    }
    return {
      x: center.x + u * (vertices[index].x - center.x) + v * (next.x - center.x),
      y: center.y + u * (vertices[index].y - center.y) + v * (next.y - center.y),
    };
  }

  function buildGeometry(parts, seedOffset = 0) {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(parts.length * 3);
    const colors = new Float32Array(parts.length * 3);
    const sizes = new Float32Array(parts.length);
    const seeds = new Float32Array(parts.length);

    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i];
      positions[i * 3] = part.x;
      positions[i * 3 + 1] = part.y;
      positions[i * 3 + 2] = part.z;
      colors[i * 3] = part.color.r;
      colors[i * 3 + 1] = part.color.g;
      colors[i * 3 + 2] = part.color.b;
      sizes[i] = part.size;
      seeds[i] = (part.seed ?? Math.random() * TAU) + seedOffset;
    }

    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
    geometry.computeBoundingSphere();
    return geometry;
  }

  function makeFlareTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const context = canvas.getContext("2d");
    const center = canvas.width / 2;

    context.translate(center, center);
    context.globalCompositeOperation = "lighter";

    const haze = context.createRadialGradient(0, 0, 0, 0, 0, center);
    haze.addColorStop(0, "rgba(255, 253, 233, 1)");
    haze.addColorStop(0.035, "rgba(255, 233, 164, .98)");
    haze.addColorStop(0.12, "rgba(255, 192, 76, .46)");
    haze.addColorStop(0.36, "rgba(255, 159, 44, .1)");
    haze.addColorStop(1, "rgba(255, 150, 24, 0)");
    context.fillStyle = haze;
    context.fillRect(-center, -center, canvas.width, canvas.height);

    for (let i = 0; i < 18; i += 1) {
      const angle = (i / 18) * TAU + random(-0.08, 0.08);
      const length = i % 3 === 0 ? random(210, 250) : random(78, 155);
      const width = i % 3 === 0 ? 2.8 : 1.2;
      context.save();
      context.rotate(angle);
      const ray = context.createLinearGradient(0, 0, length, 0);
      ray.addColorStop(0, "rgba(255, 245, 195, .88)");
      ray.addColorStop(0.16, "rgba(255, 209, 103, .38)");
      ray.addColorStop(1, "rgba(255, 167, 44, 0)");
      context.fillStyle = ray;
      context.beginPath();
      context.moveTo(8, 0);
      context.lineTo(length, -width);
      context.lineTo(length, width);
      context.closePath();
      context.fill();
      context.restore();
    }

    context.save();
    context.globalAlpha = 0.82;
    context.fillStyle = "#fff8d6";
    context.beginPath();
    context.moveTo(0, -9);
    context.lineTo(205, 0);
    context.lineTo(0, 9);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(0, 9);
    context.lineTo(-205, 0);
    context.lineTo(0, -9);
    context.closePath();
    context.fill();
    context.restore();

    const texture = new THREE.CanvasTexture(canvas);
    texture.encoding = THREE.sRGBEncoding;
    return texture;
  }

  const GIFT_COUNT = { desktop: 16, mobile: 16 };
  const CARD_PALETTES = [
    ["#17263a", "#7a2638", "#d9aa55"],
    ["#1d3535", "#2f6d5a", "#e5c27a"],
    ["#2e1c31", "#8d344d", "#f0bd64"],
    ["#172b45", "#445f86", "#efce8a"],
  ];

  function roundedRect(context, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + width, y, x + width, y + height, r);
    context.arcTo(x + width, y + height, x, y + height, r);
    context.arcTo(x, y + height, x, y, r);
    context.arcTo(x, y, x + width, y, r);
    context.closePath();
  }

  function drawImageCover(context, image, x, y, width, height) {
    const sourceRatio = image.naturalWidth / image.naturalHeight;
    const targetRatio = width / height;
    let sourceWidth = image.naturalWidth;
    let sourceHeight = image.naturalHeight;
    let sourceX = 0;
    let sourceY = 0;

    if (sourceRatio > targetRatio) {
      sourceWidth = image.naturalHeight * targetRatio;
      sourceX = (image.naturalWidth - sourceWidth) / 2;
    } else {
      sourceHeight = image.naturalWidth / targetRatio;
      sourceY = (image.naturalHeight - sourceHeight) / 2;
    }

    context.drawImage(
      image,
      sourceX,
      sourceY,
      sourceWidth,
      sourceHeight,
      x,
      y,
      width,
      height
    );
  }

  function createPhotoCardTexture(index, image = null) {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 384;
    const context = canvas.getContext("2d");
    const palette = CARD_PALETTES[index % CARD_PALETTES.length];

    const mat = context.createLinearGradient(0, 0, 512, 384);
    mat.addColorStop(0, palette[0]);
    mat.addColorStop(0.58, palette[1]);
    mat.addColorStop(1, "#090c13");
    context.fillStyle = mat;
    roundedRect(context, 0, 0, 512, 384, 24);
    context.fill();

    context.strokeStyle = "rgba(255, 225, 153, .9)";
    context.lineWidth = 8;
    roundedRect(context, 8, 8, 496, 368, 19);
    context.stroke();

    const photoRect = { x: 34, y: 34, width: 444, height: 276 };
    roundedRect(context, photoRect.x, photoRect.y, photoRect.width, photoRect.height, 10);
    context.save();
    context.clip();

    if (image) {
      drawImageCover(
        context,
        image,
        photoRect.x,
        photoRect.y,
        photoRect.width,
        photoRect.height
      );
      const wash = context.createLinearGradient(
        photoRect.x,
        photoRect.y,
        photoRect.x,
        photoRect.y + photoRect.height
      );
      wash.addColorStop(0, "rgba(7, 10, 17, .05)");
      wash.addColorStop(1, "rgba(7, 10, 17, .28)");
      context.fillStyle = wash;
      context.fillRect(
        photoRect.x,
        photoRect.y,
        photoRect.width,
        photoRect.height
      );
    } else {
      const sky = context.createLinearGradient(
        photoRect.x,
        photoRect.y,
        photoRect.x,
        photoRect.y + photoRect.height
      );
      sky.addColorStop(0, palette[0]);
      sky.addColorStop(0.62, palette[1]);
      sky.addColorStop(1, "#0a1019");
      context.fillStyle = sky;
      context.fillRect(
        photoRect.x,
        photoRect.y,
        photoRect.width,
        photoRect.height
      );

      const glow = context.createRadialGradient(330, 118, 4, 330, 118, 130);
      glow.addColorStop(0, "rgba(255, 232, 166, .95)");
      glow.addColorStop(0.2, "rgba(255, 190, 80, .42)");
      glow.addColorStop(1, "rgba(255, 170, 50, 0)");
      context.fillStyle = glow;
      context.fillRect(photoRect.x, photoRect.y, photoRect.width, photoRect.height);

      context.fillStyle = "rgba(255, 248, 220, .8)";
      for (let i = 0; i < 46; i += 1) {
        const x = photoRect.x + ((i * 83 + index * 37) % photoRect.width);
        const y = photoRect.y + ((i * 47 + index * 53) % photoRect.height);
        const size = i % 7 === 0 ? 3 : 1.5;
        context.beginPath();
        context.arc(x, y, size, 0, TAU);
        context.fill();
      }

      context.fillStyle = "rgba(12, 23, 36, .78)";
      context.beginPath();
      context.moveTo(photoRect.x, photoRect.y + 250);
      context.lineTo(photoRect.x + 120, photoRect.y + 132);
      context.lineTo(photoRect.x + 210, photoRect.y + 218);
      context.lineTo(photoRect.x + 318, photoRect.y + 102);
      context.lineTo(photoRect.x + photoRect.width, photoRect.y + 228);
      context.lineTo(photoRect.x + photoRect.width, photoRect.y + photoRect.height);
      context.lineTo(photoRect.x, photoRect.y + photoRect.height);
      context.closePath();
      context.fill();

      context.strokeStyle = "rgba(255, 229, 161, .66)";
      context.lineWidth = 2;
      context.beginPath();
      context.arc(photoRect.x + 96, photoRect.y + 86, 27, 0, TAU);
      context.stroke();
      for (let ray = 0; ray < 8; ray += 1) {
        const angle = (ray / 8) * TAU;
        context.beginPath();
        context.moveTo(
          photoRect.x + 96 + Math.cos(angle) * 34,
          photoRect.y + 86 + Math.sin(angle) * 34
        );
        context.lineTo(
          photoRect.x + 96 + Math.cos(angle) * 47,
          photoRect.y + 86 + Math.sin(angle) * 47
        );
        context.stroke();
      }
    }
    context.restore();

    context.fillStyle = "#fff2cd";
    context.font = "600 18px Georgia, serif";
    context.textAlign = "left";
    context.fillText(image ? "MY WINTER MEMORY" : `WINTER MEMORY ${String(index + 1).padStart(2, "0")}`, 38, 350);

    context.fillStyle = "rgba(255, 232, 174, .72)";
    context.font = "11px sans-serif";
    context.textAlign = "right";
    context.fillText(image ? "LOCAL PHOTO" : "PARTICLE NOËL", 474, 350);

    const texture = new THREE.CanvasTexture(canvas);
    texture.encoding = THREE.sRGBEncoding;
    texture.anisotropy = 4;
    return texture;
  }

  class ParticleTreeScene {
    constructor(container, options = {}) {
      if (!window.THREE) {
        throw new Error("Three.js 未加载");
      }

      this.container = container;
      this.isMobile = matchMedia("(max-width: 820px)").matches;
      this.reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
      this.clock = new THREE.Clock();
      this.world = new THREE.Group();
      this.treeGroup = new THREE.Group();
      this.handTarget = 0;
      this.hand = 0;
      this.spread = 0;
      this.spreadTarget = 0;
      this.spreadVelocity = 0;
      this.time = 0;
      this.quality = options.quality || (this.isMobile ? "mobile" : "desktop");
      this.giftCount = this.isMobile ? GIFT_COUNT.mobile : GIFT_COUNT.desktop;
      this.photoCards = [];
      this.selectedPhoto = null;
      this.customPhotoLoaded = false;
      this.handSteer = {
        target: { x: 0, y: 0, angle: 0, speed: 0 },
        current: { x: 0, y: 0, angle: 0, speed: 0 },
        yaw: 0,
        tilt: 0,
      };
      this.raycaster = new THREE.Raycaster();
      this.rayPoint = new THREE.Vector2();
      this.cameraDirection = new THREE.Vector3();
      this.cameraRight = new THREE.Vector3();
      this.cameraUp = new THREE.Vector3();
      this.cardTarget = new THREE.Vector3();

      this.sharedUniforms = {
        time: { value: 0 },
        burst: { value: 0 },
        hand: { value: 0 },
        pixelRatio: { value: Math.min(devicePixelRatio, this.isMobile ? 1.45 : 1.8) },
      };

      this.initRenderer();
      this.initScene();
      this.buildScene();
      this.bindEvents();
      this.animate();

      requestAnimationFrame(() => {
        document.getElementById("intro")?.classList.add("is-hidden");
      });
    }

    initRenderer() {
      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
      this.renderer.setPixelRatio(this.sharedUniforms.pixelRatio.value);
      this.renderer.setSize(innerWidth, innerHeight);
      this.renderer.outputEncoding = THREE.sRGBEncoding;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;
      this.renderer.setClearColor(0x020409, 1);
      this.container.appendChild(this.renderer.domElement);
    }

    initScene() {
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x020409);
      this.scene.fog = new THREE.FogExp2(0x020409, 0.0065);

      this.camera = new THREE.PerspectiveCamera(
        39,
        innerWidth / innerHeight,
        0.1,
        260
      );
      const portrait = innerWidth / innerHeight < 0.86;
      this.camera.position.set(0, portrait ? 9.9 : 10.1, portrait ? 59 : 43);

      this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
      this.controls.target.set(0, 9.75, 0);
      this.controls.enableDamping = true;
      this.controls.dampingFactor = 0.055;
      this.controls.enablePan = false;
      this.controls.minDistance = 14;
      this.controls.maxDistance = 67;
      this.controls.minPolarAngle = 0.25;
      this.controls.maxPolarAngle = Math.PI * 0.61;
      this.controls.rotateSpeed = 0.52;
      this.controls.zoomSpeed = 0.72;
      this.controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
      this.controls.mouseButtons.MIDDLE = THREE.MOUSE.ROTATE;
      this.controls.mouseButtons.RIGHT = null;
      this.controls.touches.ONE = THREE.TOUCH.ROTATE;
      this.controls.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;
      this.controls.update();

      this.scene.add(this.world);
      this.world.add(this.treeGroup);

      if (
        THREE.EffectComposer &&
        THREE.RenderPass &&
        THREE.UnrealBloomPass
      ) {
        this.composer = new THREE.EffectComposer(this.renderer);
        this.composer.setSize(innerWidth, innerHeight);
        this.composer.addPass(new THREE.RenderPass(this.scene, this.camera));
        this.bloomPass = new THREE.UnrealBloomPass(
          new THREE.Vector2(innerWidth, innerHeight),
          this.isMobile ? 0.82 : 0.94,
          0.66,
          0.28
        );
        this.bloomBaseStrength = this.bloomPass.strength;
        this.composer.addPass(this.bloomPass);
      }
    }

    particleMaterial(variant = "tree") {
      const spreadTransform =
        variant === "background"
          ? `
            float seedAmount = fract(aSeed / 6.2831853);
            vec3 outward = normalize(p + vec3(0.0001, 0.012, 0.0001));
            p += outward * uBurst * (4.0 + seedAmount * 5.0);
          `
          : `
            float seedAmount = fract(aSeed / 6.2831853);
            float seedHeight = fract(aSeed * 1.618034);
            float targetRadius =
              9.0 + pow(fract(seedAmount * 13.7), 0.72) * 26.0;
            float arm = floor(seedHeight * 4.0);
            float armAngle =
              arm * 1.5707963 +
              targetRadius * 0.15 +
              uTime * 0.045;
            float armJitter = (fract(seedAmount * 17.31) - 0.5) * 0.72;
            float spiralAngle =
              armAngle +
              armJitter +
              uBurst * (0.28 + seedHeight * 0.42) +
              sin(uTime * 0.09 + seedHeight * 12.0) * 0.12;
            vec3 galaxyTarget = vec3(
              cos(spiralAngle) * targetRadius,
              8.0 +
                sin(armAngle * 1.3) * 2.4 +
                (fract(aSeed * 3.173) - 0.5) * 8.0 +
                targetRadius * 0.08,
              sin(spiralAngle) * targetRadius
            );
            p = mix(p, galaxyTarget, uBurst);
          `;
      const spreadColor =
        variant === "background"
          ? `
            vec3 accentColor = aColor * (1.0 + uBurst * 0.7);
          `
          : `
            float seedTint = fract(aSeed * 1.618034);
            vec3 accent =
              seedTint > 0.8
                ? vec3(0.18, 1.28, 0.86)
                : seedTint > 0.56
                  ? vec3(1.75, 0.26, 0.36)
                  : vec3(1.85, 0.76, 0.16);
            vec3 accentColor =
              mix(aColor, accent, uBurst * (0.62 + seedAmount * 0.24));
          `;
      const uniforms = {
        uTime: this.sharedUniforms.time,
        uBurst: this.sharedUniforms.burst,
        uHand: this.sharedUniforms.hand,
        uPixelRatio: this.sharedUniforms.pixelRatio,
        uOpacity: { value: 1 },
      };

      return new THREE.ShaderMaterial({
        uniforms,
        vertexShader: `
          uniform float uTime;
          uniform float uBurst;
          uniform float uHand;
          uniform float uPixelRatio;
          attribute vec3 aColor;
          attribute float aSize;
          attribute float aSeed;
          varying vec3 vColor;
          varying float vTwinkle;
          varying float vDepth;

          void main() {
            vec3 p = position;
            float swirl = sin(uTime * 0.52 + aSeed * 5.4);
            p.x += swirl * 0.025 * ${variant === "background" ? "1.0" : "0.32"};
            p.z += cos(uTime * 0.44 + aSeed * 4.7) * 0.025;

            ${spreadTransform}

            vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mvPosition;

            float twinkle = 0.7 + 0.3 * sin(uTime * (1.2 + fract(aSeed) * 2.2) + aSeed * 9.0);
            float handGlow = 1.0 + uHand * 0.18;
            float perspective = 52.0 / max(6.0, -mvPosition.z);
            gl_PointSize = clamp(
              aSize * uPixelRatio * perspective * handGlow *
                (1.0 + uBurst * ${variant === "background" ? "0.35" : "0.62"}),
              0.85,
              22.0
            );

            ${spreadColor}
            vColor = accentColor * (1.0 + uBurst * 0.78);
            vTwinkle = twinkle;
            vDepth = clamp((-mvPosition.z - 10.0) / 60.0, 0.0, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uOpacity;
          varying vec3 vColor;
          varying float vTwinkle;
          varying float vDepth;

          void main() {
            vec2 uv = gl_PointCoord - vec2(0.5);
            float distanceToCenter = length(uv);
            if (distanceToCenter > 0.5) discard;

            float core = exp(-distanceToCenter * distanceToCenter * 36.0);
            float halo = pow(max(0.0, 1.0 - distanceToCenter * 2.0), 2.8);
            float fogFade = 1.0 - vDepth * 0.46;
            float alpha = (core * 0.72 + halo * 0.24) * vTwinkle * fogFade * uOpacity;
            vec3 light = vColor * (0.78 + core * 1.05);
            gl_FragColor = vec4(light, alpha);
          }
        `,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        depthTest: true,
        toneMapped: true,
      });
    }

    spiralMaterial() {
      return new THREE.ShaderMaterial({
        uniforms: {
          uTime: this.sharedUniforms.time,
          uBurst: this.sharedUniforms.burst,
          uHand: this.sharedUniforms.hand,
          uPixelRatio: this.sharedUniforms.pixelRatio,
        },
        vertexShader: `
          uniform float uTime;
          uniform float uBurst;
          uniform float uHand;
          uniform float uPixelRatio;
          attribute vec3 aColor;
          attribute float aSize;
          attribute float aSeed;
          attribute float aProgress;
          attribute float aSpeed;
          attribute float aStrand;
          varying vec3 vColor;
          varying float vPulse;

          void main() {
            float progress = fract(aProgress + uTime * aSpeed);
            float radius = 8.65 * (1.0 - progress) + 0.25;
            float angle = aStrand * 0.965 + progress * 15.2 + sin(progress * 34.0) * 0.035;
            float layer = floor(progress * 12.0);
            vec3 p = vec3(
              cos(angle) * radius,
              1.55 + progress * 17.5 + sin(aSeed * 12.0) * 0.05,
              sin(angle) * radius
            );

            p.xz *= 1.0 + uHand * 0.018;
            float seedHeight = fract(aSeed * 1.618034);
            float targetRadius = 13.0 + fract(seedHeight * 11.3) * 21.0;
            float galaxyAngle =
              angle +
              uBurst * (0.5 + seedHeight * 0.65) +
              sin(uTime * 0.12 + seedHeight * 14.0) * 0.16;
            vec3 galaxyTarget = vec3(
              cos(galaxyAngle) * targetRadius,
              -2.0 + seedHeight * 34.0,
              sin(galaxyAngle) * targetRadius
            );
            p = mix(p, galaxyTarget, uBurst);

            vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mvPosition;
            float pulse = 0.6 + 0.4 * sin(uTime * 3.0 + progress * 62.0 + layer);
            gl_PointSize = clamp(
              aSize * uPixelRatio * (56.0 / max(6.0, -mvPosition.z)) *
              (1.0 + uBurst * 0.62),
              1.0,
              18.0
            );
            vColor = aColor * (1.0 + uBurst * 0.9);
            vPulse = pulse;
          }
        `,
        fragmentShader: `
          varying vec3 vColor;
          varying float vPulse;

          void main() {
            vec2 uv = gl_PointCoord - 0.5;
            float d = length(uv);
            if (d > 0.5) discard;
            float core = exp(-d * d * 28.0);
            float halo = pow(max(0.0, 1.0 - d * 2.0), 2.2);
            gl_FragColor = vec4(
              vColor * (1.0 + core * 1.6),
              (core * 0.92 + halo * 0.5) * vPulse
            );
          }
        `,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        depthTest: true,
      });
    }

    addParticleCloud(parts, material, parent = this.treeGroup) {
      if (!parts.length) return null;
      const geometry = buildGeometry(parts);
      const cloud = new THREE.Points(geometry, material);
      cloud.frustumCulled = true;
      parent.add(cloud);
      return cloud;
    }

    buildScene() {
      this.buildDistantGalaxy();
      this.buildTreeFoliage();
      this.buildTrunkAndGround();
      this.buildSpiralLights();
      this.buildOrnaments();
      this.buildGiftOrnaments();
      this.buildPhotoCards();
      this.buildOrbitRibbons();
      this.buildTopStar();
      this.buildSnow();
      this.buildGiftBoxes();
    }

    buildDistantGalaxy() {
      const count = this.isMobile ? 5200 : 9000;
      const parts = [];
      for (let i = 0; i < count; i += 1) {
        const radius = random(13, 72);
        const angle = random(0, TAU);
        const flatness = random(0.12, 0.92);
        const y = random(-12, 28) * flatness;
        const warm = Math.random() > 0.72;
        parts.push({
          x: Math.cos(angle) * radius * random(0.86, 1.18),
          y,
          z: Math.sin(angle) * radius,
          color: colorValue(warm ? choose([GOLD, 0xbb7c3a, WARM_WHITE]) : choose([0x7eb8ac, 0x456f74, 0xa7c5bf]), random(0.2, 0.64)),
          size: random(0.35, 1.25),
          seed: random(0, TAU),
        });
      }
      const material = this.particleMaterial("background");
      this.addParticleCloud(parts, material, this.world);
    }

    buildTreeFoliage() {
      const count = this.isMobile ? 25000 : 43000;
      const parts = [];
      const palette = [
        { color: 0x0d332b, weight: 0.42 },
        { color: 0x164c3b, weight: 0.32 },
        { color: 0x226b50, weight: 0.18 },
        { color: 0x5f6c35, weight: 0.05 },
        { color: GOLD, weight: 0.03 },
      ];

      for (let i = 0; i < count; i += 1) {
        const t = Math.pow(Math.random(), 0.86);
        const y = 0.8 + t * 17.8 + random(-0.38, 0.38);
        const tierFade = 0.87 + Math.abs(Math.sin(t * Math.PI * 8.2)) * 0.13;
        const surfaceBias = Math.random() < 0.76;
        const radial = surfaceBias
          ? random(0.84, 1)
          : Math.sqrt(Math.random());
        const maxRadius = (1 - t) * 8.55 * tierFade;
        const radius = radial * maxRadius;
        const angle = random(0, TAU);
        const branchGlow = surfaceBias ? 0.62 : 0.4;
        let roll = Math.random();
        let selected = palette[0];
        for (const item of palette) {
          roll -= item.weight;
          if (roll <= 0) {
            selected = item;
            break;
          }
        }
        const color = colorValue(selected.color, random(0.36, Math.min(0.88, branchGlow + 0.28)));
        parts.push({
          x: Math.cos(angle) * radius,
          y,
          z: Math.sin(angle) * radius,
          color,
          size: random(0.48, selected.color === GOLD ? 2.2 : 1.45),
          seed: random(0, TAU),
        });
      }

      this.addParticleCloud(parts, this.particleMaterial("tree"));

      const edgeCount = this.isMobile ? 3800 : 6500;
      const edgeParts = [];
      for (let i = 0; i < edgeCount; i += 1) {
        const t = Math.random();
        const y = 1 + t * 17.3;
        const angle = random(0, TAU) + Math.sin(t * 27.0) * 0.08;
        const radius = (1 - t) * 8.48 * (0.92 + Math.random() * 0.12);
        edgeParts.push({
          x: Math.cos(angle) * radius,
          y,
          z: Math.sin(angle) * radius,
          color: colorValue(Math.random() > 0.84 ? GOLD : 0x2d7658, random(0.36, 0.9)),
          size: random(0.5, 1.65),
          seed: random(0, TAU),
        });
      }
      this.addParticleCloud(edgeParts, this.particleMaterial("tree"));
    }

    buildTrunkAndGround() {
      const trunk = [];
      const trunkCount = this.isMobile ? 900 : 1500;
      for (let i = 0; i < trunkCount; i += 1) {
        const angle = random(0, TAU);
        const radius = random(0.34, 0.72);
        trunk.push({
          x: Math.cos(angle) * radius,
          y: random(-0.2, 4.2),
          z: Math.sin(angle) * radius,
          color: colorValue(choose([0x6d3e20, 0x9b672b, GOLD]), random(0.22, 0.56)),
          size: random(0.55, 1.55),
          seed: random(0, TAU),
        });
      }
      this.addParticleCloud(trunk, this.particleMaterial("tree"));

      const floor = [];
      const floorCount = this.isMobile ? 2600 : 5000;
      for (let i = 0; i < floorCount; i += 1) {
        const radius = random(2, 20);
        const ring = Math.sin(radius * 2.2) > 0.3;
        const angle = random(0, TAU);
        floor.push({
          x: Math.cos(angle) * radius,
          y: random(-0.18, 0.15),
          z: Math.sin(angle) * radius,
          color: colorValue(ring ? choose([GOLD, WARM_WHITE]) : 0x587157, random(0.12, ring ? 0.54 : 0.2)),
          size: random(0.35, ring ? 1.5 : 0.8),
          seed: random(0, TAU),
        });
      }
      this.addParticleCloud(floor, this.particleMaterial("tree"));
    }

    buildSpiralLights() {
      const count = this.isMobile ? 4800 : 7600;
      const parts = [];
      for (let i = 0; i < count; i += 1) {
        const strand = (i % 9) + random(-0.16, 0.16);
        const warmShift = Math.random();
        const color = colorValue(
          warmShift > 0.91 ? RUBY : choose([GOLD, GOLD_HOT, 0xffb749, WARM_WHITE]),
          random(0.7, 1.35)
        );
        parts.push({
          x: 0,
          y: 0,
          z: 0,
          color,
          size: random(1.1, warmShift > 0.91 ? 4.9 : 3.8),
          seed: random(0, TAU),
        });
      }

      const geometry = new THREE.BufferGeometry();
      const positions = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const sizes = new Float32Array(count);
      const seeds = new Float32Array(count);
      const progresses = new Float32Array(count);
      const speeds = new Float32Array(count);
      const strands = new Float32Array(count);

      parts.forEach((part, i) => {
        colors[i * 3] = part.color.r;
        colors[i * 3 + 1] = part.color.g;
        colors[i * 3 + 2] = part.color.b;
        sizes[i] = part.size;
        seeds[i] = part.seed;
        progresses[i] = Math.random();
        speeds[i] = random(0.008, 0.019);
        strands[i] = (i % 9) / 9 * TAU + random(-0.15, 0.15);
      });

      geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
      geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
      geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
      geometry.setAttribute("aProgress", new THREE.BufferAttribute(progresses, 1));
      geometry.setAttribute("aSpeed", new THREE.BufferAttribute(speeds, 1));
      geometry.setAttribute("aStrand", new THREE.BufferAttribute(strands, 1));
      geometry.computeBoundingSphere();

      this.spiralLights = new THREE.Points(geometry, this.spiralMaterial());
      this.spiralLights.frustumCulled = false;
      this.treeGroup.add(this.spiralLights);
    }

    addHeart(center, tangent, up, normal, scale, color) {
      const parts = [];
      const count = this.isMobile ? 260 : 430;
      for (let i = 0; i < count; i += 1) {
        const angle = random(0, TAU);
        const fill = 0.28 + Math.pow(Math.random(), 0.32) * 0.72;
        const rawX = 16 * Math.pow(Math.sin(angle), 3);
        const rawY =
          13 * Math.cos(angle) -
          5 * Math.cos(angle * 2) -
          2 * Math.cos(angle * 3) -
          Math.cos(angle * 4);
        const localX = rawX * 0.065 * scale * fill;
        const localY = rawY * 0.065 * scale * fill - 0.02;
        const localZ = random(-0.13, 0.13) * scale;
        const colorValueAtPoint = colorValue(
          Math.random() > 0.86 ? GOLD_HOT : color,
          random(0.48, 1.18)
        );
        parts.push({
          x: center.x + tangent.x * localX + up.x * localY + normal.x * localZ,
          y: center.y + tangent.y * localX + up.y * localY + normal.y * localZ,
          z: center.z + tangent.z * localX + up.z * localY + normal.z * localZ,
          color: colorValueAtPoint,
          size: random(1.8, 3.6),
          seed: random(0, TAU),
        });
      }
      this.addParticleCloud(parts, this.particleMaterial("ornament"));
    }

    addShapeStar(center, tangent, up, normal, scale, color) {
      const parts = [];
      const vertices = makeStarVertices(1, 0.43);
      const count = this.isMobile ? 250 : 410;
      for (let i = 0; i < count; i += 1) {
        const point = sampleStarTriangle(vertices);
        const localX = point.x * scale;
        const localY = point.y * scale;
        const localZ = random(-0.07, 0.07) * scale;
        parts.push({
          x: center.x + tangent.x * localX + up.x * localY + normal.x * localZ,
          y: center.y + tangent.y * localX + up.y * localY + normal.y * localZ,
          z: center.z + tangent.z * localX + up.z * localY + normal.z * localZ,
          color: colorValue(Math.random() > 0.82 ? WARM_WHITE : color, random(0.65, 1.35)),
          size: random(2.0, 4.2),
          seed: random(0, TAU),
        });
      }
      this.addParticleCloud(parts, this.particleMaterial("ornament"));
    }

    addBauble(center, tangent, up, normal, radius, color) {
      const parts = [];
      const count = this.isMobile ? 150 : 240;
      for (let i = 0; i < count; i += 1) {
        const theta = random(0, TAU);
        const phi = Math.acos(random(-1, 1));
        const shell = random(0.74, 1);
        const sx = Math.sin(phi) * Math.cos(theta) * radius * shell;
        const sy = Math.cos(phi) * radius * shell;
        const sz = Math.sin(phi) * Math.sin(theta) * radius * shell;
        parts.push({
          x: center.x + tangent.x * sx + up.x * sy + normal.x * sz,
          y: center.y + tangent.y * sx + up.y * sy + normal.y * sz,
          z: center.z + tangent.z * sx + up.z * sy + normal.z * sz,
          color: colorValue(Math.random() > 0.82 ? GOLD : color, random(0.4, 0.98)),
          size: random(1.45, 2.9),
          seed: random(0, TAU),
        });
      }
      this.addParticleCloud(parts, this.particleMaterial("ornament"));
    }

    buildOrnaments() {
      const ornamentCount = this.isMobile ? 22 : 34;
      for (let i = 0; i < ornamentCount; i += 1) {
        const t = 0.09 + Math.pow((i + 1) / (ornamentCount + 1), 0.88) * 0.79;
        const y = 1.15 + t * 17.2;
        const angle = i * 2.399963 + Math.sin(i * 1.7) * 0.34;
        const radius = (1 - t) * 8.25 + 0.22;
        const normal = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
        const tangent = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle));
        const up = new THREE.Vector3(0, 1, 0);
        const center = normal.clone().multiplyScalar(radius);
        center.y = y;

        const type = i % 5;
        if (type === 0 || type === 3) {
          this.addHeart(
            center,
            tangent,
            up,
            normal,
            random(1.18, 1.55),
            choose([RUBY, 0xff7a76, 0xc72a43])
          );
        } else if (type === 1) {
          this.addShapeStar(
            center,
            tangent,
            up,
            normal,
            random(1.02, 1.34),
            choose([GOLD, GOLD_HOT, 0xffa73d])
          );
        } else if (type === 2) {
          this.addBauble(
            center,
            tangent,
            up,
            normal,
            random(0.62, 0.88),
            choose([0xb4313f, 0x2c8c6e, 0xe9b34d, 0xd5d0ad])
          );
        } else {
          this.addBauble(
            center,
            tangent,
            up,
            normal,
            random(0.52, 0.8),
            choose([0x8f2939, 0xdbc184, 0x2e6f5e])
          );
        }
      }
    }

    buildGiftOrnaments() {
      const parts = [];
      const bodyColors = [0xa92c3b, 0x276b58, 0xd09a43, 0x7b2948];

      for (let i = 0; i < this.giftCount; i += 1) {
        const t = 0.16 + Math.pow((i + 1) / (this.giftCount + 1), 0.88) * 0.68;
        const y = 1.3 + t * 17.1;
        const angle = i * 2.399963 + Math.sin(i * 1.9) * 0.24;
        const radius = (1 - t) * 8.15 + 0.48;
        const normal = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
        const tangent = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle));
        const up = new THREE.Vector3(0, 1, 0);
        const center = normal.clone().multiplyScalar(radius);
        center.y = y;
        const bodyColor = bodyColors[i % bodyColors.length];
        const pointCount = this.isMobile ? 46 : 74;
        const width = random(0.72, 1.04);
        const height = random(0.58, 0.82);
        const depth = random(0.55, 0.78);

        for (let point = 0; point < pointCount; point += 1) {
          let localX = random(-width / 2, width / 2);
          let localY = random(-height / 2, height / 2);
          let localZ = random(-depth / 2, depth / 2);
          const face = (Math.random() * 6) | 0;

          if (face === 0) localY = height / 2;
          if (face === 1) localY = -height / 2;
          if (face === 2) localX = width / 2;
          if (face === 3) localX = -width / 2;
          if (face === 4) localZ = depth / 2;
          if (face === 5) localZ = -depth / 2;

          const ribbon =
            Math.abs(localX) < 0.085 ||
            Math.abs(localY) < 0.07 ||
            (localY > height * 0.38 && Math.abs(localZ) < 0.11);
          const world = center
            .clone()
            .addScaledVector(tangent, localX)
            .addScaledVector(up, localY)
            .addScaledVector(normal, localZ);

          parts.push({
            x: world.x,
            y: world.y,
            z: world.z,
            color: colorValue(
              ribbon ? GOLD_HOT : choose([bodyColor, bodyColor, 0x163c34]),
              random(0.42, ribbon ? 1.2 : 0.92)
            ),
            size: random(0.62, ribbon ? 2.0 : 1.55),
            seed: random(0, TAU),
          });
        }
      }

      this.giftPoints = this.addParticleCloud(
        parts,
        this.particleMaterial("ornament"),
        this.treeGroup
      );
      this.giftPoints.material.transparent = true;
    }

    buildPhotoCards() {
      this.photoCardGroup = new THREE.Group();
      this.photoCardGroup.visible = false;
      this.scene.add(this.photoCardGroup);

      const geometry = new THREE.PlaneGeometry(2.55, 1.91);
      for (let i = 0; i < this.giftCount; i += 1) {
        const texture = createPhotoCardTexture(i);
        const material = new THREE.MeshBasicMaterial({
          map: texture,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
          toneMapped: false,
        });
        const card = new THREE.Mesh(geometry, material);
        card.visible = false;
        card.renderOrder = 20 + i;
        card.userData = {
          index: i,
          phase: random(0, TAU),
          speed: random(0.72, 1.18),
          radius: random(9.2, 12.8),
          lane: i % 3,
          heightOffset: random(-2.5, 2.5),
          spin: random(-0.13, 0.13),
          orbitJitter: random(0, TAU),
          currentScale: 0.01,
        };
        this.photoCardGroup.add(card);
        this.photoCards.push(card);
      }
    }

    buildOrbitRibbons() {
      const parts = [];
      const ribbonCount = this.isMobile ? 4 : 6;
      const perRibbon = this.isMobile ? 760 : 1250;
      for (let ribbon = 0; ribbon < ribbonCount; ribbon += 1) {
        const radius = 12.5 + ribbon * 2.9;
        const y = 3.4 + ribbon * 1.65;
        const tilt = random(-0.08, 0.08);
        const phase = random(0, TAU);
        for (let i = 0; i < perRibbon; i += 1) {
          const angle = phase + (i / perRibbon) * TAU * (1 + ribbon * 0.07);
          const wobble = random(-0.22, 0.22);
          parts.push({
            x: Math.cos(angle) * (radius + wobble),
            y: y + Math.sin(angle * 2 + ribbon) * 0.35 + tilt * Math.sin(angle),
            z: Math.sin(angle) * (radius + wobble),
            color: colorValue(
              ribbon % 2 === 0
                ? choose([GOLD, 0xe6a744, WARM_WHITE])
                : choose([0x9cc1b5, 0x537f7a, 0xd2ba79]),
              random(0.2, ribbon % 2 === 0 ? 0.82 : 0.42)
            ),
            size: random(0.25, ribbon % 2 === 0 ? 1.4 : 0.9),
            seed: random(0, TAU),
          });
        }
      }
      this.addParticleCloud(parts, this.particleMaterial("tree"), this.world);
    }

    buildTopStar() {
      this.topStarGroup = new THREE.Group();
      this.topStarGroup.position.set(0, 20.15, 0);
      this.scene.add(this.topStarGroup);

      const parts = [];
      const vertices = makeStarVertices(1, 0.43);
      const count = this.isMobile ? 1300 : 2100;
      for (let i = 0; i < count; i += 1) {
        const point = sampleStarTriangle(vertices);
        const layer = (i % 3) - 1;
        const scale = 2.15 * (0.92 + Math.random() * 0.16);
        parts.push({
          x: point.x * scale,
          y: point.y * scale,
          z: layer * 0.12 + random(-0.07, 0.07),
          color: colorValue(
            Math.random() > 0.7 ? WARM_WHITE : choose([GOLD_HOT, GOLD]),
            random(0.8, 1.55)
          ),
          size: random(1.0, 3.0),
          seed: random(0, TAU),
        });
      }

      this.topStarPoints = this.addParticleCloud(
        parts,
        this.particleMaterial("star"),
        this.topStarGroup
      );

      const flareTexture = makeFlareTexture();
      const flareMaterial = new THREE.SpriteMaterial({
        map: flareTexture,
        color: 0xffd477,
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
        toneMapped: false,
      });
      this.topFlare = new THREE.Sprite(flareMaterial);
      this.topFlare.scale.set(8.2, 8.2, 1);
      this.topStarGroup.add(this.topFlare);

      const auraMaterial = flareMaterial.clone();
      auraMaterial.color.setHex(0xffe8ae);
      auraMaterial.opacity = 0.3;
      this.topAura = new THREE.Sprite(auraMaterial);
      this.topAura.scale.set(18, 18, 1);
      this.topStarGroup.add(this.topAura);
    }

    buildSnow() {
      const count = this.isMobile ? 900 : 1700;
      const parts = [];
      for (let i = 0; i < count; i += 1) {
        const radius = random(9, 55);
        const angle = random(0, TAU);
        parts.push({
          x: Math.cos(angle) * radius,
          y: random(-3, 38),
          z: Math.sin(angle) * radius,
          color: colorValue(choose([WARM_WHITE, 0xd8e4e2, GOLD_HOT]), random(0.12, 0.52)),
          size: random(0.3, 1.2),
          seed: random(0, TAU),
        });
      }
      this.snow = this.addParticleCloud(parts, this.particleMaterial("snow"), this.scene);
      this.snow.userData.speed = 0.16;
    }

    buildGiftBoxes() {
      const specs = [
        { angle: -0.75, radius: 8.6, w: 2.2, h: 1.45, d: 1.7, color: 0xa92c3b },
        { angle: 0.25, radius: 9.6, w: 1.7, h: 1.2, d: 1.6, color: 0x276b58 },
        { angle: 1.3, radius: 8.8, w: 2.5, h: 1.6, d: 1.9, color: 0xd5a24b },
      ];

      for (const spec of specs) {
        const parts = [];
        const count = this.isMobile ? 500 : 780;
        const center = new THREE.Vector3(
          Math.cos(spec.angle) * spec.radius,
          spec.h / 2,
          Math.sin(spec.angle) * spec.radius
        );
        for (let i = 0; i < count; i += 1) {
          const face = (Math.random() * 6) | 0;
          let x = random(-spec.w / 2, spec.w / 2);
          let y = random(-spec.h / 2, spec.h / 2);
          let z = random(-spec.d / 2, spec.d / 2);
          if (face === 0) y = spec.h / 2;
          if (face === 1) y = -spec.h / 2;
          if (face === 2) x = spec.w / 2;
          if (face === 3) x = -spec.w / 2;
          if (face === 4) z = spec.d / 2;
          if (face === 5) z = -spec.d / 2;

          const ribbon =
            Math.abs(x) < 0.12 ||
            Math.abs(z) < 0.12 ||
            Math.abs(y - spec.h / 2) < 0.08;
          parts.push({
            x: center.x + x,
            y: center.y + y + 0.12,
            z: center.z + z,
            color: colorValue(ribbon ? GOLD : spec.color, random(0.36, 0.9)),
            size: random(0.55, 1.5),
            seed: random(0, TAU),
          });
        }
        this.addParticleCloud(parts, this.particleMaterial("ornament"), this.world);
      }
    }

    setHandSteer(steer) {
      const target = this.handSteer.target;
      if (!steer) {
        target.x = 0;
        target.y = 0;
        target.angle = 0;
        target.speed = 0;
        return;
      }

      target.x = clamp(Number(steer.x) || 0, -1, 1);
      target.y = clamp(Number(steer.y) || 0, -1, 1);
      target.angle = Number(steer.angle) || 0;
      target.speed = clamp(Number(steer.speed) || 0, 0, 4);
    }

    updateHandSteer(delta) {
      const { target, current } = this.handSteer;
      const positionEase = 1 - Math.exp(-delta * 3.2);
      const turnEase = 1 - Math.exp(-delta * 1.7);

      current.x += (target.x - current.x) * positionEase;
      current.y += (target.y - current.y) * positionEase;
      current.angle += (target.angle - current.angle) * positionEase;
      current.speed += (target.speed - current.speed) * positionEase;

      const yawTarget = current.x * 1.45 + current.speed * 0.08;
      const tiltTarget = -current.y * 0.38;
      this.handSteer.yaw += (yawTarget - this.handSteer.yaw) * turnEase;
      this.handSteer.tilt += (tiltTarget - this.handSteer.tilt) * turnEase;

      if (this.photoCardGroup) {
        this.photoCardGroup.rotation.y = this.handSteer.yaw;
        this.photoCardGroup.rotation.z = this.handSteer.tilt;
        this.photoCardGroup.position.y = current.y * 0.55;
      }
    }

    selectPhotoAtHand(rawX, rawY) {
      if (this.spread < 0.28 || !this.photoCards.length) return -1;

      this.rayPoint.set(-((Number(rawX) || 0.5) - 0.5) * 2, -((Number(rawY) || 0.5) - 0.5) * 2);
      this.raycaster.setFromCamera(this.rayPoint, this.camera);
      const hits = this.raycaster.intersectObjects(this.photoCards, false);
      let selected = hits[0]?.object || null;

      if (!selected) {
        let bestDistance = Infinity;
        for (const card of this.photoCards) {
          const projected = card.getWorldPosition(this.cardTarget).project(this.camera);
          const distance = Math.hypot(projected.x - this.rayPoint.x, projected.y - this.rayPoint.y);
          if (distance < bestDistance) {
            bestDistance = distance;
            selected = card;
          }
        }
      }

      if (!selected) return -1;
      this.selectedPhoto = selected;
      return selected.userData.index;
    }

    releasePhoto() {
      const previous = this.selectedPhoto;
      this.selectedPhoto = null;
      return previous ? previous.userData.index : -1;
    }

    setCustomPhoto(file) {
      const card = this.photoCards[0];
      if (!card || !file || !String(file.type || "").startsWith("image/")) {
        return Promise.resolve(false);
      }

      return new Promise((resolve) => {
        const image = new Image();
        const objectUrl = URL.createObjectURL(file);

        image.onload = () => {
          const texture = createPhotoCardTexture(0, image);
          const previousTexture = card.material.map;
          card.material.map = texture;
          card.material.needsUpdate = true;
          previousTexture?.dispose();
          card.userData.custom = true;
          this.customPhotoLoaded = true;
          URL.revokeObjectURL(objectUrl);
          resolve(true);
        };

        image.onerror = () => {
          URL.revokeObjectURL(objectUrl);
          resolve(false);
        };

        image.src = objectUrl;
      });
    }

    updatePhotoCards(delta) {
      const visibility = smoothstep(0.18, 0.74, this.spread);
      if (!this.photoCardGroup) return;

      this.photoCardGroup.visible = visibility > 0.012;
      if (!this.photoCardGroup.visible) return;

      const steer = this.handSteer.current;
      for (const card of this.photoCards) {
        const data = card.userData;
        const isSelected = this.selectedPhoto === card;

        if (isSelected) {
          this.camera.getWorldDirection(this.cameraDirection);
          this.cameraRight.setFromMatrixColumn(this.camera.matrixWorld, 0);
          this.cameraUp.setFromMatrixColumn(this.camera.matrixWorld, 1);
          this.cardTarget
            .copy(this.camera.position)
            .addScaledVector(this.cameraDirection, 11.6)
            .addScaledVector(this.cameraRight, 0.8)
            .addScaledVector(this.cameraUp, 0.15);
          this.photoCardGroup.worldToLocal(this.cardTarget);
        } else {
          const orbitTime = this.time * data.speed + this.handSteer.yaw * 0.7;
          const phase = data.phase + orbitTime;
          const radius =
            data.radius +
            Math.sin(this.time * 0.17 + data.orbitJitter) * 1.45 +
            steer.x * 0.7;
          const y =
            7.8 +
            data.lane * 2.35 +
            data.heightOffset * 0.38 +
            Math.sin(this.time * 0.24 + data.orbitJitter) * 1.15 +
            steer.y * 0.6;
          this.cardTarget.set(
            Math.cos(phase) * radius,
            y,
            Math.sin(phase) * radius
          );
        }

        const positionEase = 1 - Math.exp(-delta * (isSelected ? 5.2 : 2.7));
        card.position.lerp(this.cardTarget, positionEase);

        const targetScale = isSelected ? 2.2 : 0.9;
        const scaleEase = 1 - Math.exp(-delta * (isSelected ? 6.5 : 4.2));
        const nextScale = card.scale.x + (targetScale - card.scale.x) * scaleEase;
        card.scale.setScalar(nextScale);
        data.currentScale = nextScale;

        const targetOpacity = isSelected ? 1 : visibility * 0.94;
        card.material.opacity += (targetOpacity - card.material.opacity) * scaleEase;
        card.visible = card.material.opacity > 0.018;

        card.lookAt(this.camera.position);
        card.rotateZ(
          data.spin * this.time * (isSelected ? 0.35 : 1) +
            Math.sin(this.time * 0.37 + data.orbitJitter) * 0.045
        );
      }
    }

    setHand(value) {
      this.handTarget = clamp(value, 0, 1);
    }

    setModelLoading(active) {
      this.modelLoading = Boolean(active);
    }

    setCameraPerformance(active) {
      this.cameraPerformance = Boolean(active);
      const pixelRatio = Math.min(
        devicePixelRatio,
        this.cameraPerformance
          ? (this.isMobile ? 1.05 : 1.25)
          : (this.isMobile ? 1.45 : 1.8)
      );
      this.sharedUniforms.pixelRatio.value = pixelRatio;
      this.renderer.setPixelRatio(pixelRatio);
      this.renderer.setSize(innerWidth, innerHeight);
      this.composer?.setSize(innerWidth, innerHeight);
      if (this.bloomPass) {
        this.bloomPass.strength = this.cameraPerformance
          ? this.bloomBaseStrength * 0.82
          : this.bloomBaseStrength;
      }
    }

    setSpread(value) {
      this.spreadTarget = clamp(Number(value) || 0, 0, 1);
      if (this.spreadTarget < 0.1) this.releasePhoto();
    }

    triggerBurst() {
      this.setSpread(1);
    }

    bindEvents() {
      this.handleResize = () => {
        const pixelRatio = Math.min(devicePixelRatio, this.isMobile ? 1.45 : 1.8);
        this.sharedUniforms.pixelRatio.value = pixelRatio;
        this.renderer.setPixelRatio(pixelRatio);
        this.renderer.setSize(innerWidth, innerHeight);
        this.camera.aspect = innerWidth / innerHeight;
        this.camera.updateProjectionMatrix();
        this.composer?.setSize(innerWidth, innerHeight);
      };
      addEventListener("resize", this.handleResize);
    }

    animate = () => {
      requestAnimationFrame(this.animate);
      const delta = Math.min(this.clock.getDelta(), 0.05);
      this.time += delta;

      if (this.modelLoading) {
        this.controls.update();
        return;
      }

      const handEase = this.handTarget > this.hand ? 1.65 : 2.7;
      this.hand += (this.handTarget - this.hand) * Math.min(1, handEase * delta);

      const smoothTime = 0.72;
      const omega = 2 / smoothTime;
      const x = omega * delta;
      const reduction =
        1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
      const change = this.spread - this.spreadTarget;
      const temp = (this.spreadVelocity + omega * change) * delta;
      this.spreadVelocity =
        (this.spreadVelocity - omega * temp) * reduction;
      this.spread = this.spreadTarget + (change + temp) * reduction;
      if (Math.abs(this.spread - this.spreadTarget) < 0.0005) {
        this.spread = this.spreadTarget;
        this.spreadVelocity = 0;
      }

      this.updateHandSteer(delta);

      if (this.giftPoints) {
        const giftOpacity = 1 - smoothstep(0.08, 0.52, this.spread);
        this.giftPoints.material.uniforms.uOpacity.value = giftOpacity;
        this.giftPoints.visible = giftOpacity > 0.01;
      }

      this.sharedUniforms.time.value = this.time;
      this.sharedUniforms.hand.value = this.hand;
      this.sharedUniforms.burst.value = this.spread;
      if (this.bloomPass) {
        this.bloomPass.strength =
          this.bloomBaseStrength *
          (this.cameraPerformance ? 0.82 : 1) *
          (1 + this.spread * 0.34);
      }

      const baseRotation = this.reducedMotion ? 0.025 : 0.092;
      const steerInfluence = this.handSteer.current.x * 0.13 + this.handSteer.current.angle * 0.018;
      const rotationSpeed =
        baseRotation * (1 + this.hand * 3.4 + this.spread * 0.35) + steerInfluence;
      this.world.rotation.y -= delta * rotationSpeed;

      if (this.snow) {
        this.snow.rotation.y += delta * 0.008;
        this.snow.position.y -= delta * 0.16;
        if (this.snow.position.y < -1.2) this.snow.position.y = 1.2;
      }

      if (this.topStarGroup) {
        this.topStarGroup.quaternion.copy(this.camera.quaternion);
        const starSpeed = 0.1 + this.hand * 0.62 + this.handSteer.current.speed * 0.08;
        this.topStarPoints.rotation.z = Math.sin(this.time * starSpeed) * 0.075;
        const pulse = 1 + Math.sin(this.time * 1.7) * 0.025 + this.hand * 0.06 + this.spread * 0.11;
        this.topFlare.scale.setScalar(8.2 * pulse);
        this.topAura.scale.setScalar(18 * (1 + this.hand * 0.09) * pulse);
        this.topFlare.material.opacity = 0.9 + this.hand * 0.08;
      }

      this.updatePhotoCards(delta);

      this.controls.update();
      if (this.composer) this.composer.render();
      else this.renderer.render(this.scene, this.camera);
    };
  }

  window.ParticleTreeScene = ParticleTreeScene;
})();











