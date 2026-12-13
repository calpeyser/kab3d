"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import type {
  Kab3DDocument,
  Kab3DEdge,
  Kab3DNode,
  Kab3DView,
  NodeGeometry,
} from "@/lib/dsl";

export interface ViewportLayers {
  showLabels: boolean;
  showHebrew: boolean;
  showPillars: boolean;
  showWorlds: boolean;
  showGroups: boolean;
  showPathLetters: boolean;
  animateFlow: boolean;
  enableBloom: boolean;
}

export type SelectedEntity =
  | { type: "node"; item: Kab3DNode }
  | { type: "edge"; item: Kab3DEdge }
  | null;

interface Kab3DViewportProps {
  doc: Kab3DDocument;
  layers: ViewportLayers;
  selected: SelectedEntity;
  activeView: Kab3DView | null;
  onSelect: (entity: SelectedEntity) => void;
}

interface ProjectedLabel {
  id: string;
  kind: "node" | "edge" | "annotation";
  x: number;
  y: number;
  visible: boolean;
  title: string;
  hebrew: string;
  color: string;
  isSelected: boolean;
}

function createNodeGeometry(kind: NodeGeometry, radius: number): THREE.BufferGeometry {
  switch (kind) {
    case "octahedron":
      return new THREE.OctahedronGeometry(radius * 1.12, 0);
    case "icosahedron":
      return new THREE.IcosahedronGeometry(radius * 1.06, 0);
    case "dodecahedron":
      return new THREE.DodecahedronGeometry(radius * 1.06, 0);
    case "torus":
      return new THREE.TorusGeometry(radius * 0.82, radius * 0.28, 20, 48);
    case "crystal": {
      const geo = new THREE.OctahedronGeometry(radius, 0);
      geo.scale(0.82, 1.45, 0.82);
      return geo;
    }
    case "ringed_sphere":
    case "sphere":
    default:
      return new THREE.SphereGeometry(radius, 36, 36);
  }
}

function buildEdgeCurve(
  fromPos: THREE.Vector3,
  toPos: THREE.Vector3,
  edge: Kab3DEdge
): THREE.Curve<THREE.Vector3> {
  if (edge.curve === "arc") {
    const mid = new THREE.Vector3()
      .addVectors(fromPos, toPos)
      .multiplyScalar(0.5)
      .add(new THREE.Vector3(...edge.curveOffset));
    return new THREE.QuadraticBezierCurve3(fromPos, mid, toPos);
  }

  if (edge.curve === "helix") {
    const points: THREE.Vector3[] = [];
    const steps = 28;
    const dir = new THREE.Vector3().subVectors(toPos, fromPos);
    const up = Math.abs(dir.clone().normalize().y) > 0.9
      ? new THREE.Vector3(1, 0, 0)
      : new THREE.Vector3(0, 1, 0);
    const perp1 = new THREE.Vector3().crossVectors(dir, up).normalize();
    const perp2 = new THREE.Vector3().crossVectors(dir, perp1).normalize();
    const amp = Math.max(0.25, new THREE.Vector3(...edge.curveOffset).length() || 0.35);

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const base = new THREE.Vector3().lerpVectors(fromPos, toPos, t);
      const envelope = Math.sin(t * Math.PI);
      const angle = t * Math.PI * 4;
      base.addScaledVector(perp1, Math.cos(angle) * amp * envelope);
      base.addScaledVector(perp2, Math.sin(angle) * amp * envelope);
      points.push(base);
    }
    return new THREE.CatmullRomCurve3(points);
  }

  return new THREE.LineCurve3(fromPos, toPos);
}

function createGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2
  );
  grad.addColorStop(0, "rgba(255, 255, 255, 0.95)");
  grad.addColorStop(0.25, "rgba(255, 255, 255, 0.45)");
  grad.addColorStop(0.6, "rgba(255, 255, 255, 0.1)");
  grad.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export default function Kab3DViewport({
  doc,
  layers,
  selected,
  activeView,
  onSelect,
}: Kab3DViewportProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [labels, setLabels] = useState<ProjectedLabel[]>([]);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const layersRef = useRef(layers);
  layersRef.current = layers;

  const selectedRef = useRef(selected);
  selectedRef.current = selected;

  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  // Camera tween target ref
  const tweenRef = useRef<{
    active: boolean;
    startTime: number;
    duration: number;
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
  } | null>(null);

  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

  // Trigger camera tween when activeView changes
  useEffect(() => {
    if (!activeView || !cameraRef.current || !controlsRef.current) return;
    tweenRef.current = {
      active: true,
      startTime: performance.now(),
      duration: 750,
      fromPos: cameraRef.current.position.clone(),
      toPos: new THREE.Vector3(...activeView.position),
      fromTarget: controlsRef.current.target.clone(),
      toTarget: new THREE.Vector3(...activeView.target),
    };
  }, [activeView]);

  // Main Three.js scene lifecycle — rebuilds cleanly when `doc` changes
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(doc.scene.background);
    if (doc.scene.fogDensity > 0) {
      scene.fog = new THREE.FogExp2(doc.scene.fogColor, doc.scene.fogDensity);
    }

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 200);
    if (cameraRef.current) {
      // Preserve user's camera angle across live DSL edits unless structure ID changed
      camera.position.copy(cameraRef.current.position);
    } else {
      camera.position.set(...doc.scene.initialCamera.position);
    }
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      doc.scene.bloomStrength,
      0.55,
      0.22
    );
    composer.addPass(bloomPass);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.5;
    controls.maxDistance = 48;
    if (controlsRef.current) {
      controls.target.copy(controlsRef.current.target);
    } else {
      controls.target.set(...doc.scene.initialCamera.target);
    }
    controls.update();
    controlsRef.current = controls;

    // Lighting
    const ambient = new THREE.AmbientLight(0xdbeafe, doc.scene.ambientLight);
    scene.add(ambient);

    const keyLight = new THREE.PointLight(0xfff5d6, 32, 60, 1.4);
    keyLight.position.set(8, 12, 12);
    scene.add(keyLight);

    const fillLight = new THREE.PointLight(0x60a5fa, 18, 55, 1.5);
    fillLight.position.set(-10, -4, 8);
    scene.add(fillLight);

    const rimLight = new THREE.PointLight(0xc084fc, 16, 55, 1.5);
    rimLight.position.set(0, 6, -12);
    scene.add(rimLight);

    const glowTex = createGlowTexture();

    // Starfield
    if (doc.scene.stars) {
      const starCount = 1100;
      const positions = new Float32Array(starCount * 3);
      const colors = new Float32Array(starCount * 3);
      for (let i = 0; i < starCount; i++) {
        const r = 24 + Math.random() * 65;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
        positions[i * 3 + 2] = r * Math.cos(phi);

        const tint = Math.random();
        const c = new THREE.Color(
          tint > 0.7 ? "#fef08a" : tint > 0.35 ? "#bfdbfe" : "#e9d5ff"
        );
        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;
      }
      const starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      starGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      const starMat = new THREE.PointsMaterial({
        size: 0.14,
        vertexColors: true,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      });
      scene.add(new THREE.Points(starGeo, starMat));
    }

    if (doc.scene.showGrid) {
      const grid = new THREE.GridHelper(20, 20, 0x263459, 0x111a33);
      grid.position.y = -5.5;
      scene.add(grid);
    }

    // Layer Groups
    const pillarsGroup = new THREE.Group();
    const worldsGroup = new THREE.Group();
    const groupsGroup = new THREE.Group();
    scene.add(pillarsGroup, worldsGroup, groupsGroup);

    // Build Pillars
    const yValues = doc.nodes.map((n) => n.position[1]);
    const minY = yValues.length ? Math.min(...yValues) - 2.0 : -6;
    const maxY = yValues.length ? Math.max(...yValues) + 2.0 : 6;
    const pillarHeight = Math.max(10, maxY - minY);
    const pillarCenterY = (minY + maxY) / 2;

    for (const pillar of doc.pillars) {
      if (!pillar.visible) continue;
      const geo = new THREE.CylinderGeometry(0.03, 0.03, pillarHeight, 12, 1, true);
      const mat = new THREE.MeshBasicMaterial({
        color: pillar.color,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pillar.x, pillarCenterY, -0.5);
      pillarsGroup.add(mesh);

      const haloGeo = new THREE.CylinderGeometry(0.14, 0.14, pillarHeight, 12, 1, true);
      const haloMat = new THREE.MeshBasicMaterial({
        color: pillar.color,
        transparent: true,
        opacity: 0.05,
        depthWrite: false,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.set(pillar.x, pillarCenterY, -0.5);
      pillarsGroup.add(halo);
    }

    // Build Worlds (Horizontal Cosmic Planes)
    for (const world of doc.worlds) {
      if (!world.visible) continue;
      const discGeo = new THREE.CircleGeometry(world.radius, 64);
      const discMat = new THREE.MeshBasicMaterial({
        color: world.color,
        transparent: true,
        opacity: world.opacity * 0.45,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const disc = new THREE.Mesh(discGeo, discMat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = world.y;
      worldsGroup.add(disc);

      const ringGeo = new THREE.RingGeometry(world.radius - 0.04, world.radius, 72);
      const ringMat = new THREE.MeshBasicMaterial({
        color: world.color,
        transparent: true,
        opacity: Math.min(0.65, world.opacity * 2.2),
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = world.y;
      worldsGroup.add(ring);
    }

    // Node lookup
    const nodeMap = new Map<string, Kab3DNode>();
    for (const n of doc.nodes) nodeMap.set(n.id, n);

    // Build Group Hulls (Triads / Partzufim)
    for (const group of doc.groups) {
      if (!group.showHull || group.nodeIds.length < 3) continue;
      const pts = group.nodeIds
        .map((id) => nodeMap.get(id))
        .filter((n): n is Kab3DNode => Boolean(n))
        .map((n) => new THREE.Vector3(...n.position));

      if (pts.length === 3) {
        const triGeo = new THREE.BufferGeometry().setFromPoints(pts);
        triGeo.setIndex([0, 1, 2]);
        triGeo.computeVertexNormals();
        const triMat = new THREE.MeshBasicMaterial({
          color: group.color,
          transparent: true,
          opacity: group.opacity,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        groupsGroup.add(new THREE.Mesh(triGeo, triMat));
      } else if (pts.length > 3) {
        // Compute centroid + bounding sphere aura
        const center = new THREE.Vector3();
        pts.forEach((p) => center.add(p));
        center.divideScalar(pts.length);
        const maxDist = Math.max(...pts.map((p) => p.distanceTo(center))) + 0.9;
        const hullGeo = new THREE.SphereGeometry(maxDist, 24, 24);
        const hullMat = new THREE.MeshBasicMaterial({
          color: group.color,
          transparent: true,
          opacity: group.opacity * 0.6,
          wireframe: true,
          depthWrite: false,
        });
        const hull = new THREE.Mesh(hullGeo, hullMat);
        hull.position.copy(center);
        groupsGroup.add(hull);
      }
    }

    // Build Nodes
    const interactiveMeshes: THREE.Object3D[] = [];
    const animatedOrbitals: { mesh: THREE.Object3D; speed: number }[] = [];
    const nodeMeshes = new Map<string, THREE.Mesh>();

    for (const node of doc.nodes) {
      const nodeGroup = new THREE.Group();
      nodeGroup.position.set(...node.position);

      const geo = createNodeGeometry(node.geometry, node.radius);
      const mat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(node.color),
        emissive: new THREE.Color(node.emissive),
        emissiveIntensity: node.emissiveIntensity,
        roughness: 0.22,
        metalness: 0.18,
        clearcoat: 0.7,
        clearcoatRoughness: 0.15,
        transparent: node.opacity < 1 || node.wireframe,
        opacity: node.opacity,
        wireframe: node.wireframe,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData = { entityType: "node", id: node.id };
      nodeGroup.add(mesh);
      interactiveMeshes.push(mesh);
      nodeMeshes.set(node.id, mesh);

      // Soft outer aura sprite
      const spriteMat = new THREE.SpriteMaterial({
        map: glowTex,
        color: new THREE.Color(node.color),
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(spriteMat);
      const spriteScale = node.radius * 3.4;
      sprite.scale.set(spriteScale, spriteScale, 1);
      nodeGroup.add(sprite);

      // Default subtle equatorial ring for ringed_sphere if no custom orbitals provided
      const rings =
        node.orbitals.length > 0
          ? node.orbitals
          : node.geometry === "ringed_sphere"
          ? [
              {
                radius: node.radius * 1.45,
                tube: 0.018,
                color: node.color,
                opacity: 0.5,
                tilt: [1.2, 0.2, 0] as [number, number, number],
                speed: 0.25,
              },
            ]
          : [];

      for (const orb of rings) {
        const orbGeo = new THREE.TorusGeometry(orb.radius, orb.tube, 14, 72);
        const orbMat = new THREE.MeshBasicMaterial({
          color: orb.color,
          transparent: true,
          opacity: orb.opacity,
        });
        const orbMesh = new THREE.Mesh(orbGeo, orbMat);
        orbMesh.rotation.set(orb.tilt[0], orb.tilt[1], orb.tilt[2]);
        nodeGroup.add(orbMesh);
        animatedOrbitals.push({ mesh: orbMesh, speed: orb.speed });
      }

      scene.add(nodeGroup);
    }

    // Build Edges + Flowing Light Particles
    interface FlowParticle {
      mesh: THREE.Mesh;
      curve: THREE.Curve<THREE.Vector3>;
      speed: number;
      offset: number;
      reverse: boolean;
    }
    const flowParticles: FlowParticle[] = [];
    const edgeMidpoints = new Map<string, THREE.Vector3>();
    const particleGeo = new THREE.SphereGeometry(0.085, 12, 12);

    for (const edge of doc.edges) {
      const fromNode = nodeMap.get(edge.from);
      const toNode = nodeMap.get(edge.to);
      if (!fromNode || !toNode) continue;

      const fromPos = new THREE.Vector3(...fromNode.position);
      const toPos = new THREE.Vector3(...toNode.position);
      const curve = buildEdgeCurve(fromPos, toPos, edge);
      edgeMidpoints.set(edge.id, curve.getPoint(0.5));

      if (edge.dashed) {
        const pts = curve.getPoints(40);
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const lineMat = new THREE.LineDashedMaterial({
          color: edge.color,
          dashSize: 0.22,
          gapSize: 0.14,
          transparent: true,
          opacity: edge.opacity,
        });
        const line = new THREE.Line(lineGeo, lineMat);
        line.computeLineDistances();
        line.userData = { entityType: "edge", id: edge.id };
        scene.add(line);
        interactiveMeshes.push(line);
      } else {
        const tubeGeo = new THREE.TubeGeometry(curve, 36, edge.radius, 10, false);
        const tubeMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(edge.color),
          emissive: new THREE.Color(edge.color),
          emissiveIntensity: edge.kind === "lightning" ? 1.4 : 0.55,
          roughness: 0.3,
          metalness: 0.2,
          transparent: true,
          opacity: edge.opacity,
        });
        const tube = new THREE.Mesh(tubeGeo, tubeMat);
        tube.userData = { entityType: "edge", id: edge.id };
        scene.add(tube);
        interactiveMeshes.push(tube);
      }

      // Flowing light beads
      if (edge.flowSpeed > 0) {
        const beadMat = new THREE.MeshBasicMaterial({
          color: edge.kind === "lightning" ? "#ffffff" : edge.color,
        });
        const count = edge.direction === "bidirectional" ? 2 : 1;
        for (let i = 0; i < count; i++) {
          const bead = new THREE.Mesh(particleGeo, beadMat);
          const reverse =
            edge.direction === "backward" ||
            (edge.direction === "bidirectional" && i === 1);
          scene.add(bead);
          flowParticles.push({
            mesh: bead,
            curve,
            speed: edge.flowSpeed * 0.22,
            offset: (i * 0.5 + Math.random() * 0.4) % 1,
            reverse,
          });
        }
      }
    }

    // Raycasting for click + hover
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const getHit = (event: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      return hits[0]?.object ?? null;
    };

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(
        e.clientX - pointerDownPos.x,
        e.clientY - pointerDownPos.y
      );
      if (dist > 6) return; // Was an orbit drag, not a click
      const hit = getHit(e);
      if (!hit) {
        onSelectRef.current(null);
        return;
      }
      const { entityType, id } = hit.userData as {
        entityType: "node" | "edge";
        id: string;
      };
      if (entityType === "node") {
        const found = doc.nodes.find((n) => n.id === id);
        if (found) onSelectRef.current({ type: "node", item: found });
      } else if (entityType === "edge") {
        const found = doc.edges.find((ed) => ed.id === id);
        if (found) onSelectRef.current({ type: "edge", item: found });
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      const hit = getHit(e);
      const hitId = hit ? (hit.userData.id as string) : null;
      renderer.domElement.style.cursor = hitId ? "pointer" : "grab";
      setHoveredId(hitId);
    };

    renderer.domElement.addEventListener("pointerdown", handlePointerDown);
    renderer.domElement.addEventListener("pointerup", handlePointerUp);
    renderer.domElement.addEventListener("pointermove", handlePointerMove);

    // Resize observer
    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Animation Loop
    let rafId = 0;
    let lastTime = performance.now();
    let labelFrameCounter = 0;

    const projectVec = new THREE.Vector3();

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      // Smooth camera view tween
      if (tweenRef.current?.active) {
        const t = Math.min(
          1,
          (now - tweenRef.current.startTime) / tweenRef.current.duration
        );
        const ease = 1 - Math.pow(1 - t, 3);
        camera.position.lerpVectors(
          tweenRef.current.fromPos,
          tweenRef.current.toPos,
          ease
        );
        controls.target.lerpVectors(
          tweenRef.current.fromTarget,
          tweenRef.current.toTarget,
          ease
        );
        if (t >= 1) tweenRef.current.active = false;
      }

      controls.update();

      // Layer visibility sync
      pillarsGroup.visible = layersRef.current.showPillars;
      worldsGroup.visible = layersRef.current.showWorlds;
      groupsGroup.visible = layersRef.current.showGroups;

      // Rotate orbitals & subtle node breathing
      for (const orb of animatedOrbitals) {
        orb.mesh.rotation.z += orb.speed * dt;
      }

      const sel = selectedRef.current;
      nodeMeshes.forEach((mesh, id) => {
        const isSel = sel?.type === "node" && sel.item.id === id;
        const targetScale = isSel ? 1.18 + Math.sin(now * 0.005) * 0.04 : 1.0;
        mesh.scale.lerp(
          new THREE.Vector3(targetScale, targetScale, targetScale),
          0.12
        );
      });

      // Animate flowing light particles
      const showFlow = layersRef.current.animateFlow;
      for (const fp of flowParticles) {
        fp.mesh.visible = showFlow;
        if (!showFlow) continue;
        fp.offset = (fp.offset + fp.speed * dt) % 1;
        const u = fp.reverse ? 1 - fp.offset : fp.offset;
        fp.curve.getPointAt(u, fp.mesh.position);
      }

      // Render with or without bloom
      if (layersRef.current.enableBloom) {
        bloomPass.strength = doc.scene.bloomStrength;
        composer.render();
      } else {
        renderer.render(scene, camera);
      }

      // Project 2D screen labels every 2 frames for smooth 30fps DOM updates without React thrash
      labelFrameCounter++;
      if (labelFrameCounter % 2 === 0 && container) {
        const w = container.clientWidth;
        const h = container.clientHeight;
        const nextLabels: ProjectedLabel[] = [];

        if (layersRef.current.showLabels) {
          for (const node of doc.nodes) {
            projectVec.set(
              node.position[0],
              node.position[1] + node.radius + 0.35,
              node.position[2]
            );
            projectVec.project(camera);
            const visible = projectVec.z < 1 && projectVec.z > -1;
            nextLabels.push({
              id: `node:${node.id}`,
              kind: "node",
              x: (projectVec.x * 0.5 + 0.5) * w,
              y: (-projectVec.y * 0.5 + 0.5) * h,
              visible,
              title: node.name,
              hebrew: node.hebrew,
              color: node.color,
              isSelected: sel?.type === "node" && sel.item.id === node.id,
            });
          }

          for (const ann of doc.annotations) {
            projectVec.set(...ann.position);
            projectVec.project(camera);
            const visible = projectVec.z < 1 && projectVec.z > -1;
            nextLabels.push({
              id: `ann:${ann.id}`,
              kind: "annotation",
              x: (projectVec.x * 0.5 + 0.5) * w,
              y: (-projectVec.y * 0.5 + 0.5) * h,
              visible,
              title: ann.text,
              hebrew: ann.hebrew,
              color: ann.color,
              isSelected: false,
            });
          }
        }

        if (layersRef.current.showPathLetters) {
          for (const edge of doc.edges) {
            if (!edge.hebrewLetter) continue;
            const mid = edgeMidpoints.get(edge.id);
            if (!mid) continue;
            projectVec.copy(mid).project(camera);
            const visible = projectVec.z < 1 && projectVec.z > -1;
            nextLabels.push({
              id: `edge:${edge.id}`,
              kind: "edge",
              x: (projectVec.x * 0.5 + 0.5) * w,
              y: (-projectVec.y * 0.5 + 0.5) * h,
              visible,
              title: edge.letterName,
              hebrew: edge.hebrewLetter,
              color: edge.color,
              isSelected: sel?.type === "edge" && sel.item.id === edge.id,
            });
          }
        }

        setLabels(nextLabels);
      }
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("pointerdown", handlePointerDown);
      renderer.domElement.removeEventListener("pointerup", handlePointerUp);
      renderer.domElement.removeEventListener("pointermove", handlePointerMove);
      controls.dispose();
      composer.dispose();
      renderer.dispose();
      glowTex.dispose();
    };
  }, [doc]);

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      <div ref={containerRef} className="h-full w-full" />

      {/* Crisp projected 2D overlay labels */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {labels.map((lbl) => {
          if (!lbl.visible) return null;

          if (lbl.kind === "annotation") {
            return (
              <div
                key={lbl.id}
                style={{
                  transform: `translate(-50%, -50%) translate(${lbl.x}px, ${lbl.y}px)`,
                }}
                className="absolute top-0 left-0 text-center"
              >
                <div
                  className="font-serif text-xs tracking-[0.2em] uppercase drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]"
                  style={{ color: lbl.color }}
                >
                  {lbl.title}
                </div>
                {layers.showHebrew && lbl.hebrew && (
                  <div className="text-sm text-gold-300/90 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
                    {lbl.hebrew}
                  </div>
                )}
              </div>
            );
          }

          if (lbl.kind === "edge") {
            const edgeId = lbl.id.replace("edge:", "");
            const edgeObj = doc.edges.find((e) => e.id === edgeId);
            return (
              <button
                key={lbl.id}
                type="button"
                onClick={() => edgeObj && onSelect({ type: "edge", item: edgeObj })}
                style={{
                  transform: `translate(-50%, -50%) translate(${lbl.x}px, ${lbl.y}px)`,
                  borderColor: lbl.isSelected ? "#f7e09b" : `${lbl.color}66`,
                }}
                className="pointer-events-auto absolute top-0 left-0 flex h-5 w-5 items-center justify-center rounded-full border bg-obsidian-950/80 text-[11px] font-semibold text-slate-100 backdrop-blur-sm transition hover:scale-125"
                title={lbl.title}
              >
                {lbl.hebrew}
              </button>
            );
          }

          const nodeId = lbl.id.replace("node:", "");
          const nodeObj = doc.nodes.find((n) => n.id === nodeId);
          const isHovered = hoveredId === nodeId;

          return (
            <button
              key={lbl.id}
              type="button"
              onClick={() => nodeObj && onSelect({ type: "node", item: nodeObj })}
              style={{
                transform: `translate(-50%, -100%) translate(${lbl.x}px, ${lbl.y}px)`,
              }}
              className={`pointer-events-auto absolute top-0 left-0 flex flex-col items-center rounded-md px-2 py-0.5 transition ${
                lbl.isSelected
                  ? "bg-obsidian-900/90 ring-1 ring-gold-400/80 shadow-lg shadow-gold-500/20"
                  : isHovered
                  ? "bg-obsidian-900/80 ring-1 ring-white/25"
                  : "bg-obsidian-950/45 hover:bg-obsidian-900/75"
              }`}
            >
              <span className="whitespace-nowrap text-[11px] font-semibold tracking-wide text-slate-100 drop-shadow">
                {lbl.title}
              </span>
              {layers.showHebrew && lbl.hebrew && (
                <span
                  className="text-xs font-medium leading-tight"
                  style={{ color: lbl.color }}
                >
                  {lbl.hebrew}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
