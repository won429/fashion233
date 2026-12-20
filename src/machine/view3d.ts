import {
  BackSide, CanvasTexture, CircleGeometry, CylinderGeometry, DirectionalLight, FrontSide, HemisphereLight, LatheGeometry, Mesh,
  MeshBasicMaterial, MeshPhysicalMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial,
  ShadowMaterial, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector2, WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { HOLE, slotX, TRAY_Y, TRAY_Z, type Drawing } from "./drawing.ts";
import type { View } from "./index.ts";
import { BALL_HEX, ballColor, INK, NUMBER_FONT } from "./palette.ts";
import { BALL } from "./physics.ts";

const FLOOR = TRAY_Y - BALL - 0.12;
const FOV = 26;
/** 화면에 꼭 들어와야 하는 범위 */
const FIT = { width: 2.62, height: 3.3, center: -0.44 };

/** 공 둘레에 흰 숫자판 세 개가 있는 무늬. 어느 쪽으로 굴러도 번호가 보인다. 공 표면에 감기도록 경도와 위도로 그린다. */
function ballTexture(number: number): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const c = canvas.getContext("2d")!;
  const perRadian = 256 / Math.PI;
  const radius = 0.6;
  c.fillStyle = BALL_HEX[ballColor(number)];
  c.fillRect(0, 0, 512, 256);
  for (const x of [512 / 6, 256, (512 * 5) / 6]) {
    c.beginPath();
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const lon = Math.atan2(Math.sin(radius) * Math.cos(a), Math.cos(radius));
      const lat = Math.asin(Math.sin(radius) * Math.sin(a));
      c.lineTo(x + lon * perRadian, 128 - lat * perRadian);
    }
    c.fillStyle = "#fff";
    c.fill();
    c.fillStyle = INK;
    c.font = `700 60px ${NUMBER_FONT}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(String(number), x, 131);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** 가장자리로 갈수록 하얘지는 유리와 위쪽 반사광 */
const glass = (side: typeof FrontSide | typeof BackSide) =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side,
    uniforms: { back: { value: side === BackSide ? 1 : 0 } },
    vertexShader: `
      varying vec3 vNormal2; varying vec3 vView; varying vec3 vPos;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        vNormal2 = normalize(normalMatrix * normal); vView = normalize(-p.xyz); vPos = position;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform float back; varying vec3 vNormal2; varying vec3 vView; varying vec3 vPos;
      void main() {
        vec3 n = normalize(vNormal2);
        float facing = abs(dot(n, normalize(vView)));
        if (back > 0.5) {
          float edge = pow(1.0 - facing, 1.6);
          gl_FragColor = vec4(mix(vec3(0.80, 0.89, 1.0), vec3(0.28, 0.52, 0.93), edge), 0.62 + 0.38 * edge);
        } else {
          float rim = smoothstep(0.62, 1.0, 1.0 - facing);
          vec3 h = normalize(vec3(-0.50, 0.72, 0.48));
          float d = distance(n * vec3(1.0, 1.5, 1.0), h * vec3(1.0, 1.5, 1.0));
          float gloss = smoothstep(0.34, 0.12, d) * 0.6;
          float low = smoothstep(0.20, 0.0, distance(n, normalize(vec3(0.62, -0.42, 0.66)))) * 0.22;
          gl_FragColor = vec4(vec3(1.0), clamp(rim * 1.1 + gloss + low + 0.02, 0.0, 0.95));
        }
        #include <colorspace_fragment>
      }`,
  });

/** 모서리가 둥근 원통 받침대의 옆모습 */
function standProfile(radius: number, bottom: number, top: number, bevel: number): Vector2[] {
  const points = [new Vector2(0, bottom), new Vector2(radius, bottom)];
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * (Math.PI / 2);
    points.push(new Vector2(radius - bevel + Math.cos(a) * bevel, top - bevel + Math.sin(a) * bevel));
  }
  return [...points, new Vector2(0, top)];
}

export function createView3d(host: HTMLElement): View {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.domElement.setAttribute("aria-hidden", "true");

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  room.dispose();
  pmrem.dispose();
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.45;
  scene.add(new HemisphereLight("#ffffff", "#c8d6ea", 1.5));
  const sun = new DirectionalLight("#ffffff", 2.1);
  sun.position.set(-2.4, 4.2, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -2.4, right: 2.4, top: 2.4, bottom: -2.4, near: 1, far: 11 });
  sun.shadow.radius = 4;
  sun.shadow.normalBias = 0.02;
  sun.target.position.set(0, -0.5, 0);
  scene.add(sun, sun.target);

  const camera = new PerspectiveCamera(FOV, 1, 0.1, 40);
  const solid = (color: string, roughness: number) => new MeshPhysicalMaterial({ color, roughness, clearcoat: 0.7, clearcoatRoughness: 0.2 });
  const add = (mesh: Mesh, x: number, y: number, z: number, shadow = true) => {
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = shadow;
    scene.add(mesh);
    return mesh;
  };

  const blue = solid("#3182f6", 0.35);
  const white = solid("#ffffff", 0.45);
  add(new Mesh(new LatheGeometry(standProfile(0.72, FLOOR, -0.8, 0.16), 72), blue), 0, 0, 0);
  add(new Mesh(new TorusGeometry(0.6, 0.045, 16, 72), white), 0, -0.8, 0).rotation.x = Math.PI / 2;
  // 출구: 앞으로 조금 나온 관과 어두운 안쪽
  add(new Mesh(new CylinderGeometry(BALL + 0.07, BALL + 0.07, 0.24, 48, 1, true), blue), 0, HOLE[1], HOLE[2] - 0.12).rotation.x = Math.PI / 2;
  add(new Mesh(new TorusGeometry(BALL + 0.055, 0.028, 16, 48), white), 0, HOLE[1], HOLE[2]);
  add(new Mesh(new CircleGeometry(BALL + 0.05, 48), new MeshBasicMaterial({ color: "#0d2f69" })), 0, HOLE[1], HOLE[2] - 0.02, false);
  // 선반
  add(new Mesh(new RoundedBoxGeometry(2.26, 0.12, 0.5, 5, 0.06), white), 0, TRAY_Y - BALL - 0.06, TRAY_Z);
  const dimple = new MeshBasicMaterial({ color: "#e5e8eb" });
  for (let i = 0; i < 6; i++) add(new Mesh(new CircleGeometry(0.11, 40), dimple), slotX(i), TRAY_Y - BALL + 0.002, TRAY_Z, false).rotation.x = -Math.PI / 2;
  const floor = add(new Mesh(new PlaneGeometry(9, 9), new ShadowMaterial({ opacity: 0.13, color: "#1b3a6b" })), 0, FLOOR, 0);
  floor.rotation.x = -Math.PI / 2;
  floor.castShadow = false;

  const shell = new SphereGeometry(1.03, 64, 48);
  const back = add(new Mesh(shell, glass(BackSide)), 0, 0, 0, false);
  const front = add(new Mesh(shell, glass(FrontSide)), 0, 0, 0, false);
  back.renderOrder = -1;
  front.renderOrder = 1;

  // 무늬 가운데의 숫자판이 앞을 보게 돌려 둔다.
  const sphere = new SphereGeometry(BALL, 36, 24).rotateY(-Math.PI / 2);
  const balls = Array.from({ length: 45 }, (_, i) =>
    add(new Mesh(sphere, new MeshPhysicalMaterial({ map: ballTexture(i + 1), roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08 })), 0, 0, 0));

  host.append(renderer.domElement);
  return {
    resize(width, height) {
      if (!width || !height) return;
      renderer.setSize(width, height);
      camera.aspect = width / height;
      const half = Math.tan((FOV * Math.PI) / 360);
      const distance = Math.max(FIT.height / 2 / half, FIT.width / 2 / (half * camera.aspect)) + 1;
      camera.position.set(0, FIT.center + distance * 0.13, distance);
      camera.lookAt(0, FIT.center, 0);
      camera.updateProjectionMatrix();
    },
    render({ globe }: Drawing) {
      for (const b of globe.balls) {
        const mesh = balls[b.number - 1];
        mesh.position.set(b.x, b.y, b.z);
        mesh.quaternion.set(...b.q);
      }
      renderer.render(scene, camera);
    },
    dispose() {
      scene.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        o.geometry.dispose();
        (o.material as MeshPhysicalMaterial).map?.dispose();
        o.material.dispose();
      });
      environment.dispose();
      sun.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      renderer.forceContextLoss();
    },
  };
}
