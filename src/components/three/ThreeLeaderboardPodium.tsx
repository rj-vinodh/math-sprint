import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export interface PodiumEntry {
  rank: 1 | 2 | 3;
  name: string;
  accentColor: string;
  metricLabel: string;
}

interface ThreeLeaderboardPodiumProps {
  entries: PodiumEntry[];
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

function createPlaqueTexture(
  rank: number,
  name: string,
  metricLabel: string,
  accentColor: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(6, 6, 244, 148, 16);
  ctx.fill();

  ctx.fillStyle = accentColor;
  ctx.fillRect(6, 6, 244, 42);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`RANK #${rank}`, 128, 28);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 26px "Plus Jakarta Sans", system-ui, sans-serif';
  const trimmed = name.length > 13 ? `${name.slice(0, 12)}…` : name;
  ctx.fillText(trimmed, 128, 84);

  ctx.fillStyle = '#475569';
  ctx.font = '600 20px "JetBrains Mono", monospace';
  ctx.fillText(metricLabel, 128, 124);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function ThreeLeaderboardPodium({
  entries,
  className = '',
}: ThreeLeaderboardPodiumProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = Math.max(container.clientWidth, 260);
    const height = Math.max(container.clientHeight, 220);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 50);
    camera.position.set(0, 2.35, 6.4);
    camera.lookAt(0, 1.05, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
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

    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0xfef3c7, 0.85);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfffbeb, 1.9);
    key.position.set(4, 6, 4.5);
    key.castShadow = !isSoftwareGl;
    key.shadow.mapSize.width = 1024;
    key.shadow.mapSize.height = 1024;
    key.shadow.camera.left = -4;
    key.shadow.camera.right = 4;
    key.shadow.camera.top = 4;
    key.shadow.camera.bottom = -4;
    key.shadow.bias = -0.0005;
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x60a5fa, 0.8);
    rim.position.set(-4, 3, -3);
    scene.add(rim);

    // Stage floor
    const stageMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.72,
      metalness: 0.06,
    });
    const stage = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.25, 0.14, 48), stageMat);
    stage.position.y = -0.07;
    stage.receiveShadow = true;
    scene.add(stage);

    const podiumGroup = new THREE.Group();
    scene.add(podiumGroup);

    const rankSpecs: Record<
      1 | 2 | 3,
      { x: number; height: number; metalColor: number; trimColor: number }
    > = {
      1: { x: 0, height: 1.35, metalColor: 0xf59e0b, trimColor: 0xfef08a },
      2: { x: -1.45, height: 0.96, metalColor: 0x94a3b8, trimColor: 0xe2e8f0 },
      3: { x: 1.45, height: 0.72, metalColor: 0xd97706, trimColor: 0xfed7aa },
    };

    const texturesToDispose: THREE.CanvasTexture[] = [];
    const floatingTrophies: THREE.Group[] = [];

    ([2, 1, 3] as Array<1 | 2 | 3>).forEach((rank) => {
      const spec = rankSpecs[rank];
      const entry = entries.find((e) => e.rank === rank) || {
        rank,
        name: 'Open Slot',
        accentColor: '#64748B',
        metricLabel: 'Play to claim',
      };

      const columnGroup = new THREE.Group();
      columnGroup.position.set(spec.x, 0, 0);
      podiumGroup.add(columnGroup);

      // Pedestal block
      const blockMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.45,
        metalness: 0.08,
      });
      const block = new THREE.Mesh(
        new THREE.BoxGeometry(1.18, spec.height, 1.05),
        blockMat,
      );
      block.position.y = spec.height / 2;
      block.castShadow = !isSoftwareGl;
      block.receiveShadow = true;
      columnGroup.add(block);

      // Top metallic cap
      const capMat = new THREE.MeshPhysicalMaterial({
        color: spec.metalColor,
        roughness: 0.22,
        metalness: 0.88,
        clearcoat: 0.6,
      });
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.09, 1.12), capMat);
      cap.position.y = spec.height + 0.045;
      cap.castShadow = !isSoftwareGl;
      columnGroup.add(cap);

      // Front plaque with procedural CanvasTexture
      const plaqueTex = createPlaqueTexture(
        rank,
        entry.name,
        entry.metricLabel,
        entry.accentColor,
      );
      plaqueTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      texturesToDispose.push(plaqueTex);
      const plaqueMat = new THREE.MeshStandardMaterial({
        map: plaqueTex,
        roughness: 0.4,
        metalness: 0.05,
      });
      const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 0.62), plaqueMat);
      plaque.position.set(0, Math.max(0.36, spec.height * 0.55), 0.532);
      columnGroup.add(plaque);

      // Multi-part procedural 3D Trophy atop the pedestal
      const trophy = new THREE.Group();
      trophy.position.set(0, spec.height + 0.09, 0);

      const baseFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.1, 20), capMat);
      baseFoot.position.y = 0.05;
      trophy.add(baseFoot);

      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.18, 16), capMat);
      stem.position.y = 0.18;
      trophy.add(stem);

      const cupGeo =
        rank === 1
          ? new THREE.CylinderGeometry(0.26, 0.13, 0.34, 20)
          : rank === 2
            ? new THREE.OctahedronGeometry(0.21, 0)
            : new THREE.CylinderGeometry(0.22, 0.18, 0.24, 20);
      const cup = new THREE.Mesh(cupGeo, capMat);
      cup.position.y = 0.42;
      cup.castShadow = !isSoftwareGl;
      trophy.add(cup);

      if (rank === 1) {
        const handleGeo = new THREE.TorusGeometry(0.11, 0.025, 10, 18);
        const hLeft = new THREE.Mesh(handleGeo, capMat);
        hLeft.position.set(-0.24, 0.44, 0);
        const hRight = new THREE.Mesh(handleGeo, capMat);
        hRight.position.set(0.24, 0.44, 0);
        const crownGem = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.11, 0),
          new THREE.MeshPhysicalMaterial({
            color: 0x38bdf8,
            roughness: 0.08,
            metalness: 0.1,
            clearcoat: 1.0,
          }),
        );
        crownGem.position.y = 0.68;
        trophy.add(hLeft, hRight, crownGem);
      }

      columnGroup.add(trophy);
      floatingTrophies.push(trophy);
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Subtle pointer drag to inspect the 3D podium
    let targetYaw = 0;
    let currentYaw = 0;
    let isDragging = false;
    let lastX = 0;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      lastX = e.clientX;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      targetYaw = THREE.MathUtils.clamp(targetYaw + dx * 0.008, -0.75, 0.75);
    };
    const onPointerUp = () => {
      isDragging = false;
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const ro = new ResizeObserver((entriesRect) => {
      for (const rect of entriesRect) {
        const w = Math.max(rect.contentRect.width, 200);
        const h = Math.max(rect.contentRect.height, 180);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(container);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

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

      if (!isDragging) {
        targetYaw = THREE.MathUtils.damp(targetYaw, Math.sin(t * 0.5) * 0.14, 2.5, dt);
      }
      currentYaw = THREE.MathUtils.damp(currentYaw, targetYaw, 6, dt);
      podiumGroup.rotation.y = currentYaw;

      floatingTrophies.forEach((tr, idx) => {
        tr.rotation.y = t * 0.7 + idx * 0.8;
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
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);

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
      texturesToDispose.forEach((t) => t.dispose());
      envTex.dispose();
      renderer.dispose();
      if (dom.parentNode === container) {
        container.removeChild(dom);
      }
    };
  }, [entries]);

  return <div ref={mountRef} className={`relative w-full h-full cursor-grab active:cursor-grabbing ${className}`} />;
}
