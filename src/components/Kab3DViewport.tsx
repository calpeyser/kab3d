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
  Kab3DFacet,
  Kab3DNode,
  Kab3DPartzuf,
  Kab3DView,
  NodeGeometry,
} from "@/lib/dsl";

export interface ViewportLayers {
  showLabels: boolean;
  showHebrew: boolean;
  showPartzufFrames: boolean;
  showKedushahStrata: boolean;
  showInternalLabels: boolean;
  showDepthAxis: boolean;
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
  | { type: "partzuf"; item: Kab3DPartzuf }
  | null;

interface Kab3DViewportProps {
  doc: Kab3DDocument;
  layers: ViewportLayers;
  selected: SelectedEntity;
  activeFacet: Kab3DFacet | null;
  activeView: Kab3DView | null;
  peelLevel: number;
  expandedPartzufIds: string[];
  onToggleExpandPartzuf: (partzufId: string) => void;
  onSelect: (entity: SelectedEntity) => void;
}

interface ProjectedLabel {
  id: string;
  kind: "node" | "edge" | "annotation" | "partzuf" | "subpartzuf" | "axis" | "kedushah";
  x: number;
  y: number;
  visible: boolean;
  title: string;
  subtitle?: string;
  hebrew: string;
  color: string;
  isSelected: boolean;
  dimmed?: boolean;
  expanded?: boolean;
  isKlipah?: boolean;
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
      return new THREE.SphereGeometry(radius, 40, 40);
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
  activeFacet,
  activeView,
  peelLevel,
  expandedPartzufIds,
  onToggleExpandPartzuf,
  onSelect,
}: Kab3DViewportProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [labels, setLabels] = useState<ProjectedLabel[]>([]);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const layersRef = useRef(layers);
  layersRef.current = layers;

  const selectedRef = useRef(selected);
  selectedRef.current = selected;

  const activeFacetRef = useRef(activeFacet);
  activeFacetRef.current = activeFacet;

  const peelLevelRef = useRef(peelLevel);
  peelLevelRef.current = peelLevel;

  const expandedRef = useRef<Set<string>>(new Set(expandedPartzufIds));
  expandedRef.current = new Set(expandedPartzufIds);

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
  const lastDocIdRef = useRef<string | null>(null);

  // Smooth camera glide on activeView change
  useEffect(() => {
    if (!activeView || !cameraRef.current || !controlsRef.current) return;
    tweenRef.current = {
      active: true,
      startTime: performance.now(),
      duration: 780,
      fromPos: cameraRef.current.position.clone(),
      toPos: new THREE.Vector3(...activeView.position),
      fromTarget: controlsRef.current.target.clone(),
      toTarget: new THREE.Vector3(...activeView.target),
    };
  }, [activeView]);

  // Smooth camera glide when switching study facets
  useEffect(() => {
    if (!activeFacet || !cameraRef.current || !controlsRef.current) return;
    tweenRef.current = {
      active: true,
      startTime: performance.now(),
      duration: 820,
      fromPos: cameraRef.current.position.clone(),
      toPos: new THREE.Vector3(...activeFacet.camera.position),
      fromTarget: controlsRef.current.target.clone(),
      toTarget: new THREE.Vector3(...activeFacet.camera.target),
    };
  }, [activeFacet]);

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
        Math.min(doc.scene.fogDensity, 0.014)
      );
    }

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 240);
    const sameDoc = lastDocIdRef.current === doc.metadata.id;
    if (sameDoc && cameraRef.current) {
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
    renderer.toneMappingExposure = 1.02;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      Math.min(doc.scene.bloomStrength, 0.25),
      0.4,
      0.68
    );
    composer.addPass(bloomPass);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.5;
    controls.maxDistance = 68;
    if (sameDoc && controlsRef.current) {
      controls.target.copy(controlsRef.current.target);
    } else {
      controls.target.set(...doc.scene.initialCamera.target);
    }
    controls.update();
    controlsRef.current = controls;
    lastDocIdRef.current = doc.metadata.id;

    // Balanced museum/architectural studio lighting
    const hemiLight = new THREE.HemisphereLight(
      0xf6f1e7,
      0x1e222d,
      Math.max(0.9, doc.scene.ambientLight)
    );
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff6e5, 1.45);
    keyLight.position.set(10, 16, 14);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xd6dfed, 0.6);
    fillLight.position.set(-12, 4, 8);
    scene.add(fillLight);

    const backLight = new THREE.DirectionalLight(0xe5d8c0, 0.55);
    backLight.position.set(0, -6, -14);
    scene.add(backLight);

    if (doc.scene.stars) {
      const starCount = 300;
      const positions = new Float32Array(starCount * 3);
      for (let i = 0; i < starCount; i++) {
        const r = 35 + Math.random() * 55;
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
        opacity: 0.25,
        depthWrite: false,
      });
      scene.add(new THREE.Points(starGeo, starMat));
    }

    if (doc.scene.showGrid) {
      const grid = new THREE.GridHelper(22, 22, 0x2b303d, 0x1b1f29);
      grid.position.y = -9.5;
      scene.add(grid);
    }

    const pillarsGroup = new THREE.Group();
    const worldsGroup = new THREE.Group();
    const groupsGroup = new THREE.Group();
    const partzufFramesGroup = new THREE.Group();
    const depthAxisGroup = new THREE.Group();
    const kedushahGroup = new THREE.Group();
    scene.add(
      pillarsGroup,
      worldsGroup,
      groupsGroup,
      partzufFramesGroup,
      depthAxisGroup,
      kedushahGroup
    );

    // Build Horizontal Kedushah Metric Strata & Klipah Outer-Lower Periphery
    for (const level of doc.kedushahLevels) {
      const segs = 96;
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= segs; i++) {
        const ang = (i / segs) * Math.PI * 2;
        pts.push(
          new THREE.Vector3(
            Math.cos(ang) * level.radius,
            level.y,
            Math.sin(ang) * level.radius
          )
        );
      }
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      if (level.isKlipahZone) {
        const lineMat = new THREE.LineDashedMaterial({
          color: level.color,
          dashSize: 0.35,
          gapSize: 0.22,
          transparent: true,
          opacity: 0.72,
        });
        const line = new THREE.Line(lineGeo, lineMat);
        line.computeLineDistances();
        kedushahGroup.add(line);

        // Subtle outer Klipah band ring
        const bandGeo = new THREE.RingGeometry(level.radius - 0.55, level.radius + 0.55, 84);
        const bandMat = new THREE.MeshBasicMaterial({
          color: level.color,
          transparent: true,
          opacity: 0.08,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const band = new THREE.Mesh(bandGeo, bandMat);
        band.rotation.x = -Math.PI / 2;
        band.position.y = level.y;
        kedushahGroup.add(band);
      } else {
        const lineMat = new THREE.LineBasicMaterial({
          color: level.color,
          transparent: true,
          opacity: 0.2,
        });
        kedushahGroup.add(new THREE.Line(lineGeo, lineMat));
      }
    }

    // Track which nodes are inter-Partzuf Hitlabshut/Zivug junction endpoints
    const junctionNodeIds = new Set<string>();
    for (const e of doc.edges) {
      if (e.scope !== "intra_partzuf") {
        junctionNodeIds.add(e.from);
        junctionNodeIds.add(e.to);
      }
    }

    // Back-to-Front Depth Axis guide (-Z Achorayim <-> +Z Panim)
    const zaPartzuf = doc.partzufim.find((p) => p.role === "zeir_anpin");
    const depthAxisY = zaPartzuf ? zaPartzuf.origin[1] : -4.6;
    const axisPts = [
      new THREE.Vector3(0, depthAxisY, -5.8),
      new THREE.Vector3(0, depthAxisY, 5.8),
    ];
    const axisLineGeo = new THREE.BufferGeometry().setFromPoints(axisPts);
    const axisLineMat = new THREE.LineDashedMaterial({
      color: 0xb89b5e,
      dashSize: 0.24,
      gapSize: 0.16,
      transparent: true,
      opacity: 0.65,
    });
    const axisLine = new THREE.Line(axisLineGeo, axisLineMat);
    axisLine.computeLineDistances();
    depthAxisGroup.add(axisLine);

    const arrowConeGeo = new THREE.ConeGeometry(0.14, 0.36, 12);
    const frontCone = new THREE.Mesh(
      arrowConeGeo,
      new THREE.MeshBasicMaterial({ color: 0x69a6b8 })
    );
    frontCone.rotation.x = Math.PI / 2;
    frontCone.position.set(0, depthAxisY, 5.8);
    depthAxisGroup.add(frontCone);

    const backCone = new THREE.Mesh(
      arrowConeGeo,
      new THREE.MeshBasicMaterial({ color: 0x9d7eb0 })
    );
    backCone.rotation.x = -Math.PI / 2;
    backCone.position.set(0, depthAxisY, -5.8);
    depthAxisGroup.add(backCone);

    // Build Pillars
    const yValues = doc.nodes.map((n) => n.position[1]);
    const minY = yValues.length ? Math.min(...yValues) - 1.8 : -8;
    const maxY = yValues.length ? Math.max(...yValues) + 1.8 : 8;
    const pillarHeight = Math.max(10, maxY - minY);
    const pillarCenterY = (minY + maxY) / 2;

    for (const pillar of doc.pillars) {
      if (!pillar.visible) continue;
      const geo = new THREE.CylinderGeometry(0.012, 0.012, pillarHeight, 8, 1, true);
      const mat = new THREE.MeshBasicMaterial({
        color: pillar.color,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pillar.x, pillarCenterY, -0.5);
      pillarsGroup.add(mesh);
    }

    // Build Worlds
    for (const world of doc.worlds) {
      if (!world.visible) continue;
      const discGeo = new THREE.CircleGeometry(world.radius, 72);
      const discMat = new THREE.MeshBasicMaterial({
        color: world.color,
        transparent: true,
        opacity: Math.min(0.04, world.opacity * 0.25),
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const disc = new THREE.Mesh(discGeo, discMat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = world.y;
      worldsGroup.add(disc);

      const ringGeo = new THREE.RingGeometry(
        world.radius - 0.024,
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

    // Build Partzuf Architectural Envelopes (Concentric Cylinders, Back/Front Arcs, or Boxes)
    interface PartzufFrameVisual {
      id: string;
      rank: number;
      group: THREE.Group;
      lineMats: THREE.LineBasicMaterial[];
      fillMat: THREE.MeshBasicMaterial;
      baseOpacity: number;
    }
    const partzufVisuals: PartzufFrameVisual[] = [];
    const partzufRankMap = new Map<string, number>();

    for (const partzuf of doc.partzufim) {
      partzufRankMap.set(partzuf.id, partzuf.rank);
      if (!partzuf.showFrame) continue;

      const pGroup = new THREE.Group();
      pGroup.position.set(...partzuf.origin);
      const lineMats: THREE.LineBasicMaterial[] = [];

      const fillMat = new THREE.MeshBasicMaterial({
        color: partzuf.color,
        transparent: true,
        opacity: Math.min(0.055, partzuf.opacity * 0.36),
        side: THREE.DoubleSide,
        depthWrite: false,
      });

      const env = partzuf.envelope ?? "cylinder";
      const r = partzuf.shellRadius ?? Math.max(partzuf.bounds[0], partzuf.bounds[2]) / 2;
      const h = partzuf.shellHeight ?? partzuf.bounds[1];

      if (env === "box") {
        const boxGeo = new THREE.BoxGeometry(
          partzuf.bounds[0],
          partzuf.bounds[1],
          partzuf.bounds[2]
        );
        const lineMat = new THREE.LineBasicMaterial({
          color: partzuf.color,
          transparent: true,
          opacity: Math.min(0.42, partzuf.opacity * 2.5),
        });
        lineMats.push(lineMat);
        pGroup.add(new THREE.LineSegments(new THREE.EdgesGeometry(boxGeo), lineMat));
        pGroup.add(new THREE.Mesh(boxGeo, fillMat));
      } else {
        const arcLen = env === "cylinder" ? Math.PI * 2 : Math.PI * 0.82;
        const thetaStart =
          env === "arc_back"
            ? Math.PI - arcLen / 2
            : env === "arc_front"
            ? -arcLen / 2
            : 0;

        // Open-ended concentric translucent shell wall
        const cylGeo = new THREE.CylinderGeometry(
          r,
          r,
          h,
          env === "cylinder" ? 64 : 36,
          1,
          true,
          thetaStart,
          arcLen
        );
        pGroup.add(new THREE.Mesh(cylGeo, fillMat));

        // Crisp top & bottom architectural rim arcs (dashed for outer Klipah rings)
        const isKlipahShell = partzuf.domain === "klipah";
        const rimLineMat = isKlipahShell
          ? new THREE.LineDashedMaterial({
              color: partzuf.color,
              dashSize: 0.35,
              gapSize: 0.2,
              transparent: true,
              opacity: Math.min(0.65, partzuf.opacity * 3.6),
            })
          : new THREE.LineBasicMaterial({
              color: partzuf.color,
              transparent: true,
              opacity: Math.min(0.55, partzuf.opacity * 3.2),
            });
        lineMats.push(rimLineMat);

        const segs = env === "cylinder" ? 72 : 40;
        for (const yOff of [h / 2, -h / 2]) {
          const pts: THREE.Vector3[] = [];
          for (let i = 0; i <= segs; i++) {
            const ang = thetaStart + (i / segs) * arcLen;
            pts.push(new THREE.Vector3(Math.sin(ang) * r, yOff, Math.cos(ang) * r));
          }
          const rimGeo = new THREE.BufferGeometry().setFromPoints(pts);
          const rimLine = new THREE.Line(rimGeo, rimLineMat);
          if (isKlipahShell) rimLine.computeLineDistances();
          pGroup.add(rimLine);
        }

        // Subtle vertical meridian ribs (2 for arcs, 4 for full cylinders)
        const ribMat = new THREE.LineBasicMaterial({
          color: partzuf.color,
          transparent: true,
          opacity: Math.min(0.24, partzuf.opacity * 1.6),
        });
        lineMats.push(ribMat);
        const ribAngles =
          env === "cylinder"
            ? [0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2]
            : [thetaStart, thetaStart + arcLen / 2, thetaStart + arcLen];
        for (const ang of ribAngles) {
          const rx = Math.sin(ang) * r;
          const rz = Math.cos(ang) * r;
          const ribGeo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(rx, h / 2, rz),
            new THREE.Vector3(rx, -h / 2, rz),
          ]);
          pGroup.add(new THREE.Line(ribGeo, ribMat));
        }
      }

      partzufFramesGroup.add(pGroup);
      partzufVisuals.push({
        id: partzuf.id,
        rank: partzuf.rank,
        group: pGroup,
        lineMats,
        fillMat,
        baseOpacity: partzuf.opacity,
      });
    }

    const nodeMap = new Map<string, Kab3DNode>();
    for (const n of doc.nodes) nodeMap.set(n.id, n);

    // Build Group Hulls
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
      }
    }

    // Build Nodes
    const interactiveMeshes: THREE.Object3D[] = [];
    const animatedOrbitals: { mesh: THREE.Object3D; speed: number }[] = [];
    interface NodeVisual {
      node: Kab3DNode;
      mesh: THREE.Mesh;
      mat: THREE.MeshStandardMaterial;
    }
    const nodeVisuals: NodeVisual[] = [];

    for (const node of doc.nodes) {
      const nodeGroup = new THREE.Group();
      nodeGroup.position.set(...node.position);

      const geo = createNodeGeometry(node.geometry, node.radius);
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(node.color),
        emissive: new THREE.Color(node.emissive),
        emissiveIntensity: Math.min(0.22, node.emissiveIntensity * 0.28),
        roughness: 0.46,
        metalness: 0.14,
        transparent: true,
        opacity: node.opacity,
        wireframe: node.wireframe,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData = { entityType: "node", id: node.id };
      nodeGroup.add(mesh);
      interactiveMeshes.push(mesh);
      nodeVisuals.push({ node, mesh, mat });

      const rings =
        node.orbitals.length > 0
          ? node.orbitals
          : node.geometry === "ringed_sphere" && !node.partzufId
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
          72
        );
        const orbMat = new THREE.MeshStandardMaterial({
          color: orb.color,
          roughness: 0.45,
          metalness: 0.45,
          transparent: true,
          opacity: Math.min(0.42, orb.opacity * 0.72),
        });
        const orbMesh = new THREE.Mesh(orbGeo, orbMat);
        orbMesh.rotation.set(orb.tilt[0], orb.tilt[1], orb.tilt[2]);
        nodeGroup.add(orbMesh);
        animatedOrbitals.push({ mesh: orbMesh, speed: orb.speed * 0.25 });
      }

      scene.add(nodeGroup);
    }

    // Build Edges
    interface EdgeVisual {
      edge: Kab3DEdge;
      mat: THREE.Material & { opacity: number };
      baseOpacity: number;
    }
    const edgeVisuals: EdgeVisual[] = [];

    interface FlowParticle {
      edge: Kab3DEdge;
      mesh: THREE.Mesh;
      curve: THREE.Curve<THREE.Vector3>;
      speed: number;
      offset: number;
      reverse: boolean;
    }
    const flowParticles: FlowParticle[] = [];
    const edgeMidpoints = new Map<string, THREE.Vector3>();
    const particleGeo = new THREE.SphereGeometry(0.045, 10, 10);

    for (const edge of doc.edges) {
      const fromNode = nodeMap.get(edge.from);
      const toNode = nodeMap.get(edge.to);
      if (!fromNode || !toNode) continue;

      const fromPos = new THREE.Vector3(...fromNode.position);
      const toPos = new THREE.Vector3(...toNode.position);
      const curve = buildEdgeCurve(fromPos, toPos, edge);
      edgeMidpoints.set(edge.id, curve.getPoint(0.5));

      const isInter = edge.scope !== "intra_partzuf";

      if (edge.dashed) {
        const pts = curve.getPoints(40);
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const baseOpacity = Math.min(0.68, edge.opacity * 0.85);
        const lineMat = new THREE.LineDashedMaterial({
          color: edge.color,
          dashSize: 0.2,
          gapSize: 0.14,
          transparent: true,
          opacity: baseOpacity,
        });
        const line = new THREE.Line(lineGeo, lineMat);
        line.computeLineDistances();
        line.userData = { entityType: "edge", id: edge.id };
        scene.add(line);
        interactiveMeshes.push(line);
        edgeVisuals.push({ edge, mat: lineMat, baseOpacity });
      } else {
        const tubeGeo = new THREE.TubeGeometry(
          curve,
          isInter ? 32 : 12,
          Math.max(0.014, edge.radius * (isInter ? 0.78 : 0.6)),
          8,
          false
        );
        const baseOpacity = Math.min(0.88, edge.opacity * 0.92);
        const tubeMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(edge.color),
          emissive: new THREE.Color(edge.color),
          emissiveIntensity: isInter ? 0.14 : 0.05,
          roughness: 0.52,
          metalness: 0.25,
          transparent: true,
          opacity: baseOpacity,
        });
        const tube = new THREE.Mesh(tubeGeo, tubeMat);
        tube.userData = { entityType: "edge", id: edge.id };
        scene.add(tube);
        interactiveMeshes.push(tube);
        edgeVisuals.push({ edge, mat: tubeMat, baseOpacity });
      }

      if (edge.flowSpeed > 0 && isInter) {
        const beadMat = new THREE.MeshBasicMaterial({
          color: edge.color,
          transparent: true,
          opacity: 0.8,
        });
        const count = edge.direction === "bidirectional" ? 2 : 1;
        for (let i = 0; i < count; i++) {
          const bead = new THREE.Mesh(particleGeo, beadMat);
          const reverse =
            edge.direction === "backward" ||
            (edge.direction === "bidirectional" && i === 1);
          scene.add(bead);
          flowParticles.push({
            edge,
            mesh: bead,
            curve,
            speed: edge.flowSpeed * 0.12,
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

      const curLayers = layersRef.current;
      const curFacet = activeFacetRef.current;
      const sel = selectedRef.current;

      pillarsGroup.visible = curLayers.showPillars;
      worldsGroup.visible = curLayers.showWorlds;
      groupsGroup.visible = curLayers.showGroups;
      partzufFramesGroup.visible = curLayers.showPartzufFrames;
      kedushahGroup.visible = curLayers.showKedushahStrata;
      const showDepth =
        doc.partzufim.some((p) => p.orientation === "back" || p.orientation === "front") &&
        (curLayers.showDepthAxis || Boolean(curFacet?.showDepthAxis));
      depthAxisGroup.visible = showDepth;

      // Active facet highlight sets + Garment Peel level + Expanded Partzufim
      const maxRank = peelLevelRef.current;
      const expandedSet = expandedRef.current;
      const hasPartzufim = doc.partzufim.length > 0;
      const isPartzufPeeled = (pid?: string) => {
        if (!pid) return false;
        const r = partzufRankMap.get(pid);
        return typeof r === "number" && r > maxRank;
      };
      const isPartzufExpanded = (pid?: string) => {
        if (!pid) return true;
        return expandedSet.has(pid) || curLayers.showInternalLabels;
      };

      const hlPartzufs =
        curFacet && curFacet.highlightPartzufIds.length > 0
          ? new Set(curFacet.highlightPartzufIds)
          : null;
      const hlScopes =
        curFacet && curFacet.highlightEdgeScopes.length > 0
          ? new Set(curFacet.highlightEdgeScopes)
          : null;

      // Update Partzuf shell visibility & opacity
      for (const pv of partzufVisuals) {
        const peeled = pv.rank > maxRank;
        pv.group.visible = !peeled;
        if (peeled) continue;
        const active = !hlPartzufs || hlPartzufs.has(pv.id);
        const isSel = sel?.type === "partzuf" && sel.item.id === pv.id;
        for (const lm of pv.lineMats) {
          lm.opacity = isSel
            ? 0.85
            : active
            ? Math.min(0.5, pv.baseOpacity * 3.0)
            : 0.08;
        }
        pv.fillMat.opacity = active ? Math.min(0.055, pv.baseOpacity * 0.36) : 0.01;
      }

      // Update Node visibility, opacity & selection scale
      // When a Partzuf is collapsed, show only its inter-Partzuf junction nodes cleanly;
      // clicking the Partzuf opens all 10 internal Sephirot!
      for (const nv of nodeVisuals) {
        const peeled = isPartzufPeeled(nv.node.partzufId);
        const isJunction = junctionNodeIds.has(nv.node.id);
        const expanded = isPartzufExpanded(nv.node.partzufId);
        const visibleInLod = !hasPartzufim || !nv.node.partzufId || expanded || isJunction;
        nv.mesh.visible = !peeled && visibleInLod;
        if (!nv.mesh.visible) continue;
        const active =
          !hlPartzufs || !nv.node.partzufId || hlPartzufs.has(nv.node.partzufId);
        nv.mat.opacity = active ? nv.node.opacity : 0.12;
        const isSel = sel?.type === "node" && sel.item.id === nv.node.id;
        const targetScale = isSel ? 1.25 : isJunction && !expanded ? 1.12 : 1.0;
        nv.mesh.scale.lerp(
          new THREE.Vector3(targetScale, targetScale, targetScale),
          0.14
        );
      }

      // Update Edge opacity & peel/collapse hiding
      for (const ev of edgeVisuals) {
        const e = ev.edge;
        const peeled =
          isPartzufPeeled(e.fromPartzuf) || isPartzufPeeled(e.toPartzuf);
        const isIntraCollapsed =
          e.scope === "intra_partzuf" && !isPartzufExpanded(e.fromPartzuf);
        if (peeled || isIntraCollapsed) {
          ev.mat.opacity = 0;
          continue;
        }
        const partzufMatch =
          !hlPartzufs ||
          ((!e.fromPartzuf || hlPartzufs.has(e.fromPartzuf)) &&
            (!e.toPartzuf || hlPartzufs.has(e.toPartzuf)));
        const scopeMatch = !hlScopes || hlScopes.has(e.scope);
        const active = partzufMatch && scopeMatch;
        ev.mat.opacity = active ? ev.baseOpacity : partzufMatch ? 0.14 : 0.05;
      }

      for (const orb of animatedOrbitals) {
        orb.mesh.rotation.z += orb.speed * dt;
      }

      const showFlow = curLayers.animateFlow;
      for (const fp of flowParticles) {
        const peeled =
          isPartzufPeeled(fp.edge.fromPartzuf) ||
          isPartzufPeeled(fp.edge.toPartzuf);
        const partzufMatch =
          !peeled &&
          (!hlPartzufs ||
            ((!fp.edge.fromPartzuf || hlPartzufs.has(fp.edge.fromPartzuf)) &&
              (!fp.edge.toPartzuf || hlPartzufs.has(fp.edge.toPartzuf))));
        fp.mesh.visible = showFlow && partzufMatch;
        if (!fp.mesh.visible) continue;
        fp.offset = (fp.offset + fp.speed * dt) % 1;
        const u = fp.reverse ? 1 - fp.offset : fp.offset;
        fp.curve.getPointAt(u, fp.mesh.position);
      }

      if (curLayers.enableBloom) {
        bloomPass.strength = Math.min(doc.scene.bloomStrength, 0.25);
        composer.render();
      } else {
        renderer.render(scene, camera);
      }

      // Project crisp 2D labels
      labelFrameCounter++;
      if (labelFrameCounter % 2 === 0 && container) {
        const w = container.clientWidth;
        const h = container.clientHeight;
        const nextLabels: ProjectedLabel[] = [];

        if (curLayers.showLabels) {
          // 1. Partzuf headers placed cleanly at the top rim along each shell's azimuth
          for (const p of doc.partzufim) {
            if (p.rank > maxRank) continue;
            const r = p.shellRadius ?? 0;
            const h = p.shellHeight ?? p.bounds[1];
            const az = ((p.azimuthDeg ?? 0) * Math.PI) / 180;
            const lx = p.origin[0] + (r > 1.15 ? Math.sin(az) * r : 0);
            const lz = p.origin[2] + (r > 1.15 ? Math.cos(az) * r : 0);
            projectVec.set(lx, p.origin[1] + h / 2 + 0.35, lz);
            projectVec.project(camera);
            const visible = projectVec.z < 1 && projectVec.z > -1;
            const dimmed = Boolean(hlPartzufs && !hlPartzufs.has(p.id));
            nextLabels.push({
              id: `partzuf:${p.id}`,
              kind: "partzuf",
              x: (projectVec.x * 0.5 + 0.5) * w,
              y: (-projectVec.y * 0.5 + 0.5) * h,
              visible,
              title: p.name,
              subtitle: p.persona,
              hebrew: p.hebrew,
              color: p.color,
              isSelected: sel?.type === "partzuf" && sel.item.id === p.id,
              dimmed,
              expanded: expandedSet.has(p.id),
            });

            // 1b. When this circle is expanded, project its constituent Sub-Partzufim along the shell!
            if (expandedSet.has(p.id) && p.subPartzufim.length > 0) {
              const subAngleOffset = p.azimuthDeg === 180 ? 210 : (p.azimuthDeg ?? 0) + 28;
              const subRad = (subAngleOffset * Math.PI) / 180;
              const sr = Math.max(1.2, r);
              for (const sub of p.subPartzufim) {
                projectVec.set(
                  p.origin[0] + Math.sin(subRad) * sr,
                  p.origin[1] + sub.yOffset,
                  p.origin[2] + Math.cos(subRad) * sr
                );
                projectVec.project(camera);
                const subVis = projectVec.z < 1 && projectVec.z > -1;
                nextLabels.push({
                  id: `sub:${p.id}:${sub.id}`,
                  kind: "subpartzuf",
                  x: (projectVec.x * 0.5 + 0.5) * w,
                  y: (-projectVec.y * 0.5 + 0.5) * h,
                  visible: subVis,
                  title: sub.name,
                  hebrew: sub.hebrew,
                  color: p.color,
                  isSelected: false,
                  dimmed,
                });
              }
            }
          }

          // 2. Node labels — show for expanded Partzufim, junction nodes in active facets, or selected node
          for (const node of doc.nodes) {
            if (isPartzufPeeled(node.partzufId)) continue;
            const isSel = sel?.type === "node" && sel.item.id === node.id;
            const isPartzufNode = Boolean(node.partzufId);
            const inHighlight =
              !hlPartzufs || !node.partzufId || hlPartzufs.has(node.partzufId);
            const expanded = isPartzufExpanded(node.partzufId);
            const isJunction = junctionNodeIds.has(node.id);

            const shouldShowNodeLabel =
              !hasPartzufim ||
              !isPartzufNode ||
              isSel ||
              expanded ||
              (isJunction && Boolean(curFacet?.showInternalLabels) && inHighlight);

            if (!shouldShowNodeLabel) continue;

            projectVec.set(
              node.position[0],
              node.position[1] + node.radius + 0.24,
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
              isSelected: isSel,
              dimmed: !inHighlight,
            });
          }

          // 3b. Kedushah Horizontal Strata Callouts (right edge of each stratum ring)
          if (curLayers.showKedushahStrata) {
            for (const level of doc.kedushahLevels) {
              projectVec.set(level.radius + 0.35, level.y, 0);
              projectVec.project(camera);
              const visible = projectVec.z < 1 && projectVec.z > -1;
              nextLabels.push({
                id: `ked:${level.id}`,
                kind: "kedushah",
                x: (projectVec.x * 0.5 + 0.5) * w,
                y: (-projectVec.y * 0.5 + 0.5) * h,
                visible,
                title: level.name,
                hebrew: level.hebrew,
                color: level.color,
                isSelected: false,
                isKlipah: level.isKlipahZone,
              });
            }
          }

          // 3. Annotations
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

        // 4. Depth Axis Endpoint Labels (Back / Achorayim <-> Front / Panim)
        if (showDepth) {
          const backVec = new THREE.Vector3(0, depthAxisY - 0.35, -5.8).project(camera);
          nextLabels.push({
            id: "axis:back",
            kind: "axis",
            x: (backVec.x * 0.5 + 0.5) * w,
            y: (-backVec.y * 0.5 + 0.5) * h,
            visible: backVec.z < 1 && backVec.z > -1,
            title: "BACK • ACHORAYIM (Leah)",
            hebrew: "אחוריים",
            color: "#9d7eb0",
            isSelected: false,
          });

          const frontVec = new THREE.Vector3(0, depthAxisY - 0.35, 5.8).project(camera);
          nextLabels.push({
            id: "axis:front",
            kind: "axis",
            x: (frontVec.x * 0.5 + 0.5) * w,
            y: (-frontVec.y * 0.5 + 0.5) * h,
            visible: frontVec.z < 1 && frontVec.z > -1,
            title: "FRONT • PANIM (Rachel / Malchus)",
            hebrew: "פנים",
            color: "#69a6b8",
            isSelected: false,
          });
        }

        // 5. Path Hebrew letters
        if (curLayers.showPathLetters) {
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

          if (lbl.kind === "axis") {
            return (
              <div
                key={lbl.id}
                style={{
                  transform: `translate(-50%, 0%) translate(${lbl.x}px, ${lbl.y}px)`,
                  borderColor: `${lbl.color}66`,
                }}
                className="absolute top-0 left-0 rounded-md border bg-stone-950/85 px-2 py-0.5 text-center backdrop-blur-sm"
              >
                <div
                  className="whitespace-nowrap text-[10px] font-semibold tracking-wider"
                  style={{ color: lbl.color }}
                >
                  {lbl.title}
                </div>
                {layers.showHebrew && (
                  <div className="text-[10px] text-stone-400">{lbl.hebrew}</div>
                )}
              </div>
            );
          }

          if (lbl.kind === "kedushah") {
            return (
              <div
                key={lbl.id}
                style={{
                  transform: `translate(0%, -50%) translate(${lbl.x}px, ${lbl.y}px)`,
                  borderColor: lbl.isKlipah ? `${lbl.color}99` : `${lbl.color}40`,
                }}
                className={`absolute top-0 left-0 rounded border px-1.5 py-0.5 backdrop-blur-sm ${
                  lbl.isKlipah ? "bg-red-950/80" : "bg-stone-950/65"
                }`}
              >
                <div
                  className="whitespace-nowrap text-[9px] font-medium tracking-wide"
                  style={{ color: lbl.color }}
                >
                  {lbl.title}
                </div>
              </div>
            );
          }

          if (lbl.kind === "subpartzuf") {
            return (
              <div
                key={lbl.id}
                style={{
                  transform: `translate(-50%, -50%) translate(${lbl.x}px, ${lbl.y}px)`,
                  borderColor: `${lbl.color}80`,
                  opacity: lbl.dimmed ? 0.25 : 0.95,
                }}
                className="absolute top-0 left-0 rounded border bg-stone-950/88 px-2 py-0.5 text-center backdrop-blur-sm"
              >
                <div
                  className="whitespace-nowrap font-serif text-[10px] font-semibold"
                  style={{ color: lbl.color }}
                >
                  {lbl.title}
                </div>
                {layers.showHebrew && lbl.hebrew && (
                  <div className="whitespace-nowrap text-[10px] text-stone-300">
                    {lbl.hebrew}
                  </div>
                )}
              </div>
            );
          }

          if (lbl.kind === "partzuf") {
            const pId = lbl.id.replace("partzuf:", "");
            const pObj = doc.partzufim.find((p) => p.id === pId);
            return (
              <button
                key={lbl.id}
                type="button"
                onClick={() => {
                  if (!pObj) return;
                  onToggleExpandPartzuf(pObj.id);
                  onSelect({ type: "partzuf", item: pObj });
                }}
                style={{
                  transform: `translate(-50%, -100%) translate(${lbl.x}px, ${lbl.y}px)`,
                  opacity: lbl.dimmed ? 0.25 : 1,
                }}
                className={`pointer-events-auto absolute top-0 left-0 flex flex-col items-center rounded-md border px-2.5 py-1 transition ${
                  lbl.isSelected || lbl.expanded
                    ? "border-gold-400 bg-stone-900/95 shadow-lg"
                    : "border-stone-700/70 bg-stone-950/80 hover:border-gold-500/60 hover:bg-stone-900/90"
                }`}
                title="Click to open/close internal 10 Sephirot"
              >
                <div className="flex items-center gap-1.5 whitespace-nowrap">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: lbl.color }}
                  />
                  <span className="font-serif text-[11px] font-semibold tracking-wide text-stone-100">
                    {lbl.title}
                  </span>
                  {layers.showHebrew && lbl.hebrew && (
                    <span className="text-[11px] text-stone-300">
                      {lbl.hebrew}
                    </span>
                  )}
                  <span className="rounded bg-white/10 px-1 text-[9px] text-gold-300">
                    {lbl.expanded ? "▾ 10" : "+10"}
                  </span>
                </div>
                {lbl.subtitle && (
                  <span className="whitespace-nowrap text-[9px] text-stone-400">
                    {lbl.subtitle}
                  </span>
                )}
              </button>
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
                opacity: lbl.dimmed ? 0.2 : 1,
              }}
              className={`pointer-events-auto absolute top-0 left-0 flex flex-col items-center rounded px-1.5 py-0.5 transition ${
                lbl.isSelected
                  ? "bg-stone-900/92 ring-1 ring-gold-400/75"
                  : isHovered
                  ? "bg-stone-900/85 ring-1 ring-stone-500/50"
                  : "bg-stone-950/55 hover:bg-stone-900/80"
              }`}
            >
              <span className="whitespace-nowrap font-serif text-[10px] font-medium tracking-wide text-stone-100">
                {lbl.title}
              </span>
              {layers.showHebrew && lbl.hebrew && (
                <span className="text-[10px] leading-tight text-stone-300">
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
