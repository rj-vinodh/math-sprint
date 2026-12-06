import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MathOperation } from '../../types/math';

export type MascotMood = 'idle' | 'focus' | 'celebrate' | 'encourage';

interface ThreeDinoMascotProps {
  mood: MascotMood;
  activeOps?: MathOperation[];
  className?: string;
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createSymbolTexture(symbol: string, bgHex: string, fgHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.beginPath();
  ctx.roundRect(8, 8, 112, 112, 24);
  ctx.fill();

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = fgHex;
  ctx.font = 'bold 70px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, 64, 68);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.35)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.14)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function ThreeDinoMascot({
  mood,
  activeOps = ['mul'],
  className = '',
}: ThreeDinoMascotProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const moodRef = useRef<MascotMood>(mood);
  const opsRef = useRef<MathOperation[]>(activeOps);
  const celebrateImpulseRef = useRef(0);

  useEffect(() => {
    moodRef.current = mood;
    if (mood === 'celebrate') {
      celebrateImpulseRef.current = 1.0;
    }
  }, [mood]);

  useEffect(() => {
    opsRef.current = activeOps;
  }, [activeOps]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = Math.max(container.clientWidth, 200);
    const height = Math.max(container.clientHeight, 160);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
    camera.position.set(0.15, 1.45, 4.7);
    camera.lookAt(0, 0.95, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTex = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    scene.environment = envTex;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // 3-point warm/cool studio lighting rig
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0xfef3c7, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.85);
    keyLight.position.set(3.2, 5.2, 4.0);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 512;
    keyLight.shadow.mapSize.height = 512;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.camera.left = -2.2;
    keyLight.shadow.camera.right = 2.2;
    keyLight.shadow.camera.top = 2.5;
    keyLight.shadow.camera.bottom = -2.2;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.85);
    rimLight.position.set(-3.5, 3.0, -2.5);
    scene.add(rimLight);

    // Materials with varied roughness & metalness
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0x65a34e,
      roughness: 0.58,
      metalness: 0.04,
    });
    const bellyMat = new THREE.MeshStandardMaterial({
      color: 0xd9ea9a,
      roughness: 0.72,
      metalness: 0.02,
    });
    const coatMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.78,
      metalness: 0.02,
    });
    const goldMat = new THREE.MeshPhysicalMaterial({
      color: 0xeab308,
      roughness: 0.2,
      metalness: 0.92,
      clearcoat: 0.5,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    const eyeDarkMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.25,
      metalness: 0.1,
    });
    const eyeWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.2,
      metalness: 0.0,
    });
    const bowTieMat = new THREE.MeshStandardMaterial({
      color: 0xe45735,
      roughness: 0.48,
      metalness: 0.06,
    });
    const crestMat = new THREE.MeshStandardMaterial({
      color: 0x4d7c39,
      roughness: 0.5,
      metalness: 0.05,
    });
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.45,
      metalness: 0.15,
    });

    // Contact shadow grounding plane
    const shadowTex = createContactShadowTexture();
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 2.4),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.85,
      }),
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.01;
    scene.add(shadowPlane);

    // Subtle grounded lab disc
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.92, 0.98, 0.1, 32),
      pedestalMat,
    );
    pedestal.position.y = 0.05;
    pedestal.receiveShadow = true;
    scene.add(pedestal);

    // Composite 14+ part Dino Lab Coach (bottom-center pivot at y = 0.1)
    const dinoRoot = new THREE.Group();
    dinoRoot.position.y = 0.1;
    scene.add(dinoRoot);

    const bodyGroup = new THREE.Group();
    dinoRoot.add(bodyGroup);

    // 1. Feet (2 sculpted capsules)
    const footGeo = new THREE.CapsuleGeometry(0.14, 0.16, 8, 12);
    const leftFoot = new THREE.Mesh(footGeo, skinMat);
    leftFoot.rotation.x = Math.PI / 2;
    leftFoot.position.set(-0.24, 0.14, 0.08);
    leftFoot.castShadow = true;
    bodyGroup.add(leftFoot);

    const rightFoot = new THREE.Mesh(footGeo, skinMat);
    rightFoot.rotation.x = Math.PI / 2;
    rightFoot.position.set(0.24, 0.14, 0.08);
    rightFoot.castShadow = true;
    bodyGroup.add(rightFoot);

    // 2. Lab coat torso (tapered cylinder + collar)
    const coatBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.54, 0.78, 24),
      coatMat,
    );
    coatBody.position.set(0, 0.58, 0);
    coatBody.castShadow = true;
    coatBody.receiveShadow = true;
    bodyGroup.add(coatBody);

    // Belly stripe peeking through coat front
    const bellyPanel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.28, 0.7, 16, 1, false, -0.5, 1.0),
      bellyMat,
    );
    bellyPanel.position.set(0, 0.57, 0.22);
    bodyGroup.add(bellyPanel);

    // 3. Tail (curved cone + tip)
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.72, 16), skinMat);
    tail.rotation.x = -Math.PI / 2.5;
    tail.position.set(0, 0.36, -0.56);
    tail.castShadow = true;
    bodyGroup.add(tail);

    // 4. Bow tie (2 cones + center knot)
    const bowGroup = new THREE.Group();
    bowGroup.position.set(0, 0.93, 0.4);
    const bowLeft = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.18, 12), bowTieMat);
    bowLeft.rotation.z = -Math.PI / 2;
    bowLeft.position.x = -0.1;
    const bowRight = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.18, 12), bowTieMat);
    bowRight.rotation.z = Math.PI / 2;
    bowRight.position.x = 0.1;
    const bowKnot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 12), goldMat);
    bowGroup.add(bowLeft, bowRight, bowKnot);
    bodyGroup.add(bowGroup);

    // 5. Arms (pivotable groups)
    const leftArmGroup = new THREE.Group();
    leftArmGroup.position.set(-0.46, 0.84, 0.04);
    const leftSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.24, 8, 12), coatMat);
    leftSleeve.position.set(-0.08, -0.14, 0.04);
    leftSleeve.rotation.z = 0.45;
    leftSleeve.castShadow = true;
    const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 12), skinMat);
    leftHand.position.set(-0.18, -0.28, 0.08);
    leftArmGroup.add(leftSleeve, leftHand);
    bodyGroup.add(leftArmGroup);

    const rightArmGroup = new THREE.Group();
    rightArmGroup.position.set(0.46, 0.84, 0.04);
    const rightSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.24, 8, 12), coatMat);
    rightSleeve.position.set(0.08, -0.14, 0.04);
    rightSleeve.rotation.z = -0.45;
    rightSleeve.castShadow = true;
    const rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 12), skinMat);
    rightHand.position.set(0.18, -0.28, 0.08);
    rightArmGroup.add(rightSleeve, rightHand);
    bodyGroup.add(rightArmGroup);

    // 6. Head assembly (pivotable for nods/tilts)
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.05, 0.02);
    bodyGroup.add(headGroup);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.46, 24, 20), skinMat);
    cranium.scale.set(1.06, 0.94, 1.02);
    cranium.position.set(0, 0.34, 0);
    cranium.castShadow = true;
    headGroup.add(cranium);

    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 16), bellyMat);
    snout.scale.set(1.18, 0.72, 1.08);
    snout.position.set(0, 0.22, 0.32);
    snout.castShadow = true;
    headGroup.add(snout);

    // Cute smile arc
    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.14, 0.02, 8, 18, Math.PI),
      eyeDarkMat,
    );
    smile.rotation.z = Math.PI;
    smile.position.set(0, 0.22, 0.62);
    headGroup.add(smile);

    // Eyes + round gold glasses
    const eyeXOffsets = [-0.18, 0.18];
    eyeXOffsets.forEach((ex) => {
      const eyeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 16), eyeWhiteMat);
      eyeWhite.position.set(ex, 0.44, 0.38);
      headGroup.add(eyeWhite);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 12), eyeDarkMat);
      pupil.position.set(ex, 0.44, 0.47);
      headGroup.add(pupil);

      const frame = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.02, 10, 24), goldMat);
      frame.position.set(ex, 0.44, 0.47);
      headGroup.add(frame);

      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.13, 20), glassMat);
      lens.position.set(ex, 0.44, 0.475);
      headGroup.add(lens);
    });

    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.12, 8), goldMat);
    bridge.rotation.z = Math.PI / 2;
    bridge.position.set(0, 0.45, 0.48);
    headGroup.add(bridge);

    // Back crest plates (3 rounded spikes)
    [0.58, 0.4, 0.2].forEach((cy, idx) => {
      const plate = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.16, 10), crestMat);
      plate.position.set(0, cy, -0.34 - idx * 0.07);
      plate.rotation.x = -0.9;
      headGroup.add(plate);
    });

    // Floating 3D math operation tokens orbiting gently behind/around the coach
    const opConfigs: Array<{ op: MathOperation; sym: string; color: string; angle: number }> = [
      { op: 'add', sym: '+', color: '#DBEAFE', angle: 0.4 },
      { op: 'sub', sym: '−', color: '#E0F2FE', angle: 2.1 },
      { op: 'mul', sym: '×', color: '#FFEDD5', angle: -0.4 },
      { op: 'div', sym: '÷', color: '#DCFCE7', angle: -2.1 },
    ];

    const tokenGroup = new THREE.Group();
    scene.add(tokenGroup);

    const tokenMeshes: Array<{
      op: MathOperation;
      mesh: THREE.Mesh;
      mat: THREE.MeshStandardMaterial;
      baseAngle: number;
      tex: THREE.CanvasTexture;
    }> = [];

    const tokenGeo = new THREE.BoxGeometry(0.32, 0.32, 0.07);

    opConfigs.forEach((cfg, idx) => {
      const tex = createSymbolTexture(cfg.sym, cfg.color, '#0F172A');
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.35,
        metalness: 0.08,
      });
      const mesh = new THREE.Mesh(tokenGeo, mat);
      const radius = 1.25;
      mesh.position.set(
        Math.sin(cfg.angle) * radius,
        0.75 + (idx % 2) * 0.55,
        Math.cos(cfg.angle) * 0.45 - 0.35,
      );
      mesh.castShadow = !isSoftwareGl;
      tokenGroup.add(mesh);
      tokenMeshes.push({ op: cfg.op, mesh, mat, baseAngle: cfg.angle, tex });
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // ResizeObserver for crisp responsiveness on desktop & mobile
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(entry.contentRect.width, 160);
        const h = Math.max(entry.contentRect.height, 140);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(container);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    let currentJumpY = 0;
    let currentHeadTiltZ = 0;
    let currentHeadNodX = 0;
    let currentArmRaise = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (disposed) return;
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.1);
      const t = clock.getElapsedTime();
      const activeMood = moodRef.current;

      // Decay celebration impulse
      if (celebrateImpulseRef.current > 0) {
        celebrateImpulseRef.current = Math.max(0, celebrateImpulseRef.current - dt * 1.4);
      }

      const targetJumpY =
        activeMood === 'celebrate'
          ? Math.abs(Math.sin(t * 6.5)) * 0.24
          : Math.sin(t * 2.2) * 0.03;

      const targetTiltZ =
        activeMood === 'focus' ? 0.1 : activeMood === 'encourage' ? Math.sin(t * 8) * 0.08 : 0;

      const targetNodX =
        activeMood === 'celebrate' ? -0.12 : activeMood === 'focus' ? 0.06 : Math.sin(t * 1.5) * 0.03;

      const targetArmRaise = activeMood === 'celebrate' ? 1.15 : 0.15 + Math.sin(t * 2) * 0.06;

      currentJumpY = THREE.MathUtils.damp(currentJumpY, targetJumpY, 8, dt);
      currentHeadTiltZ = THREE.MathUtils.damp(currentHeadTiltZ, targetTiltZ, 7, dt);
      currentHeadNodX = THREE.MathUtils.damp(currentHeadNodX, targetNodX, 7, dt);
      currentArmRaise = THREE.MathUtils.damp(currentArmRaise, targetArmRaise, 8, dt);

      dinoRoot.position.y = 0.1 + currentJumpY;
      dinoRoot.rotation.y = Math.sin(t * 0.85) * 0.14;
      headGroup.rotation.z = currentHeadTiltZ;
      headGroup.rotation.x = currentHeadNodX;

      leftArmGroup.rotation.z = -currentArmRaise;
      rightArmGroup.rotation.z = currentArmRaise;

      // Shadow scale responds to jump height
      const sScale = 1 - currentJumpY * 0.45;
      shadowPlane.scale.set(sScale, sScale, 1);

      // Orbit & highlight selected math tokens
      const selectedSet = opsRef.current;
      tokenMeshes.forEach((tok, idx) => {
        const isSelected = selectedSet.includes(tok.op);
        const targetScale = isSelected ? 1.15 : 0.72;
        const nextScale = THREE.MathUtils.damp(tok.mesh.scale.x, targetScale, 8, dt);
        tok.mesh.scale.set(nextScale, nextScale, nextScale);

        const floatY = (idx % 2 === 0 ? 1.38 : 0.82) + Math.sin(t * 1.8 + idx * 1.3) * 0.09;
        tok.mesh.position.y = THREE.MathUtils.damp(tok.mesh.position.y, floatY, 6, dt);
        tok.mesh.rotation.y = Math.sin(t * 1.1 + idx) * 0.25;
        tok.mat.opacity = isSelected ? 1.0 : 0.48;
        tok.mat.transparent = !isSelected;
      });

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    if (isSoftwareGl) {
      renderer.render(scene, camera);
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      tokenMeshes.forEach((t) => t.tex.dispose());
      shadowTex.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={mountRef} className={`relative w-full h-full ${className}`} />;
}
