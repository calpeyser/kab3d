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
      return new THREE.OctahedronGeometry(radius * 1.08, 0);
    case "icosahedron":
      return new THREE.IcosahedronGeometry(radius * 1.04, 0);
    case "dodecahedron":
      return new THREE.DodecahedronGeometry(radius * 1.04, 0);
    case "torus":
      return new THREE.TorusGeometry(radius * 0.8, radius * 0.24, 24, 56);
    case "crystal": {
      const geo = new THREE.OctahedronGeometry(radius * 0.96, 0);
      geo.scale(0.84, 1.38, 0.84);
      return geo;
    }
    case "ringed_sphere":
    case "sphere":
    default:
      return new THREE.SphereGeometry(radius, 48, 48);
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
    const up =
      Math.abs(dir.clone().normalize().y) > 0.9
        ? new THREE.Vector3(1, 0, 0)
        : new THREE.Vector3(0, 1, 0);
    const perp1 = new THREE.Vector3().crossVectors(dir, up).normalize();
    const perp2 = new THREE.Vector3().crossVectors(dir, perp1).normalize();
    const amp = Math.max(
      0.22,
      new THREE.Vector3(...edge.curveOffset).length() || 0.3
    );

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

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(doc.scene.background);
    if (doc.scene.fogDensity > 0) {
      scene.fog = new THREE.FogExp2(
        doc.scene.fogColor,
        Math.min(doc.scene.fogDensity, 0.016)
      );
    }

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 200);
    if (cameraRef.current) {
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
    renderer.toneMappingExposure = 1.0;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    // Subtle optional bloom (only active when user enables it in Display Layers)
    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      Math.min(doc.scene.bloomStrength, 0.28),
      0.4,
      0.65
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

    // Warm, balanced gallery/studio lighting (replaces sci-fi colored point lights)
    const hemiLight = new THREE.HemisphereLight(
      0xf6f1e7,
      0x1e222d,
      Math.max(0.85, doc.scene.ambientLight)
    );
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff6e5, 1.45);
    keyLight.position.set(7, 12, 10);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xd6dfed, 0.55);
    fillLight.position.set(-9, 2, 7);
    scene.add(fillLight);

    const backLight = new THREE.DirectionalLight(0xe5d8c0, 0.45);
    backLight.position.set(0, -6, -10);
    scene.add(backLight);

    // Optional understated dust/stars only if explicitly enabled in DSL
    if (doc.scene.stars) {
      const starCount = 320;
      const positions = new Float32Array(starCount * 3);
      for (let i = 0; i < starCount; i++) {
        const r = 30 + Math.random() * 55;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
        positions[i * 3 + 2] = r * Math.cos(phi);
      }
      const starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const starMat = new THREE.PointsMaterial({
        size: 0.08,
        color: 0xd8d2c5,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      });
      scene.add(new THREE.Points(starGeo, starMat));
    }

    if (doc.scene.showGrid) {
      const grid = new THREE.GridHelper(18, 18, 0x2b303d, 0x1b1f29);
      grid.position.y = -5.5;
      scene.add(grid);
    }

    // Layer Groups
    const pillarsGroup = new THREE.Group();
    const worldsGroup = new THREE.Group();
    const groupsGroup = new THREE.Group();
    scene.add(pillarsGroup, worldsGroup, groupsGroup);

    // Build Pillars — fine architectural drafting lines
    const yValues = doc.nodes.map((n) => n.position[1]);
    const minY = yValues.length ? Math.min(...yValues) - 1.6 : -6;
    const maxY = yValues.length ? Math.max(...yValues) + 1.6 : 6;
    const pillarHeight = Math.max(9, maxY - minY);
    const pillarCenterY = (minY + maxY) / 2;

    for (const pillar of doc.pillars) {
      if (!pillar.visible) continue;
      const geo = new THREE.CylinderGeometry(0.012, 0.012, pillarHeight, 8, 1, true);
      const mat = new THREE.MeshBasicMaterial({
        color: pillar.color,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pillar.x, pillarCenterY, -0.5);
      pillarsGroup.add(mesh);
    }

    // Build Worlds — delicate antique astrolabe / drafting rings
    for (const world of doc.worlds) {
      if (!world.visible) continue;
      const discGeo = new THREE.CircleGeometry(world.radius, 72);
      const discMat = new THREE.MeshBasicMaterial({
        color: world.color,
        transparent: true,
        opacity: Math.min(0.045, world.opacity * 0.25),
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const disc = new THREE.Mesh(discGeo, discMat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = world.y;
      worldsGroup.add(disc);

      const ringGeo = new THREE.RingGeometry(
        world.radius - 0.022,
        world.radius,
        96
      );
      const ringMat = new THREE.MeshBasicMaterial({
        color: world.color,
        transparent: true,
        opacity: Math.min(0.32, world.opacity * 1.4),
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = world.y;
      worldsGroup.add(ring);
    }

    const nodeMap = new Map<string, Kab3DNode>();
    for (const n of doc.nodes) nodeMap.set(n.id, n);

    // Build Group Hulls — subtle parchment-like geometric planes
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
          opacity: Math.min(0.075, group.opacity * 0.65),
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        groupsGroup.add(new THREE.Mesh(triGeo, triMat));
      } else if (pts.length > 3) {
        const center = new THREE.Vector3();
        pts.forEach((p) => center.add(p));
        center.divideScalar(pts.length);
        const maxDist = Math.max(...pts.map((p) => p.distanceTo(center))) + 0.8;
        const hullGeo = new THREE.SphereGeometry(maxDist, 24, 24);
        const hullMat = new THREE.MeshBasicMaterial({
          color: group.color,
          transparent: true,
          opacity: Math.min(0.08, group.opacity * 0.45),
          wireframe: true,
          depthWrite: false,
        });
        const hull = new THREE.Mesh(hullGeo, hullMat);
        hull.position.copy(center);
        groupsGroup.add(hull);
      }
    }

    // Build Nodes — tactile carved mineral / ceramic / satin-brass aesthetic
    const interactiveMeshes: THREE.Object3D[] = [];
    const animatedOrbitals: { mesh: THREE.Object3D; speed: number }[] = [];
    const nodeMeshes = new Map<string, THREE.Mesh>();

    for (const node of doc.nodes) {
      const nodeGroup = new THREE.Group();
      nodeGroup.position.set(...node.position);

      const geo = createNodeGeometry(node.geometry, node.radius);
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(node.color),
        emissive: new THREE.Color(node.emissive),
        // Restrained internal warmth instead of sci-fi neon glow
        emissiveIntensity: Math.min(0.22, node.emissiveIntensity * 0.28),
        roughness: 0.46,
        metalness: 0.14,
        transparent: node.opacity < 1 || node.wireframe,
        opacity: node.opacity,
        wireframe: node.wireframe,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData = { entityType: "node", id: node.id };
      nodeGroup.add(mesh);
      interactiveMeshes.push(mesh);
      nodeMeshes.set(node.id, mesh);

      // Delicate brass/hairline rings (only subtle slow drift)
      const rings =
        node.orbitals.length > 0
          ? node.orbitals
          : node.geometry === "ringed_sphere"
          ? [
              {
                radius: node.radius * 1.38,
                tube: 0.011,
                color: "#c9a24b",
                opacity: 0.36,
                tilt: [1.35, 0.15, 0] as [number, number, number],
                speed: 0.06,
              },
            ]
          : [];

      for (const orb of rings) {
        const orbGeo = new THREE.TorusGeometry(
          orb.radius,
          Math.min(orb.tube, 0.013),
          14,
          80
        );
        const orbMat = new THREE.MeshStandardMaterial({
          color: orb.color,
          roughness: 0.45,
          metalness: 0.45,
          transparent: true,
          opacity: Math.min(0.45, orb.opacity * 0.72),
        });
        const orbMesh = new THREE.Mesh(orbGeo, orbMat);
        orbMesh.rotation.set(orb.tilt[0], orb.tilt[1], orb.tilt[2]);
        nodeGroup.add(orbMesh);
        animatedOrbitals.push({ mesh: orbMesh, speed: orb.speed * 0.25 });
      }

      scene.add(nodeGroup);
    }

    // Build Edges — refined architectural rods & hairline curves
    interface FlowParticle {
      mesh: THREE.Mesh;
      curve: THREE.Curve<THREE.Vector3>;
      speed: number;
      offset: number;
      reverse: boolean;
    }
    const flowParticles: FlowParticle[] = [];
    const edgeMidpoints = new Map<string, THREE.Vector3>();
    const particleGeo = new THREE.SphereGeometry(0.048, 12, 12);

    for (const edge of doc.edges) {
      const fromNode = nodeMap.get(edge.from);
      const toNode = nodeMap.get(edge.to);
      if (!fromNode || !toNode) continue;

      const fromPos = new THREE.Vector3(...fromNode.position);
      const toPos = new THREE.Vector3(...toNode.position);
      const curve = buildEdgeCurve(fromPos, toPos, edge);
      edgeMidpoints.set(edge.id, curve.getPoint(0.5));

      if (edge.dashed) {
        const pts = curve.getPoints(44);
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const lineMat = new THREE.LineDashedMaterial({
          color: edge.color,
          dashSize: 0.18,
          gapSize: 0.14,
          transparent: true,
          opacity: Math.min(0.6, edge.opacity * 0.8),
        });
        const line = new THREE.Line(lineGeo, lineMat);
        line.computeLineDistances();
        line.userData = { entityType: "edge", id: edge.id };
        scene.add(line);
        interactiveMeshes.push(line);
      } else {
        const tubeGeo = new THREE.TubeGeometry(
          curve,
          36,
          Math.max(0.016, edge.radius * 0.68),
          10,
          false
        );
        const tubeMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(edge.color),
          emissive: new THREE.Color(edge.color),
          emissiveIntensity: edge.kind === "lightning" ? 0.35 : 0.08,
          roughness: 0.55,
          metalness: 0.25,
          transparent: true,
          opacity: Math.min(0.85, edge.opacity * 0.92),
        });
        const tube = new THREE.Mesh(tubeGeo, tubeMat);
        tube.userData = { entityType: "edge", id: edge.id };
        scene.add(tube);
        interactiveMeshes.push(tube);
      }

      if (edge.flowSpeed > 0) {
        const beadMat = new THREE.MeshBasicMaterial({
          color: edge.kind === "lightning" ? "#f5e6c4" : edge.color,
          transparent: true,
          opacity: 0.78,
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
            speed: edge.flowSpeed * 0.11,
            offset: (i * 0.5 + Math.random() * 0.4) % 1,
            reverse,
          });
        }
      }
    }

    // Raycasting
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
      if (dist > 6) return;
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

    let rafId = 0;
    let lastTime = performance.now();
    let labelFrameCounter = 0;
    const projectVec = new THREE.Vector3();

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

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

      pillarsGroup.visible = layersRef.current.showPillars;
      worldsGroup.visible = layersRef.current.showWorlds;
      groupsGroup.visible = layersRef.current.showGroups;

      for (const orb of animatedOrbitals) {
        orb.mesh.rotation.z += orb.speed * dt;
      }

      const sel = selectedRef.current;
      nodeMeshes.forEach((mesh, id) => {
        const isSel = sel?.type === "node" && sel.item.id === id;
        const targetScale = isSel ? 1.12 : 1.0;
        mesh.scale.lerp(
          new THREE.Vector3(targetScale, targetScale, targetScale),
          0.12
        );
      });

      const showFlow = layersRef.current.animateFlow;
      for (const fp of flowParticles) {
        fp.mesh.visible = showFlow;
        if (!showFlow) continue;
        fp.offset = (fp.offset + fp.speed * dt) % 1;
        const u = fp.reverse ? 1 - fp.offset : fp.offset;
        fp.curve.getPointAt(u, fp.mesh.position);
      }

      if (layersRef.current.enableBloom) {
        bloomPass.strength = Math.min(doc.scene.bloomStrength, 0.28);
        composer.render();
      } else {
        renderer.render(scene, camera);
      }

      labelFrameCounter++;
      if (labelFrameCounter % 2 === 0 && container) {
        const w = container.clientWidth;
        const h = container.clientHeight;
        const nextLabels: ProjectedLabel[] = [];

        if (layersRef.current.showLabels) {
          for (const node of doc.nodes) {
            projectVec.set(
              node.position[0],
              node.position[1] + node.radius + 0.34,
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
    };
  }, [doc]);

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      <div ref={containerRef} className="h-full w-full" />

      {/* Understated classical projected labels */}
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
                <div className="font-serif text-[11px] tracking-[0.22em] uppercase text-stone-300/90">
                  {lbl.title}
                </div>
                {layers.showHebrew && lbl.hebrew && (
                  <div className="text-xs text-stone-400">{lbl.hebrew}</div>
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
                }}
                className={`pointer-events-auto absolute top-0 left-0 flex h-5 w-5 items-center justify-center rounded-full border text-[11px] font-medium transition hover:scale-115 ${
                  lbl.isSelected
                    ? "border-gold-400 bg-stone-900 text-gold-300"
                    : "border-stone-600/70 bg-stone-950/80 text-stone-300"
                }`}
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
              className={`pointer-events-auto absolute top-0 left-0 flex flex-col items-center rounded px-2 py-0.5 transition ${
                lbl.isSelected
                  ? "bg-stone-900/90 ring-1 ring-gold-400/70"
                  : isHovered
                  ? "bg-stone-900/80 ring-1 ring-stone-500/40"
                  : "bg-stone-950/40 hover:bg-stone-900/70"
              }`}
            >
              <span className="whitespace-nowrap font-serif text-[11px] font-medium tracking-wide text-stone-100">
                {lbl.title}
              </span>
              {layers.showHebrew && lbl.hebrew && (
                <span className="text-[11px] leading-tight text-stone-300">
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
