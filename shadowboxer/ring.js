// The arena: ring, ropes, lights and crowd.
import * as THREE from "./vendor/three.js";

const RED = 0xe0392b, BLUE = 0x2467d6;

function canvasTexture(w, h, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext("2d"), w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function makeRing(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07090f);
  scene.fog = new THREE.Fog(0x07090f, 7, 24);

  // Soft boxes that only exist to give leather and skin something to reflect.
  const studio = new THREE.Scene();
  const glow = (colour, power, x, y, z, w, h) => {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(power), side: THREE.DoubleSide }));
    panel.position.set(x, y, z); panel.lookAt(0, 0, 0); studio.add(panel);
  };
  studio.background = new THREE.Color(0x0b0e16);
  glow(0xfff1dc, 9, 0, 6, 0, 5, 5); glow(0xff6a4a, 4, -7, 2, -3, 3, 5); glow(0x4a86ff, 4, 7, 2, -3, 3, 5); glow(0xffffff, 1.6, 0, 3, 8, 8, 3);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(studio, .03).texture;
  scene.environmentIntensity = .55;
  pmrem.dispose();

  const mat = canvasTexture(1024, 1024, (c, w) => {
    c.fillStyle = "#98a1ac"; c.fillRect(0, 0, w, w);
    c.fillStyle = "#8f2a22"; c.fillRect(0, 0, w, 64); c.fillRect(0, w - 64, w, 64); c.fillRect(0, 0, 64, w); c.fillRect(w - 64, 0, 64, w);
    c.strokeStyle = "#1e2c4a"; c.lineWidth = 14; c.beginPath(); c.arc(w / 2, w / 2, 210, 0, 7); c.stroke();
    c.fillStyle = "#1e2c4a"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = "italic 900 120px Display, Arial"; c.fillText("SHADOW", w / 2, w / 2 - 52); c.fillText("BOXER", w / 2, w / 2 + 62);
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = `rgba(${Math.random() < .5 ? "20,22,30" : "255,255,255"},${Math.random() * .05})`;
      c.beginPath(); c.ellipse(Math.random() * w, Math.random() * w, Math.random() * 16, Math.random() * 5, Math.random() * 3, 0, 7); c.fill();
    }
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 6.6), new THREE.MeshStandardMaterial({ map: mat, roughness: .82, envMapIntensity: .4 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const apron = new THREE.Mesh(new THREE.BoxGeometry(6.6, 1.1, 6.6), new THREE.MeshStandardMaterial({ color: 0x141a28, roughness: .8 }));
  apron.position.y = -.56; scene.add(apron);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x0a0c12, roughness: .9 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -1.1; scene.add(ground);

  const half = 2.85, steel = new THREE.MeshStandardMaterial({ color: 0x9aa3b0, roughness: .3, metalness: .9 });
  const ropes = [];
  for (const [x, z, colour] of [[-1, -1, RED], [1, -1, BLUE], [1, 1, 0xe8e8ea], [-1, 1, 0xe8e8ea]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 1.65, 16), steel);
    post.position.set(x * (half + .2), .82, z * (half + .2)); post.castShadow = true;
    const pad = new THREE.Mesh(new THREE.CapsuleGeometry(.11, 1.02, 6, 16), new THREE.MeshPhysicalMaterial({ color: colour, roughness: .45, clearcoat: .4 }));
    pad.position.set(x * (half + .04), .84, z * (half + .04)); pad.castShadow = true;
    scene.add(post, pad);
  }
  const colours = [0xe8e8ea, RED, 0xe8e8ea, BLUE];
  for (let i = 0; i < 4; i++) for (let s = 0; s < 4; s++) {
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(.021, .021, half * 2, 10), new THREE.MeshPhysicalMaterial({ color: colours[i], roughness: .4, clearcoat: .3 }));
    const y = .42 + i * .3;
    rope.rotation.z = Math.PI / 2;
    if (s % 2) { rope.rotation.set(Math.PI / 2, 0, 0); rope.position.set(s === 1 ? half : -half, y, 0); }
    else rope.position.set(0, y, s ? half : -half);
    rope.castShadow = i === 3;
    scene.add(rope); ropes.push(rope);
  }

  // Crowd in raked rows, bobbing in four groups.
  const crowd = [], body = new THREE.CapsuleGeometry(.2, .5, 3, 8), skull = new THREE.SphereGeometry(.115, 10, 8);
  const cloth = new THREE.MeshStandardMaterial({ roughness: .95 }), skin = new THREE.MeshStandardMaterial({ roughness: .8 });
  const spots = [];
  for (let row = 0; row < 9; row++) for (let i = -17; i <= 17; i++) for (const wall of [0, 1, 2])
    if (Math.random() < .88) {
      const along = i * .62 + (row % 2) * .3 + (Math.random() - .5) * .14, out = 4.6 + row * .92, y = -.72 + row * .36 + Math.random() * .1;
      if (wall && Math.abs(along) > 8) continue;
      spots.push(wall ? [(wall === 1 ? 1 : -1) * (out + .9), y, along - 2] : [along, y, -out]);
    }
  const m = new THREE.Matrix4(), c = new THREE.Color();
  for (let g = 0; g < 4; g++) {
    const mine = spots.filter((_, i) => i % 4 === g), group = new THREE.Group();
    const bodies = new THREE.InstancedMesh(body, cloth, mine.length), heads = new THREE.InstancedMesh(skull, skin, mine.length);
    mine.forEach(([x, y, z], i) => {
      bodies.setMatrixAt(i, m.makeTranslation(x, y, z));
      bodies.setColorAt(i, c.setHSL(Math.random(), Math.random() * .35, .03 + Math.random() * .1));
      heads.setMatrixAt(i, m.makeTranslation(x, y + .57, z));
      heads.setColorAt(i, c.setHSL(.06, .4, .07 + Math.random() * .2));
    });
    group.add(bodies, heads); scene.add(group); crowd.push(group);
  }
  // Camera flashes in the stands.
  const flashMap = canvasTexture(64, 64, (k, w) => {
    const g = k.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "#fff"); g.addColorStop(.2, "#dfeaffcc"); g.addColorStop(1, "#dfeaff00");
    k.fillStyle = g; k.fillRect(0, 0, w, w);
  });
  const flashes = Array.from({ length: 10 }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashMap, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, opacity: 0 }));
    scene.add(sprite); return sprite;
  });

  // Lights.
  scene.add(new THREE.HemisphereLight(0xbfd0ff, 0x2a1e1a, .55));
  const key = new THREE.SpotLight(0xfff0dc, 105, 14, .62, .55, 1.8);
  key.position.set(-1.1, 5.4, 2.3); key.target.position.set(0, 1, -.5);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0004; key.shadow.normalBias = .012; key.shadow.radius = 4;
  key.shadow.camera.near = 2; key.shadow.camera.far = 10;
  scene.add(key, key.target);
  for (const [colour, x] of [[0xff5a3c, -3.4], [0x3f7dff, 3.4]]) {
    const rim = new THREE.SpotLight(colour, 95, 12, .6, .7, 1.8);
    rim.position.set(x, 3.6, -3.8); rim.target.position.set(0, 1.3, -.4);
    scene.add(rim, rim.target);
  }
  const lampMap = flashMap, beam = canvasTexture(64, 256, (k, w, h) => {
    const g = k.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#ffffff70"); g.addColorStop(1, "#ffffff00");
    k.fillStyle = g; k.beginPath(); k.moveTo(28, 0); k.lineTo(36, 0); k.lineTo(w, h); k.lineTo(0, h); k.fill();
    k.globalCompositeOperation = "destination-in";
    const e = k.createLinearGradient(0, 0, w, 0); e.addColorStop(0, "#0000"); e.addColorStop(.5, "#000"); e.addColorStop(1, "#0000");
    k.fillStyle = e; k.fillRect(0, 0, w, h);
  });
  const beams = [];
  for (let i = 0; i < 8; i++) {
    const x = (i - 3.5) * 1.75, tint = i < 3 ? 0xff9a80 : i > 4 ? 0x86b0ff : 0xfff2dd;
    const lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: lampMap, color: tint, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    lamp.position.set(x, 5.1, -7); lamp.scale.setScalar(1.3); scene.add(lamp);
    const ray = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 6).translate(0, -3, 0), new THREE.MeshBasicMaterial({ map: beam, color: tint, transparent: true, opacity: .32, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    ray.position.copy(lamp.position); scene.add(ray); beams.push(ray);
  }
  const truss = new THREE.Mesh(new THREE.BoxGeometry(15, .12, .12), new THREE.MeshStandardMaterial({ color: 0x222833, metalness: .7, roughness: .5 }));
  truss.position.set(0, 5.3, -7.1); scene.add(truss);

  let excitement = 0;
  return {
    scene,
    glow: flashMap,
    cheer(amount) { excitement = Math.min(1.6, excitement + amount); },
    update(dt, time) {
      excitement *= Math.exp(-dt * .7);
      crowd.forEach((group, i) => { group.position.y = Math.abs(Math.sin(time * (2.2 + i * .23) + i * 1.7)) * (.02 + excitement * .13); });
      beams.forEach((ray, i) => { ray.rotation.z = Math.sin(time * .35 + i * 1.3) * .28; });
      for (const flash of flashes) {
        flash.material.opacity *= Math.exp(-dt * 16);
        if (Math.random() < dt * (.12 + excitement * 1.6)) {
          const at = spots[Math.random() * spots.length | 0];
          flash.position.set(at[0], at[1] + .5, at[2]); flash.scale.setScalar(.5 + Math.random() * .7); flash.material.opacity = 1;
        }
      }
    }
  };
}
