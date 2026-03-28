import {
  ArcRotateCamera,
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  GlowLayer,
  HemisphericLight,
  Mesh,
  MeshBuilder,
  Scene,
  Scalar,
  StandardMaterial,
  TransformNode,
  Vector3,
} from "@babylonjs/core";

import { creatureDefinitions } from "./data/creatures";
import { eraById, eraManifests } from "./data/eras";
import { resolveCaptureAttempt } from "./logic/captureLogic";
import {
  beginLocation,
  canEnterRift,
  completeMission,
  createNewTimeline,
  markIntroComplete,
  recordCapture,
} from "./logic/gameProgression";
import { validateGameData } from "./logic/manifestValidation";
import {
  createDefaultSaveState,
  loadSaveState,
  persistSaveState,
  resetSaveState,
  type StorageLike,
} from "./logic/saveStore";
import {
  canUpgrade,
  getDodgeCooldown,
  getDodgeDistance,
  getMovementMultiplier,
  getOxygenCapacity,
  getTarSlowMultiplier,
  purchaseUpgrade,
  upgradeDefinitions,
} from "./logic/upgradeLogic";
import type {
  CreatureDefinition,
  EraId,
  HazardType,
  LocationId,
  SaveState,
  UpgradeKey,
} from "./types";
import { OverlayUI, type UISnapshot } from "./ui/OverlayUI";

interface BrokenTimeMachineGameOptions {
  canvas: HTMLCanvasElement;
  overlayRoot: HTMLElement;
  storage: StorageLike;
}

type FlowMode = "menu" | "playing" | "pause" | "dialogue" | "upgrade" | "finale";

interface Bounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  groundY: number;
  underwater?: boolean;
}

interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface PlayerActor {
  root: TransformNode;
  velocity: Vector3;
  verticalVelocity: number;
  heading: number;
  grounded: boolean;
  oxygen: number;
  dodgeTimer: number;
  dodgeCooldown: number;
  dodgeDirection: Vector3;
  shotCooldown: number;
}

interface CreatureActor {
  id: string;
  definition: CreatureDefinition;
  root: TransformNode;
  mesh: Mesh;
  home: Vector3;
  patrolRadius: number;
  state: "idle" | "aggro" | "captured";
  wanderPhase: number;
  aggroTimer: number;
}

interface Interactable {
  id: string;
  label: string;
  prompt: string;
  mesh: TransformNode;
  radius: number;
  enabled: boolean;
  onInteract: () => void;
}

interface HazardArea {
  id: string;
  mesh: Mesh;
  type: HazardType;
  position: Vector3;
  radius: number;
  strength: number;
}

interface Projectile {
  mesh: Mesh;
  velocity: Vector3;
  life: number;
  targetId?: string;
  result: ReturnType<typeof resolveCaptureAttempt>;
}

interface DialogueState {
  title: string;
  lines: string[];
  index: number;
  returnMode: FlowMode;
  onClose?: () => void;
}

interface MissionState {
  eraId: EraId;
  optionalCaptures: number;
  partCollected: boolean;
  escapeActive: boolean;
  escapeTimer: number;
}

const PLAYER_RADIUS = 0.85;

function hexColor(hex: string): Color3 {
  return Color3.FromHexString(hex);
}

function vectorDistanceXZ(a: Vector3, b: Vector3): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dz * dz);
}

export class BrokenTimeMachineGame {
  private readonly canvas: HTMLCanvasElement;
  private readonly storage: StorageLike;
  private readonly engine: Engine;
  private readonly scene: Scene;
  private readonly camera: ArcRotateCamera;
  private readonly ui: OverlayUI;
  private readonly materialCache = new Map<string, StandardMaterial>();
  private readonly glow: GlowLayer;

  private saveState: SaveState = createDefaultSaveState();
  private mode: FlowMode = "menu";
  private activeLocation: LocationId = "lab_intro";
  private bounds: Bounds = {
    minX: -12,
    maxX: 12,
    minZ: -12,
    maxZ: 12,
    groundY: 1.05,
  };
  private worldRoot: TransformNode | null = null;
  private player: PlayerActor;
  private colliders: ColliderBox[] = [];
  private interactables: Interactable[] = [];
  private creatures: CreatureActor[] = [];
  private hazards: HazardArea[] = [];
  private projectiles: Projectile[] = [];
  private dialogue: DialogueState | null = null;
  private activeMission: MissionState | null = null;
  private currentPrompt: string | null = null;
  private inventoryOpen = false;
  private banner: { text: string; timeout: number } | null = null;
  private currentTime = 0;
  private highlightedTargetId: string | null = null;
  private lavaWall: Mesh | null = null;
  private mobileWarningDismissed = false;

  private readonly input = {
    held: new Set<string>(),
    pressed: new Set<string>(),
    pointerQueued: false,
  };

  constructor(options: BrokenTimeMachineGameOptions) {
    this.canvas = options.canvas;
    this.storage = options.storage;
    this.engine = new Engine(this.canvas, true, {
      preserveDrawingBuffer: true,
      stencil: true,
    });
    this.scene = new Scene(this.engine);
    this.scene.clearColor = new Color4(0.03, 0.04, 0.08, 1);
    this.scene.fogMode = Scene.FOGMODE_EXP2;
    this.scene.fogDensity = 0.012;
    this.scene.fogColor = new Color3(0.06, 0.08, 0.12);

    const skyLight = new HemisphericLight("sky-light", new Vector3(0.2, 1, 0.1), this.scene);
    skyLight.intensity = 0.95;
    const sun = new DirectionalLight("sun-light", new Vector3(-0.3, -1, 0.2), this.scene);
    sun.position = new Vector3(10, 18, -10);
    sun.intensity = 0.75;
    this.glow = new GlowLayer("btm-glow", this.scene, {
      blurKernelSize: 64,
    });
    this.glow.intensity = 0.55;

    this.player = this.createPlayer();
    this.camera = new ArcRotateCamera(
      "chase-camera",
      -Math.PI / 2,
      1.1,
      13,
      this.player.root.position,
      this.scene,
    );
    this.camera.lockedTarget = this.player.root;
    this.camera.lowerRadiusLimit = 10;
    this.camera.upperRadiusLimit = 14;
    this.camera.inputs.clear();

    this.ui = new OverlayUI({
      root: options.overlayRoot,
      onAction: (actionId) => this.handleAction(actionId),
    });

    this.mobileWarningDismissed = false;
    this.wireInput();
  }

  start(): void {
    try {
      validateGameData(eraManifests, creatureDefinitions);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown manifest validation failure.";
      this.mode = "menu";
      this.ui.render({
        locationLabel: "Boot Failure",
        objective: "The time stream rejected the data contracts.",
        missionLines: [message],
        prompt: null,
        banner: null,
        stats: [],
        inventoryOpen: false,
        inventoryLines: [],
        dialogue: null,
        sidePanel: {
          eyebrow: "Fatal Error",
          title: "Manifest validation failed",
          notes: [message],
          buttons: [],
        },
        upgradePanel: null,
        mobileWarning: null,
      });
      return;
    }

    this.saveState = loadSaveState(this.storage);
    this.mobileWarningDismissed = this.saveState.settings.desktopPromptDismissed;
    const initialLocation = this.saveState.introCompleted ? this.saveState.currentLocation : "lab_intro";
    this.loadLocation(initialLocation, { persist: false });
    this.mode = "menu";

    this.engine.runRenderLoop(() => {
      const delta = Math.min(this.engine.getDeltaTime() / 1000, 0.05);
      this.currentTime += delta;
      this.tick(delta);
      this.scene.render();
      this.input.pressed.clear();
      this.input.pointerQueued = false;
    });

    window.addEventListener("resize", () => this.engine.resize());
  }

  private tick(delta: number): void {
    if (this.consumePressed("Escape")) {
      if (this.mode === "dialogue") {
        this.advanceDialogue();
      } else if (this.inventoryOpen) {
        this.inventoryOpen = false;
      } else if (this.mode === "upgrade") {
        this.mode = "playing";
      } else if (this.mode === "playing") {
        this.mode = "pause";
      } else if (this.mode === "pause" || this.mode === "finale") {
        this.mode = "playing";
      }
    }

    if (this.mode === "dialogue" && (this.consumePressed("Enter") || this.consumePressed("Space") || this.consumePressed("KeyE"))) {
      this.advanceDialogue();
    }

    if (this.mode === "playing" && this.consumePressed("Tab")) {
      this.inventoryOpen = !this.inventoryOpen;
    }

    this.updateBanner(delta);
    this.updateAmbient(delta);
    this.updateProjectiles(delta);
    this.updateCreatures(delta);

    if (this.mode === "playing") {
      this.updatePlayer(delta);
      if (this.consumePressed("KeyE")) {
        this.tryInteract();
      }
      if (this.input.pointerQueued && this.saveState.hasBubbleGun) {
        this.fireBubble();
      }
    }

    this.updateCamera(delta);
    this.renderUi();
  }

  private wireInput(): void {
    window.addEventListener("keydown", (event) => {
      if (!this.input.held.has(event.code)) {
        this.input.pressed.add(event.code);
      }
      this.input.held.add(event.code);
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Tab"].includes(event.code)) {
        event.preventDefault();
      }
    });

    window.addEventListener("keyup", (event) => {
      this.input.held.delete(event.code);
    });

    window.addEventListener("blur", () => {
      this.input.held.clear();
      this.input.pressed.clear();
      this.input.pointerQueued = false;
    });

    this.canvas.addEventListener("pointerdown", () => {
      this.input.pointerQueued = true;
    });
  }

  private consumePressed(code: string): boolean {
    if (!this.input.pressed.has(code)) {
      return false;
    }
    this.input.pressed.delete(code);
    return true;
  }

  private persistState(): void {
    persistSaveState(this.storage, this.saveState);
  }

  private getMaterial(name: string, color: string, emissive = 0.12): StandardMaterial {
    const cacheKey = `${name}:${color}:${emissive}`;
    const cached = this.materialCache.get(cacheKey);
    if (cached) {
      return cached;
    }
    const material = new StandardMaterial(cacheKey, this.scene);
    material.diffuseColor = hexColor(color);
    material.emissiveColor = hexColor(color).scale(emissive);
    material.specularColor = new Color3(0.08, 0.08, 0.08);
    this.materialCache.set(cacheKey, material);
    return material;
  }

  private createPlayer(): PlayerActor {
    const root = new TransformNode("player-root", this.scene);

    const body = MeshBuilder.CreateCapsule(
      "player-body",
      {
        radius: 0.55,
        height: 1.7,
      },
      this.scene,
    );
    body.material = this.getMaterial("player-body", "#e7f27f", 0.14);
    body.position.y = 1.15;
    body.parent = root;

    const head = MeshBuilder.CreateSphere(
      "player-head",
      { diameter: 0.78 },
      this.scene,
    );
    head.position.y = 2.18;
    head.parent = root;
    head.material = this.getMaterial("player-head", "#ffd4a8", 0.1);

    const backpack = MeshBuilder.CreateBox(
      "player-pack",
      { width: 0.52, height: 0.6, depth: 0.3 },
      this.scene,
    );
    backpack.position = new Vector3(0, 1.2, -0.42);
    backpack.parent = root;
    backpack.material = this.getMaterial("player-pack", "#3d8ed0", 0.15);

    const shadow = MeshBuilder.CreateDisc(
      "player-shadow",
      { radius: 0.95, tessellation: 32 },
      this.scene,
    );
    shadow.rotation.x = Math.PI / 2;
    shadow.position.y = 0.03;
    shadow.parent = root;
    shadow.material = this.getMaterial("player-shadow", "#111111", 0.02);
    shadow.material.alpha = 0.35;

    root.position = new Vector3(0, 1.05, 0);

    return {
      root,
      velocity: Vector3.Zero(),
      verticalVelocity: 0,
      heading: 0,
      grounded: true,
      oxygen: getOxygenCapacity(this.saveState),
      dodgeTimer: 0,
      dodgeCooldown: 0,
      dodgeDirection: new Vector3(0, 0, 1),
      shotCooldown: 0,
    };
  }

  private clearWorld(): void {
    this.worldRoot?.dispose(false, true);
    this.worldRoot = new TransformNode("world-root", this.scene);
    this.colliders = [];
    this.interactables = [];
    this.creatures = [];
    this.hazards = [];
    this.projectiles = [];
    this.activeMission = null;
    this.highlightedTargetId = null;
    this.lavaWall = null;
  }

  private loadLocation(
    location: LocationId,
    options: {
      persist?: boolean;
      arrivalFrom?: EraId;
    } = {},
  ): void {
    this.clearWorld();
    this.activeLocation = location;
    this.currentPrompt = null;
    this.inventoryOpen = false;
    this.player.shotCooldown = 0;

    if (options.persist !== false) {
      this.saveState = beginLocation(this.saveState, location);
      this.persistState();
    }

    switch (location) {
      case "lab_intro":
        this.buildLabIntro();
        break;
      case "hub":
        this.buildHub(options.arrivalFrom);
        break;
      case "archean":
        this.buildEraMission("archean");
        break;
      case "cambrian":
        this.buildEraMission("cambrian");
        break;
      case "epilogue":
        this.buildHub("cambrian");
        break;
    }
  }

  private buildSkyDome(color: string, radius: number): void {
    const sky = MeshBuilder.CreateSphere(
      `sky-${this.activeLocation}`,
      { diameter: radius, sideOrientation: Mesh.BACKSIDE },
      this.scene,
    );
    sky.parent = this.worldRoot;
    const skyMaterial = this.getMaterial(`sky-${this.activeLocation}`, color, 0.22);
    skyMaterial.backFaceCulling = false;
    skyMaterial.disableLighting = true;
    sky.material = skyMaterial;
  }

  private placePlayer(position: Vector3): void {
    this.player.root.position.copyFrom(position);
    this.player.verticalVelocity = 0;
    this.player.velocity.setAll(0);
    this.player.grounded = true;
    this.player.oxygen = getOxygenCapacity(this.saveState);
  }

  private buildLabIntro(): void {
    this.scene.clearColor = new Color4(0.05, 0.03, 0.08, 1);
    this.scene.fogColor = new Color3(0.05, 0.04, 0.08);
    this.scene.fogDensity = 0.03;
    this.bounds = { minX: -16, maxX: 16, minZ: -20, maxZ: 20, groundY: 1.05 };
    this.buildSkyDome("#24112f", 120);
    this.placePlayer(new Vector3(0, this.bounds.groundY, -10));

    const floor = MeshBuilder.CreateGround("lab-floor", { width: 28, height: 36 }, this.scene);
    floor.parent = this.worldRoot;
    floor.position.y = 0;
    floor.material = this.getMaterial("lab-floor", "#392f46", 0.08);

    const wallMaterial = this.getMaterial("lab-wall", "#71627c", 0.06);
    [
      { width: 28, height: 5, depth: 1, position: new Vector3(0, 2.4, -18) },
      { width: 28, height: 5, depth: 1, position: new Vector3(0, 2.4, 18) },
      { width: 1, height: 5, depth: 36, position: new Vector3(-14, 2.4, 0) },
      { width: 1, height: 5, depth: 36, position: new Vector3(14, 2.4, 0) },
    ].forEach((spec, index) => {
      const wall = MeshBuilder.CreateBox(`lab-wall-${index}`, spec, this.scene);
      wall.material = wallMaterial;
      wall.position.copyFrom(spec.position);
      wall.parent = this.worldRoot;
    });
    this.colliders.push(
      { minX: -14.5, maxX: 14.5, minZ: -18.5, maxZ: -17.5 },
      { minX: -14.5, maxX: 14.5, minZ: 17.5, maxZ: 18.5 },
      { minX: -14.5, maxX: -13.5, minZ: -18.5, maxZ: 18.5 },
      { minX: 13.5, maxX: 14.5, minZ: -18.5, maxZ: 18.5 },
    );

    const reactor = MeshBuilder.CreateTorusKnot(
      "reactor-core",
      {
        radius: 1.6,
        tube: 0.38,
        radialSegments: 64,
        tubularSegments: 16,
      },
      this.scene,
    );
    reactor.parent = this.worldRoot;
    reactor.position = new Vector3(0, 2.2, -2);
    reactor.material = this.getMaterial("reactor-core", "#ff6d5a", 0.44);

    for (let i = 0; i < 8; i += 1) {
      const spark = MeshBuilder.CreateSphere(`lab-spark-${i}`, { diameter: 0.16 + i * 0.02 }, this.scene);
      spark.parent = this.worldRoot;
      spark.position = new Vector3(Math.sin(i) * 2.2, 1.4 + i * 0.18, -2 + Math.cos(i) * 1.2);
      spark.material = this.getMaterial(`lab-spark-${i}`, i % 2 === 0 ? "#ffd166" : "#ff6d5a", 0.55);
    }

    const exitDoor = MeshBuilder.CreateBox(
      "lab-exit-door",
      { width: 5.4, height: 4.2, depth: 0.5 },
      this.scene,
    );
    exitDoor.parent = this.worldRoot;
    exitDoor.position = new Vector3(0, 2.1, 16.8);
    exitDoor.material = this.getMaterial("lab-door", "#9fd6ff", 0.28);
    this.interactables.push({
      id: "lab-exit",
      label: "Blast Door",
      prompt: "E · Shoulder through the blast door",
      mesh: exitDoor,
      radius: 3.2,
      enabled: true,
      onInteract: () => {
        this.saveState = markIntroComplete(this.saveState);
        this.persistState();
        this.loadLocation("hub");
        this.mode = "dialogue";
        this.dialogue = {
          title: "Parking Lot Reality Check",
          lines: [
            "You stagger outside just in time to watch a palm-sized proto-lizard sprint across the asphalt.",
            "A dinosaur the size of a golf cart snaps it up in one bite and saunters past the handicap spots.",
            "Dr. Chronos waves frantically: the time machine detonated, its parts are scattered, and history is leaking straight into the present.",
            "He wants you in the Archean rift immediately. Apparently pajamas now count as field gear.",
          ],
          index: 0,
          returnMode: "playing",
        };
      },
    });
  }

  private buildHub(arrivalFrom?: EraId): void {
    this.scene.clearColor = new Color4(0.2, 0.12, 0.09, 1);
    this.scene.fogColor = new Color3(0.22, 0.16, 0.12);
    this.scene.fogDensity = 0.015;
    this.bounds = { minX: -45, maxX: 45, minZ: -40, maxZ: 40, groundY: 1.05 };
    this.buildSkyDome("#66331d", 240);
    this.placePlayer(new Vector3(-10, this.bounds.groundY, 0));

    const lot = MeshBuilder.CreateGround("hub-ground", { width: 96, height: 84 }, this.scene);
    lot.parent = this.worldRoot;
    lot.material = this.getMaterial("hub-ground", "#5b4636", 0.06);

    const curb = this.getMaterial("hub-curb", "#95837a", 0.04);
    [
      { width: 96, depth: 2, x: 0, z: -41 },
      { width: 96, depth: 2, x: 0, z: 41 },
      { width: 2, depth: 84, x: -47, z: 0 },
      { width: 2, depth: 84, x: 47, z: 0 },
    ].forEach((spec, index) => {
      const curbMesh = MeshBuilder.CreateBox(
        `hub-curb-${index}`,
        { width: spec.width ?? 2, height: 1.4, depth: spec.depth ?? 2 },
        this.scene,
      );
      curbMesh.position = new Vector3(spec.x, 0.7, spec.z);
      curbMesh.parent = this.worldRoot;
      curbMesh.material = curb;
    });

    const labFacade = MeshBuilder.CreateBox(
      "hub-lab-facade",
      { width: 18, height: 8, depth: 8 },
      this.scene,
    );
    labFacade.parent = this.worldRoot;
    labFacade.position = new Vector3(-22, 4, 0);
    labFacade.material = this.getMaterial("hub-lab-facade", "#72698a", 0.08);
    this.colliders.push({ minX: -31, maxX: -13, minZ: -4.5, maxZ: 4.5 });

    for (let i = 0; i < 7; i += 1) {
      const line = MeshBuilder.CreateBox(
        `parking-line-${i}`,
        { width: 7, height: 0.05, depth: 0.4 },
        this.scene,
      );
      line.parent = this.worldRoot;
      line.position = new Vector3(-8 + i * 10, 0.04, -12);
      line.material = this.getMaterial("parking-line", "#ead8ae", 0.06);
    }

    const scientist = this.createCharacter("chronos", "#cbe0ff", "#f9c36e", 1.05);
    scientist.position = new Vector3(-4, 0, 8);
    scientist.parent = this.worldRoot;
    this.interactables.push({
      id: "chronos",
      label: "Dr. Chronos",
      prompt: "E · Talk to Dr. Chronos",
      mesh: scientist,
      radius: 3.6,
      enabled: true,
      onInteract: () => {
        this.openDialogue("Dr. Chronos", this.getScientistDialogue());
      },
    });

    const station = this.createUpgradeStation();
    station.position = new Vector3(-6, 0, -8);
    station.parent = this.worldRoot;
    this.interactables.push({
      id: "upgrade-station",
      label: "Upgrade Station",
      prompt: this.saveState.hasBubbleGun ? "E · Open Upgrade Station" : "E · The station is still calibrating",
      mesh: station,
      radius: 3.4,
      enabled: true,
      onInteract: () => {
        if (!this.saveState.hasBubbleGun) {
          this.openDialogue("Upgrade Station", [
            "The containment rig is still offline.",
            "Recover the first shard so Dr. Chronos can finish wiring the Bubble Gun into the timeline stabilizer.",
          ]);
          return;
        }
        this.mode = "upgrade";
      },
    });

    const archeanPortal = this.createPortal("#ff936b");
    archeanPortal.position = new Vector3(18, 0.3, -2);
    archeanPortal.parent = this.worldRoot;
    this.interactables.push({
      id: "portal-archean",
      label: "Archean Rift",
      prompt: "E · Enter the Archean rift",
      mesh: archeanPortal,
      radius: 4.2,
      enabled: true,
      onInteract: () => this.enterRift("archean"),
    });

    const cambrianPortal = this.createPortal("#6dd7ff");
    cambrianPortal.position = new Vector3(31, 0.3, 8);
    cambrianPortal.parent = this.worldRoot;
    const cambrianReady = canEnterRift(this.saveState, "cambrian");
    this.interactables.push({
      id: "portal-cambrian",
      label: "Cambrian Rift",
      prompt: cambrianReady
        ? "E · Enter the Cambrian rift"
        : "E · Rift locked: capture 3 escaped creatures first",
      mesh: cambrianPortal,
      radius: 4.2,
      enabled: true,
      onInteract: () => {
        if (!cambrianReady) {
          this.openDialogue("Dr. Chronos", [
            "The Cambrian portal is still fuzzy.",
            "Bag three escaped creatures around the lab so I can triangulate where the next shard landed.",
          ]);
          return;
        }
        this.enterRift("cambrian");
      },
    });

    const hubStage = this.saveState.hubCorruptionStage;
    if (hubStage >= 1) {
      this.createTarPit(new Vector3(8, 0.02, 16), 4.4, 0.65);
      this.createFernCluster(new Vector3(13, 0, 14), "#88ba6a");
      this.createFernCluster(new Vector3(-18, 0, 18), "#a6e16c");
    }
    if (hubStage >= 2) {
      this.createTarPit(new Vector3(-22, 0.02, -18), 5.6, 0.75);
      this.createFernCluster(new Vector3(26, 0, -14), "#d6ff94");
      const dino = this.createCreatureDecoration("parking-theropod", "#f4a261", 2.8);
      dino.position = new Vector3(24, 0, -20);
      dino.parent = this.worldRoot;
    }

    this.spawnCreaturesForLocation("hub");

    if (arrivalFrom === "archean") {
      this.openDialogue("Dr. Chronos", [
        "You did it. The first shard snapped the emergency recall back online.",
        "Also, the parking lot now contains animals that absolutely did not evolve for asphalt.",
        "Take the Bubble Gun. Capture three escapees so I can pinpoint the Cambrian shard, then spend your research points before something with fins starts jaywalking.",
      ]);
    } else if (arrivalFrom === "cambrian") {
      this.openDialogue("Dr. Chronos", [
        "Two shards recovered, one very upset parking lot, and history is still only partially on speaking terms with itself.",
        "This vertical slice ends here, but the hub is visibly more scrambled and the rest of the timeline is definitely still broken.",
      ], () => {
        this.mode = "finale";
      });
    }
  }

  private buildEraMission(eraId: EraId): void {
    const era = eraById.get(eraId);
    if (!era) {
      return;
    }

    if (eraId === "archean") {
      this.scene.clearColor = new Color4(0.32, 0.15, 0.12, 1);
      this.scene.fogColor = new Color3(0.33, 0.16, 0.12);
      this.scene.fogDensity = 0.02;
      this.bounds = { minX: -10, maxX: 62, minZ: -24, maxZ: 24, groundY: 1.05 };
      this.buildSkyDome("#7d3022", 240);
      const ground = MeshBuilder.CreateGround("archean-ground", { width: 80, height: 52 }, this.scene);
      ground.parent = this.worldRoot;
      ground.material = this.getMaterial("archean-ground", "#5b3526", 0.08);
      for (let i = 0; i < 12; i += 1) {
        this.createRock(new Vector3(-4 + i * 6, 0.7, i % 2 === 0 ? 8 : -10), 1.4 + (i % 3) * 0.8, "#3a231d");
      }
      const vent = MeshBuilder.CreateCylinder(
        "archean-vent",
        { diameter: 3.2, height: 0.7 },
        this.scene,
      );
      vent.parent = this.worldRoot;
      vent.position = new Vector3(30, 0.3, -14);
      vent.material = this.getMaterial("archean-vent", "#2f1a16", 0.05);

      const shard = this.createMachinePart("#ffd166");
      shard.position = new Vector3(era.spawnPoints.objective.x, era.spawnPoints.objective.y, era.spawnPoints.objective.z);
      shard.parent = this.worldRoot;
      this.interactables.push({
        id: "archean-shard",
        label: "Archean machine shard",
        prompt: "E · Grab the glowing shard",
        mesh: shard,
        radius: 2.6,
        enabled: true,
        onInteract: () => {
          if (this.activeMission?.partCollected) {
            return;
          }
          this.activeMission = {
            eraId: "archean",
            optionalCaptures: 0,
            partCollected: true,
            escapeActive: true,
            escapeTimer: 18,
          };
          this.setBanner("Machine shard secured. The volcano immediately objects.", 4);
          if (this.lavaWall) {
            this.lavaWall.isVisible = true;
          }
        },
      });

      const returnPortal = this.createPortal("#ffe066");
      returnPortal.position = new Vector3(era.spawnPoints.returnPortal.x, 0.3, era.spawnPoints.returnPortal.z);
      returnPortal.parent = this.worldRoot;
      this.interactables.push({
        id: "archean-return",
        label: "Recall portal",
        prompt: "E · Dive into the recall beam",
        mesh: returnPortal,
        radius: 3.8,
        enabled: true,
        onInteract: () => {
          if (!this.activeMission?.partCollected) {
            this.openDialogue("Recall System", [
              "Portal idle.",
              "Please retrieve the machine shard before expecting temporal miracles.",
            ]);
            return;
          }
          this.finishMission("archean");
        },
      });

      this.lavaWall = MeshBuilder.CreateBox(
        "archean-lava-wall",
        { width: 3, height: 4, depth: 40 },
        this.scene,
      );
      this.lavaWall.position = new Vector3(54, 2.2, 0);
      this.lavaWall.material = this.getMaterial("archean-lava-wall", "#ff5b3d", 0.4);
      this.lavaWall.parent = this.worldRoot;
      this.lavaWall.isVisible = false;

      this.activeMission = {
        eraId: "archean",
        optionalCaptures: 0,
        partCollected: false,
        escapeActive: false,
        escapeTimer: 0,
      };
      this.placePlayer(new Vector3(era.spawnPoints.player.x, era.spawnPoints.player.y, era.spawnPoints.player.z));
      this.spawnCreaturesForLocation("archean");
      this.openDialogue("Dr. Chronos (comms)", [
        era.summary,
        "Simple job: cross the canyon, touch the glowing thing, and do not let the lava turn your résumé into ash.",
      ]);
      return;
    }

    this.scene.clearColor = new Color4(0.05, 0.22, 0.34, 1);
    this.scene.fogColor = new Color3(0.05, 0.24, 0.35);
    this.scene.fogDensity = 0.025;
    this.bounds = { minX: -12, maxX: 56, minZ: -26, maxZ: 26, groundY: 1.15, underwater: true };
    this.buildSkyDome("#0b4765", 260);
    const seaFloor = MeshBuilder.CreateGround("cambrian-floor", { width: 78, height: 54 }, this.scene);
    seaFloor.parent = this.worldRoot;
    seaFloor.material = this.getMaterial("cambrian-floor", "#20586e", 0.08);

    const waterCeiling = MeshBuilder.CreateGround("cambrian-surface", { width: 82, height: 58 }, this.scene);
    waterCeiling.parent = this.worldRoot;
    waterCeiling.position.y = 6.4;
    waterCeiling.rotation.x = Math.PI;
    waterCeiling.material = this.getMaterial("cambrian-surface", "#7fd3ff", 0.12);
    waterCeiling.material.alpha = 0.12;

    for (let i = 0; i < 20; i += 1) {
      const coral = MeshBuilder.CreateCylinder(
        `cambrian-coral-${i}`,
        {
          diameterTop: 0.18,
          diameterBottom: 0.6 + (i % 3) * 0.2,
          height: 1.8 + (i % 4) * 0.8,
        },
        this.scene,
      );
      coral.parent = this.worldRoot;
      coral.position = new Vector3(-6 + i * 3, coral.scaling.y + 0.2, i % 2 === 0 ? 12 : -12);
      coral.material = this.getMaterial(`cambrian-coral-${i}`, i % 3 === 0 ? "#7cd9e8" : "#f7aef8", 0.22);
    }

    const shard = this.createMachinePart("#9ae6ff");
    shard.position = new Vector3(era.spawnPoints.objective.x, era.spawnPoints.objective.y, era.spawnPoints.objective.z);
    shard.parent = this.worldRoot;
    this.interactables.push({
      id: "cambrian-shard",
      label: "Cambrian machine shard",
      prompt: "E · Snatch the shimmering shard",
      mesh: shard,
      radius: 2.8,
      enabled: true,
      onInteract: () => {
        this.finishMission("cambrian");
      },
    });

    this.activeMission = {
      eraId: "cambrian",
      optionalCaptures: 0,
      partCollected: false,
      escapeActive: false,
      escapeTimer: 0,
    };

    this.placePlayer(new Vector3(era.spawnPoints.player.x, era.spawnPoints.player.y, era.spawnPoints.player.z));
    this.spawnCreaturesForLocation("cambrian");
    this.openDialogue("Dr. Chronos (comms)", [
      era.summary,
      "Oxygen matters now. If the Bubble Gun bounces off something huge, that is your cue to flee with dignity.",
    ]);
  }

  private createRock(position: Vector3, scale: number, color: string): void {
    const rock = MeshBuilder.CreatePolyhedron(
      `rock-${position.x}-${position.z}`,
      { type: 1, size: scale },
      this.scene,
    );
    rock.position = position;
    rock.parent = this.worldRoot;
    rock.material = this.getMaterial(`rock-${color}`, color, 0.05);
  }

  private createFernCluster(position: Vector3, color: string): void {
    for (let i = 0; i < 5; i += 1) {
      const frond = MeshBuilder.CreatePlane(
        `fern-${position.x}-${position.z}-${i}`,
        { width: 1.4, height: 3.2 },
        this.scene,
      );
      frond.parent = this.worldRoot;
      frond.position = new Vector3(position.x + Math.sin(i * 1.4), 1.6, position.z + Math.cos(i * 1.2));
      frond.rotation.y = i * 1.2;
      frond.material = this.getMaterial(`fern-${color}`, color, 0.16);
    }
  }

  private createTarPit(position: Vector3, radius: number, strength: number): void {
    const pit = MeshBuilder.CreateDisc(
      `tar-pit-${position.x}-${position.z}`,
      { radius, tessellation: 48 },
      this.scene,
    );
    pit.position.copyFrom(position);
    pit.rotation.x = Math.PI / 2;
    pit.parent = this.worldRoot;
    pit.material = this.getMaterial("tar-pit", "#161010", 0.04);
    pit.material.alpha = 0.92;
    this.hazards.push({
      id: `tar-pit-${position.x}-${position.z}`,
      mesh: pit,
      type: "tar_pit",
      position: position.clone(),
      radius,
      strength,
    });
  }

  private createCharacter(name: string, bodyColor: string, accentColor: string, scale = 1): TransformNode {
    const root = new TransformNode(name, this.scene);

    const body = MeshBuilder.CreateCapsule(
      `${name}-body`,
      {
        radius: 0.42 * scale,
        height: 1.45 * scale,
      },
      this.scene,
    );
    body.material = this.getMaterial(`${name}-body`, bodyColor, 0.08);
    body.position.y = 1.15 * scale;
    body.parent = root;

    const head = MeshBuilder.CreateSphere(
      `${name}-head`,
      { diameter: 0.72 * scale },
      this.scene,
    );
    head.position.y = 2.06 * scale;
    head.material = this.getMaterial(`${name}-head`, "#ffddb7", 0.08);
    head.parent = root;

    const accessory = MeshBuilder.CreateBox(
      `${name}-accessory`,
      { width: 0.46 * scale, height: 0.24 * scale, depth: 0.8 * scale },
      this.scene,
    );
    accessory.position = new Vector3(0, 1.4 * scale, 0.36 * scale);
    accessory.material = this.getMaterial(`${name}-accent`, accentColor, 0.18);
    accessory.parent = root;
    return root;
  }

  private createUpgradeStation(): TransformNode {
    const root = new TransformNode("upgrade-station", this.scene);
    const base = MeshBuilder.CreateCylinder(
      "upgrade-base",
      { diameter: 2.4, height: 1.2 },
      this.scene,
    );
    base.parent = root;
    base.position.y = 0.6;
    base.material = this.getMaterial("upgrade-base", "#49546d", 0.08);

    const coil = MeshBuilder.CreateTorusKnot(
      "upgrade-coil",
      {
        radius: 0.9,
        tube: 0.22,
      },
      this.scene,
    );
    coil.parent = root;
    coil.position.y = 2;
    coil.material = this.getMaterial("upgrade-coil", "#7bdff2", 0.38);
    return root;
  }

  private createPortal(color: string): TransformNode {
    const root = new TransformNode(`portal-${color}`, this.scene);
    const ring = MeshBuilder.CreateTorus(
      `portal-ring-${color}`,
      { diameter: 4.8, thickness: 0.45, tessellation: 48 },
      this.scene,
    );
    ring.parent = root;
    ring.position.y = 2.6;
    ring.material = this.getMaterial(`portal-ring-${color}`, color, 0.5);

    const beam = MeshBuilder.CreateCylinder(
      `portal-beam-${color}`,
      { diameter: 2.8, height: 4.2, tessellation: 24 },
      this.scene,
    );
    beam.parent = root;
    beam.position.y = 2.1;
    beam.material = this.getMaterial(`portal-beam-${color}`, color, 0.3);
    beam.material.alpha = 0.35;
    return root;
  }

  private createMachinePart(color: string): Mesh {
    const shard = MeshBuilder.CreateTorusKnot(
      `machine-part-${color}`,
      {
        radius: 0.74,
        tube: 0.24,
        radialSegments: 64,
        tubularSegments: 18,
      },
      this.scene,
    );
    shard.material = this.getMaterial(`machine-part-${color}`, color, 0.45);
    return shard;
  }

  private createCreatureDecoration(name: string, color: string, scale: number): TransformNode {
    const root = new TransformNode(name, this.scene);
    const body = MeshBuilder.CreateSphere(
      `${name}-body`,
      { diameter: 1.8 * scale },
      this.scene,
    );
    body.scaling.z = 1.4;
    body.position.y = 1.3 * scale;
    body.parent = root;
    body.material = this.getMaterial(`${name}-body`, color, 0.14);

    const head = MeshBuilder.CreateSphere(
      `${name}-head`,
      { diameter: 0.9 * scale },
      this.scene,
    );
    head.position = new Vector3(1.2 * scale, 1.7 * scale, 0);
    head.parent = root;
    head.material = this.getMaterial(`${name}-head`, color, 0.14);
    return root;
  }

  private spawnCreaturesForLocation(location: LocationId): void {
    creatureDefinitions.forEach((definition) => {
      definition.spawnRules
        .filter((rule) => rule.location === location)
        .filter((rule) => {
          const stage = this.saveState.hubCorruptionStage;
          const minStage = rule.minHubStage ?? 0;
          const maxStage = rule.maxHubStage ?? Number.MAX_SAFE_INTEGER;
          return stage >= minStage && stage <= maxStage;
        })
        .forEach((rule) => {
          for (let i = 0; i < rule.count; i += 1) {
            const offset = new Vector3(
              (i - (rule.count - 1) / 2) * 1.8,
              0,
              ((i % 2) - 0.5) * 2.2,
            );
            this.creatures.push(this.createCreatureActor(definition, rule.position, offset, rule.patrolRadius, i));
          }
        });
    });
  }

  private createCreatureActor(
    definition: CreatureDefinition,
    home: { x: number; y: number; z: number },
    offset: Vector3,
    patrolRadius: number,
    index: number,
  ): CreatureActor {
    const root = new TransformNode(`${definition.id}-${index}`, this.scene);
    root.parent = this.worldRoot;
    root.position = new Vector3(home.x, home.y, home.z).add(offset);

    const body = MeshBuilder.CreateSphere(
      `${definition.id}-body-${index}`,
      {
        diameter: definition.sizeTier === 1 ? 1.1 : 1.8,
      },
      this.scene,
    );
    body.parent = root;
    body.scaling.z = definition.locomotionProfile === "charge" ? 1.8 : 1.35;
    body.scaling.y = definition.locomotionProfile === "swim" ? 0.7 : 0.9;
    body.position.y = definition.locomotionProfile === "swim" ? 1.5 : 0.9;
    body.material = this.getMaterial(`${definition.id}-body`, definition.color, 0.16);

    if (definition.locomotionProfile === "swim") {
      const fin = MeshBuilder.CreateBox(
        `${definition.id}-fin-${index}`,
        { width: 0.16, height: 0.8, depth: 1.1 },
        this.scene,
      );
      fin.parent = root;
      fin.position = new Vector3(-0.6, 1.5, 0);
      fin.material = this.getMaterial(`${definition.id}-fin`, definition.color, 0.2);
    }

    if (definition.locomotionProfile === "charge") {
      const horn = MeshBuilder.CreateCylinder(
        `${definition.id}-horn-${index}`,
        { diameterTop: 0, diameterBottom: 0.34, height: 0.6, tessellation: 12 },
        this.scene,
      );
      horn.parent = root;
      horn.position = new Vector3(1.2, 1.1, 0);
      horn.rotation.z = -Math.PI / 2;
      horn.material = this.getMaterial(`${definition.id}-horn`, "#f4e8c1", 0.08);
    }

    return {
      id: `${definition.id}-${index}`,
      definition,
      root,
      mesh: body,
      home: new Vector3(home.x, home.y, home.z).add(offset),
      patrolRadius,
      state: "idle",
      wanderPhase: index * 1.3,
      aggroTimer: 0,
    };
  }

  private updateAmbient(delta: number): void {
    this.interactables.forEach((interactable, index) => {
      if (interactable.id.includes("portal")) {
        interactable.mesh.rotation.y += delta * (0.2 + index * 0.05);
        interactable.mesh.position.y = 0.3 + Math.sin(this.currentTime * 2 + index) * 0.14;
      }
    });

    this.worldRoot?.getChildMeshes().forEach((mesh) => {
      if (mesh.name.includes("machine-part")) {
        mesh.rotation.x += delta * 0.6;
        mesh.rotation.y += delta * 0.8;
      }
      if (mesh.name.includes("reactor-core") || mesh.name.includes("upgrade-coil")) {
        mesh.rotation.y += delta * 0.9;
      }
    });

    if (this.activeMission?.escapeActive && this.lavaWall) {
      this.activeMission.escapeTimer = Math.max(0, this.activeMission.escapeTimer - delta);
      this.lavaWall.position.x -= delta * 4.5;
      if (this.activeMission.escapeTimer <= 0 || this.lavaWall.position.x <= this.player.root.position.x + 1.8) {
        this.failCurrentMission("The Archean canyon turns into a lava treadmill and spits you back to the start.");
      }
    }

    this.currentPrompt = this.findPrompt();
  }

  private updatePlayer(delta: number): void {
    this.player.shotCooldown = Math.max(0, this.player.shotCooldown - delta);
    this.player.dodgeCooldown = Math.max(0, this.player.dodgeCooldown - delta);
    this.player.dodgeTimer = Math.max(0, this.player.dodgeTimer - delta);

    const moveInput = new Vector3(
      (this.input.held.has("KeyD") ? 1 : 0) - (this.input.held.has("KeyA") ? 1 : 0),
      0,
      (this.input.held.has("KeyW") ? 1 : 0) - (this.input.held.has("KeyS") ? 1 : 0),
    );

    const cameraForward = new Vector3(
      -Math.cos(this.camera.alpha),
      0,
      -Math.sin(this.camera.alpha),
    ).normalize();
    const cameraRight = new Vector3(cameraForward.z, 0, -cameraForward.x).normalize();

    let desiredDirection = Vector3.Zero();
    if (moveInput.lengthSquared() > 0.001) {
      moveInput.normalize();
      desiredDirection = cameraForward.scale(moveInput.z).add(cameraRight.scale(moveInput.x)).normalize();
      this.player.heading = Math.atan2(desiredDirection.x, desiredDirection.z);
      this.player.root.rotation.y = this.player.heading;
    }

    const sprinting = this.input.held.has("ShiftLeft") || this.input.held.has("ShiftRight");
    const baseSpeed = this.bounds.underwater ? 5.1 : 6.2;
    let speed = baseSpeed * getMovementMultiplier(this.saveState) * (sprinting ? 1.22 : 1);

    const tarHazard = this.hazards.find(
      (hazard) =>
        hazard.type === "tar_pit" &&
        vectorDistanceXZ(hazard.position, this.player.root.position) <= hazard.radius,
    );
    if (tarHazard) {
      speed *= getTarSlowMultiplier(this.saveState);
    }

    if (this.player.dodgeTimer <= 0 && this.player.dodgeCooldown <= 0 && this.consumePressed("KeyQ")) {
      const dodgeDir = desiredDirection.lengthSquared() > 0.001
        ? desiredDirection
        : new Vector3(Math.sin(this.player.heading), 0, Math.cos(this.player.heading));
      this.player.dodgeDirection = dodgeDir.clone();
      this.player.dodgeTimer = 0.18;
      this.player.dodgeCooldown = getDodgeCooldown(this.saveState);
    }

    if (this.player.dodgeTimer > 0) {
      this.player.velocity = this.player.dodgeDirection.scale(getDodgeDistance(this.saveState) / 0.18);
    } else {
      const desiredVelocity = desiredDirection.scale(speed);
      this.player.velocity = Vector3.Lerp(this.player.velocity, desiredVelocity, 0.14);
    }

    const next = this.player.root.position.clone().add(this.player.velocity.scale(delta));
    const resolved = this.resolveMovement(next);
    this.player.root.position.x = resolved.x;
    this.player.root.position.z = resolved.z;

    if (this.bounds.underwater) {
      const upward = this.input.held.has("Space") ? 4.8 : 0;
      this.player.verticalVelocity = Scalar.Clamp(this.player.verticalVelocity + (upward - 3.2) * delta, -2.4, 3.4);
      this.player.oxygen = Math.max(0, this.player.oxygen - delta);
      if (this.player.oxygen <= 0) {
        this.failCurrentMission("Your improvised oxygen rig runs out and the recall system yanks you home coughing.");
      }
    } else {
      if (this.player.grounded && this.consumePressed("Space")) {
        this.player.verticalVelocity = 8.3;
        this.player.grounded = false;
      }
      this.player.verticalVelocity -= 20 * delta;
    }

    this.player.root.position.y += this.player.verticalVelocity * delta;
    if (this.player.root.position.y <= this.bounds.groundY) {
      this.player.root.position.y = this.bounds.groundY;
      this.player.verticalVelocity = 0;
      this.player.grounded = true;
    }

    if (!this.bounds.underwater) {
      this.player.oxygen = getOxygenCapacity(this.saveState);
    }
  }

  private resolveMovement(next: Vector3): Vector3 {
    const clamped = next.clone();
    clamped.x = Scalar.Clamp(clamped.x, this.bounds.minX + PLAYER_RADIUS, this.bounds.maxX - PLAYER_RADIUS);
    clamped.z = Scalar.Clamp(clamped.z, this.bounds.minZ + PLAYER_RADIUS, this.bounds.maxZ - PLAYER_RADIUS);

    let resolvedX = clamped.x;
    let resolvedZ = clamped.z;
    for (const collider of this.colliders) {
      const overlapsX = resolvedX + PLAYER_RADIUS > collider.minX && resolvedX - PLAYER_RADIUS < collider.maxX;
      const overlapsZ = this.player.root.position.z + PLAYER_RADIUS > collider.minZ && this.player.root.position.z - PLAYER_RADIUS < collider.maxZ;
      if (overlapsX && overlapsZ) {
        if (this.player.root.position.x <= collider.minX) {
          resolvedX = collider.minX - PLAYER_RADIUS;
        } else if (this.player.root.position.x >= collider.maxX) {
          resolvedX = collider.maxX + PLAYER_RADIUS;
        }
      }
    }
    for (const collider of this.colliders) {
      const overlapsX = resolvedX + PLAYER_RADIUS > collider.minX && resolvedX - PLAYER_RADIUS < collider.maxX;
      const overlapsZ = resolvedZ + PLAYER_RADIUS > collider.minZ && resolvedZ - PLAYER_RADIUS < collider.maxZ;
      if (overlapsX && overlapsZ) {
        if (this.player.root.position.z <= collider.minZ) {
          resolvedZ = collider.minZ - PLAYER_RADIUS;
        } else if (this.player.root.position.z >= collider.maxZ) {
          resolvedZ = collider.maxZ + PLAYER_RADIUS;
        }
      }
    }
    return new Vector3(resolvedX, next.y, resolvedZ);
  }

  private updateCreatures(delta: number): void {
    this.creatures.forEach((creature, index) => {
      if (creature.state === "captured") {
        creature.root.setEnabled(false);
        return;
      }
      creature.root.setEnabled(true);

      if (creature.state === "aggro") {
        creature.aggroTimer = Math.max(0, creature.aggroTimer - delta);
        const towardPlayer = this.player.root.position.subtract(creature.root.position);
        towardPlayer.y = 0;
        if (towardPlayer.lengthSquared() > 0.01) {
          towardPlayer.normalize();
          creature.root.position.addInPlace(towardPlayer.scale((creature.definition.speed + 1.5) * delta));
          creature.root.rotation.y = Math.atan2(towardPlayer.x, towardPlayer.z);
        }
        if (creature.aggroTimer <= 0) {
          creature.state = "idle";
        }
      } else {
        const roamX = Math.sin(this.currentTime * 0.7 + creature.wanderPhase) * creature.patrolRadius;
        const roamZ = Math.cos(this.currentTime * 0.5 + creature.wanderPhase * 0.9) * creature.patrolRadius;
        const target = creature.home.add(new Vector3(roamX, 0, roamZ));
        const deltaVector = target.subtract(creature.root.position);
        deltaVector.y = 0;
        if (deltaVector.lengthSquared() > 0.01) {
          deltaVector.normalize();
          creature.root.position.addInPlace(deltaVector.scale(creature.definition.speed * 0.35 * delta));
          creature.root.rotation.y = Math.atan2(deltaVector.x, deltaVector.z);
        }
      }

      const bob = creature.definition.locomotionProfile === "swim"
        ? 1.25 + Math.sin(this.currentTime * 2.2 + creature.wanderPhase) * 0.42
        : 0.9 + Math.sin(this.currentTime * 4 + creature.wanderPhase) * 0.04;
      creature.mesh.position.y = bob;

      if (creature.state === "aggro" && vectorDistanceXZ(creature.root.position, this.player.root.position) < 1.8) {
        if (creature.definition.id === "cambrian-anomalocaris" && this.activeLocation === "cambrian") {
          this.failCurrentMission("The Anomalocaris wins the chase and the recall beam bails you out before lunch becomes you.");
          return;
        }
        const shove = this.player.root.position.subtract(creature.root.position).normalize().scale(1.2);
        this.player.root.position.addInPlace(new Vector3(shove.x, 0, shove.z));
        this.setBanner(`${creature.definition.displayName} objects to your presence.`, 2);
      }

      const targetMatch = this.highlightedTargetId === creature.id;
      creature.mesh.scaling = targetMatch
        ? new Vector3(1.08, 1.08, 1.08)
        : Vector3.One();
      const material = creature.mesh.material as StandardMaterial;
      material.emissiveColor = hexColor(creature.definition.color).scale(targetMatch ? 0.34 : 0.16);

      creature.root.position.y = 0;
      creature.root.parent = this.worldRoot;
      if (this.activeLocation === "hub" && this.saveState.hubCorruptionStage >= 2 && index % 3 === 0) {
        creature.root.position.x = Scalar.Clamp(creature.root.position.x, this.bounds.minX + 2, this.bounds.maxX - 2);
      }
    });
  }

  private findTargetCreature(): { actor: CreatureActor; distance: number } | null {
    const forward = new Vector3(Math.sin(this.player.heading), 0, Math.cos(this.player.heading));
    let bestMatch: { actor: CreatureActor; distance: number } | null = null;
    for (const creature of this.creatures) {
      if (creature.state === "captured") {
        continue;
      }
      const toCreature = creature.root.position.subtract(this.player.root.position);
      const distance = toCreature.length();
      if (distance > 15.5) {
        continue;
      }
      const direction = toCreature.normalize();
      if (Vector3.Dot(forward, direction) < 0.35) {
        continue;
      }
      if (!bestMatch || distance < bestMatch.distance) {
        bestMatch = { actor: creature, distance };
      }
    }
    this.highlightedTargetId = bestMatch ? bestMatch.actor.id : null;
    return bestMatch;
  }

  private fireBubble(): void {
    if (this.player.shotCooldown > 0) {
      return;
    }
    this.player.shotCooldown = 0.38;
    const target = this.findTargetCreature();
    const result = resolveCaptureAttempt(this.saveState, target?.actor.definition, target?.distance ?? 999);

    const bubble = MeshBuilder.CreateSphere(
      `bubble-${this.currentTime}`,
      { diameter: 0.4 },
      this.scene,
    );
    bubble.material = this.getMaterial("bubble", "#b7efff", 0.42);
    bubble.position = this.player.root.position.add(new Vector3(0, 1.25, 0));
    bubble.parent = this.worldRoot;
    let velocity = new Vector3(Math.sin(this.player.heading), 0.05, Math.cos(this.player.heading)).scale(18);
    if (target) {
      velocity = target.actor.root.position
        .add(new Vector3(0, 1.2, 0))
        .subtract(bubble.position)
        .normalize()
        .scale(22);
    }

    this.projectiles.push({
      mesh: bubble,
      velocity,
      life: 0.5,
      targetId: target?.actor.id,
      result,
    });
  }

  private updateProjectiles(delta: number): void {
    this.projectiles = this.projectiles.filter((projectile) => {
      projectile.life -= delta;
      projectile.mesh.position.addInPlace(projectile.velocity.scale(delta));
      projectile.mesh.scaling.scaleInPlace(1 + delta * 0.6);
      if (projectile.life > 0) {
        return true;
      }

      if (projectile.result.success && projectile.targetId) {
        const target = this.creatures.find((creature) => creature.id === projectile.targetId);
        if (target && target.state !== "captured") {
          target.state = "captured";
          const wasUnlockedBefore = canEnterRift(this.saveState, "cambrian");
          this.saveState = recordCapture(this.saveState, target.definition.id, target.definition.rewardValue);
          this.persistState();
          if (this.activeLocation === "cambrian" && this.activeMission) {
            this.activeMission.optionalCaptures += 1;
          }
          this.setBanner(`${target.definition.displayName} safely bottled.`, 2.6);
          if (!wasUnlockedBefore && canEnterRift(this.saveState, "cambrian")) {
            this.setBanner("Cambrian rift triangulated. The new portal stabilizes near the lab.", 4);
            this.loadLocation("hub", { persist: false });
            this.saveState = beginLocation(this.saveState, "hub");
            this.persistState();
          }
        }
      } else if (projectile.targetId) {
        const target = this.creatures.find((creature) => creature.id === projectile.targetId);
        if (target && projectile.result.aggroTriggered) {
          target.state = "aggro";
          target.aggroTimer = 8;
        }
        if (projectile.result.reason === "too_large") {
          this.setBanner("Bubble compression fails. The creature immediately takes that personally.", 3);
        } else {
          this.setBanner("Bubble pops harmlessly into the timeline soup.", 2);
        }
      } else {
        this.setBanner("Bubble drifts off without catching anything interesting.", 2);
      }

      projectile.mesh.dispose();
      return false;
    });
  }

  private enterRift(eraId: EraId): void {
    if (!canEnterRift(this.saveState, eraId)) {
      return;
    }
    this.mode = "playing";
    this.saveState = beginLocation(this.saveState, eraId);
    this.persistState();
    this.loadLocation(eraId, { persist: false });
  }

  private finishMission(eraId: EraId): void {
    this.saveState = completeMission(this.saveState, eraId);
    this.persistState();
    this.loadLocation("hub", { persist: false, arrivalFrom: eraId });
  }

  private failCurrentMission(reason: string): void {
    if (this.activeLocation !== "archean" && this.activeLocation !== "cambrian") {
      return;
    }
    const location = this.activeLocation;
    this.openDialogue("Emergency Recall", [reason], () => {
      this.mode = "playing";
      this.loadLocation(location, { persist: false });
    });
  }

  private updateCamera(delta: number): void {
    const desiredAlpha = this.player.heading - Math.PI / 2;
    this.camera.alpha = Scalar.Lerp(this.camera.alpha, desiredAlpha, 0.08 + delta * 0.8);
    this.camera.beta = Scalar.Lerp(this.camera.beta, this.bounds.underwater ? 1.02 : 1.12, 0.08);
    this.camera.radius = Scalar.Lerp(this.camera.radius, this.bounds.underwater ? 12.2 : 13.2, 0.06);
  }

  private findPrompt(): string | null {
    let best: { interactable: Interactable; distance: number } | null = null;
    for (const interactable of this.interactables) {
      if (!interactable.enabled) {
        continue;
      }
      const distance = vectorDistanceXZ(interactable.mesh.getAbsolutePosition(), this.player.root.position);
      if (distance > interactable.radius) {
        continue;
      }
      if (!best || distance < best.distance) {
        best = { interactable, distance };
      }
    }
    return best ? best.interactable.prompt : null;
  }

  private tryInteract(): void {
    const nearby = this.interactables
      .filter((interactable) => interactable.enabled)
      .map((interactable) => ({
        interactable,
        distance: vectorDistanceXZ(interactable.mesh.getAbsolutePosition(), this.player.root.position),
      }))
      .filter((candidate) => candidate.distance <= candidate.interactable.radius)
      .sort((a, b) => a.distance - b.distance)[0];

    nearby?.interactable.onInteract();
  }

  private getScientistDialogue(): string[] {
    if (!this.saveState.completedMissions.includes("archean")) {
      return [
        "The time machine exploded, the shards scattered, and the parking lot now violates at least four geological epochs.",
        "Enter the Archean rift, recover the first machine shard, and try not to let the molten landscape unionize against you.",
      ];
    }
    if (!canEnterRift(this.saveState, "cambrian")) {
      return [
        "Excellent work. Now collect three escaped creatures around the lab so I can triangulate the Cambrian shard.",
        "Keep an eye on the tar pits. Present-day asphalt was not designed for prehistoric seepage.",
      ];
    }
    if (!this.saveState.completedMissions.includes("cambrian")) {
      return [
        "The Cambrian rift is stable enough for a dive.",
        "Capture what you can, avoid anything oversized, and remember: if the ocean starts judging you, swim faster.",
      ];
    }
    return [
      "Two shards down. The modern world is still a prehistoric traffic jam, but at least the lab hasn't become a swamp yet.",
      "We are stopping here for the vertical slice before the sequel budget arrives.",
    ];
  }

  private openDialogue(title: string, lines: string[], onClose?: () => void): void {
    this.dialogue = {
      title,
      lines,
      index: 0,
      returnMode: this.mode === "menu" ? "menu" : "playing",
      onClose,
    };
    this.mode = "dialogue";
  }

  private advanceDialogue(): void {
    if (!this.dialogue) {
      return;
    }
    if (this.dialogue.index < this.dialogue.lines.length - 1) {
      this.dialogue.index += 1;
      return;
    }
    const onClose = this.dialogue.onClose;
    const returnMode = this.dialogue.returnMode;
    this.dialogue = null;
    this.mode = returnMode;
    onClose?.();
  }

  private updateBanner(delta: number): void {
    if (!this.banner) {
      return;
    }
    this.banner.timeout -= delta;
    if (this.banner.timeout <= 0) {
      this.banner = null;
    }
  }

  private setBanner(text: string, timeout = 2.8): void {
    this.banner = { text, timeout };
  }

  private handleAction(actionId: string): void {
    if (actionId === "start-new") {
      this.saveState = createNewTimeline();
      this.persistState();
      this.loadLocation("lab_intro", { persist: false });
      this.mode = "playing";
      this.openDialogue("Emergency Broadcast", [
        "Alarm klaxons scream over a news report about a mysterious explosion at Dr. Chronos' lab.",
        "You wake up in the smoke, still wearing pajamas, and discover that this somehow makes you the designated field operative.",
        "Find the blast door and get outside.",
      ]);
      return;
    }

    if (actionId === "continue") {
      const location = this.saveState.introCompleted ? this.saveState.currentLocation : "lab_intro";
      this.mode = "playing";
      this.loadLocation(location, { persist: false });
      return;
    }

    if (actionId === "main-menu") {
      this.mode = "menu";
      return;
    }

    if (actionId === "resume") {
      this.mode = "playing";
      return;
    }

    if (actionId === "dialogue-next") {
      this.advanceDialogue();
      return;
    }

    if (actionId === "dismiss-mobile") {
      this.mobileWarningDismissed = true;
      this.saveState.settings.desktopPromptDismissed = true;
      this.persistState();
      return;
    }

    if (actionId === "toggle-inventory") {
      this.inventoryOpen = !this.inventoryOpen;
      return;
    }

    if (actionId === "replay") {
      this.saveState = resetSaveState(this.storage);
      this.loadLocation("lab_intro", { persist: false });
      this.mode = "menu";
      return;
    }

    if (actionId === "resume-chaos") {
      this.mode = "playing";
      return;
    }

    if (actionId === "close-upgrades") {
      this.mode = "playing";
      return;
    }

    if (actionId.startsWith("upgrade:")) {
      const key = actionId.replace("upgrade:", "") as UpgradeKey;
      if (canUpgrade(this.saveState, key)) {
        this.saveState = purchaseUpgrade(this.saveState, key);
        this.persistState();
        this.player.oxygen = Math.min(this.player.oxygen, getOxygenCapacity(this.saveState));
        this.setBanner(`${upgradeDefinitions.find((upgrade) => upgrade.key === key)?.label ?? "Upgrade"} installed.`, 2.2);
      }
    }
  }

  private renderUi(): void {
    const missionLines = this.getMissionLines();
    const mobileDevice =
      !this.mobileWarningDismissed &&
      (window.matchMedia("(max-width: 900px)").matches || navigator.maxTouchPoints > 0)
        ? "This vertical slice is desktop-first. It still loads on mobile, but keyboard and mouse controls are the intended way to play."
        : null;

    const sidePanel: UISnapshot["sidePanel"] = this.mode === "menu"
      ? {
          eyebrow: "Comedic Action Adventure",
          title: "Broken Time Machine",
          notes: [
            "Repair history by sprinting through prehistoric rifts, catching escaped creatures, and trying to look professional in pajamas.",
            "Controls: WASD move, Space jump/swim up, Shift sprint, Q dodge, E interact, Click fire Bubble Gun, Tab field log, Esc pause.",
          ],
          buttons: [
            { id: "start-new", label: "Start New Timeline", tone: "primary" },
            { id: "continue", label: "Continue", tone: "secondary", disabled: !this.saveState.introCompleted && this.saveState.currentLocation === "lab_intro" },
          ],
        }
      : this.mode === "pause"
        ? {
            eyebrow: "Pause",
            title: "Temporal Time-Out",
            notes: [
              "History remains unstable while you decide whether to keep fixing it.",
            ],
            buttons: [
              { id: "resume", label: "Resume", tone: "primary" },
              { id: "main-menu", label: "Main Menu", tone: "secondary" },
            ],
          }
        : this.mode === "finale"
          ? {
              eyebrow: "Vertical Slice Complete",
              title: "Present-Day Hub, But Worse",
              notes: [
                "The second shard is back, the hub is more scrambled, and the next batch of eras is begging for trouble.",
                "You can keep wandering the corrupted hub or start a fresh timeline.",
              ],
              buttons: [
                { id: "resume-chaos", label: "Keep Exploring", tone: "primary" },
                { id: "replay", label: "Restart Timeline", tone: "secondary" },
              ],
            }
          : null;

    const upgradePanel = this.mode === "upgrade"
      ? {
          title: "Upgrade Station",
          closeAction: "close-upgrades",
          cards: upgradeDefinitions.map((upgrade) => ({
            key: upgrade.key,
            label: upgrade.label,
            description: upgrade.description,
            level: this.saveState.upgrades[upgrade.key],
            maxLevel: upgrade.maxLevel,
            cost: upgrade.cost,
            disabled: !canUpgrade(this.saveState, upgrade.key),
          })),
        }
      : null;

    const dialogue = this.dialogue
      ? {
          title: this.dialogue.title,
          lines: [this.dialogue.lines[this.dialogue.index]],
          confirmAction: "dialogue-next",
          confirmLabel: "Continue",
        }
      : null;

    const snapshot: UISnapshot = {
      locationLabel: this.getLocationLabel(),
      objective: this.getObjectiveText(),
      missionLines,
      prompt: this.currentPrompt ?? (this.mode === "playing" ? "Move toward the next disaster." : null),
      banner: this.banner?.text ?? null,
      stats: this.getHudStats(),
      inventoryOpen: this.inventoryOpen,
      inventoryLines: this.getInventoryLines(),
      dialogue,
      sidePanel,
      upgradePanel,
      mobileWarning: mobileDevice,
    };
    this.ui.render(snapshot);
  }

  private getLocationLabel(): string {
    switch (this.activeLocation) {
      case "lab_intro":
        return "Dr. Chronos' Lab";
      case "hub":
        return `Present-Day Hub · Corruption Stage ${this.saveState.hubCorruptionStage}`;
      case "archean":
        return eraById.get("archean")?.displayTitle ?? "Archean";
      case "cambrian":
        return eraById.get("cambrian")?.displayTitle ?? "Cambrian";
      default:
        return "Broken Time Machine";
    }
  }

  private getObjectiveText(): string {
    if (this.activeLocation === "lab_intro") {
      return "Get outside and find out why the parking lot sounds carnivorous.";
    }
    if (this.activeLocation === "hub") {
      if (!this.saveState.completedMissions.includes("archean")) {
        return "Enter the Archean rift and recover the first machine shard.";
      }
      if (!canEnterRift(this.saveState, "cambrian")) {
        return "Capture 3 escaped creatures around the lab to triangulate the Cambrian shard.";
      }
      if (!this.saveState.completedMissions.includes("cambrian")) {
        return "Spend research points if needed, then dive into the Cambrian rift.";
      }
      return "The hub is more corrupted than ever. Vertical slice complete.";
    }
    if (this.activeLocation === "archean" && this.activeMission?.partCollected) {
      return `Run for the recall beam before the lava catches up (${this.activeMission.escapeTimer.toFixed(1)}s).`;
    }
    if (this.activeLocation === "archean") {
      return "Cross the volcanic canyon and recover the Archean shard.";
    }
    if (this.activeLocation === "cambrian") {
      return "Manage your oxygen, dodge the giant shrimp, and recover the Cambrian shard.";
    }
    return "Hold the timeline together.";
  }

  private getMissionLines(): string[] {
    if (this.activeLocation === "lab_intro") {
      return [
        "Follow the alarms through the damaged lab.",
        "Shoulder through the blast door to reach the present-day hub.",
      ];
    }
    if (this.activeLocation === "hub") {
      if (!this.saveState.completedMissions.includes("archean")) {
        return [
          "Talk to Dr. Chronos for the bare minimum of impossible instructions.",
          "Enter the Archean rift.",
        ];
      }
      if (!canEnterRift(this.saveState, "cambrian")) {
        return [
          `Captured around the hub: ${this.saveState.hubCreaturesCaptured}/3`,
          "Spend research points at the Upgrade Station whenever the math works out.",
        ];
      }
      if (!this.saveState.completedMissions.includes("cambrian")) {
        return [
          "Cambrian rift unlocked.",
          "Optional: buy Bubble Compression before testing it on anything with teeth.",
        ];
      }
      return [
        "Recovered parts: Archean and Cambrian.",
        "The rest of prehistory is still filing into the present one bad idea at a time.",
      ];
    }
    if (this.activeLocation === "archean") {
      return this.activeMission?.partCollected
        ? [
            "Escape sequence active.",
            "Return to the recall beam while the lava wall keeps moving.",
          ]
        : [
            "Retrieve the glowing machine shard.",
            "Ignore how loudly the volcano disagrees with this plan.",
          ];
    }
    if (this.activeLocation === "cambrian") {
      return [
        `Optional specimen captures: ${this.activeMission?.optionalCaptures ?? 0}/2`,
        `Oxygen remaining: ${this.player.oxygen.toFixed(1)}s`,
        "Retrieve the shard at the far trench when you're ready.",
      ];
    }
    return [];
  }

  private getHudStats(): Array<{ label: string; value: string }> {
    const stats = [
      { label: "Research", value: `${this.saveState.researchPoints} RP` },
      { label: "Capture", value: `Tier ${this.saveState.upgrades.capturePower}` },
    ];

    if (this.bounds.underwater) {
      stats.push({ label: "Oxygen", value: `${this.player.oxygen.toFixed(1)}s` });
    }

    stats.push({ label: "Rifts", value: this.saveState.unlockedRifts.join(", ") });
    return stats;
  }

  private getInventoryLines(): string[] {
    const captured = this.saveState.capturedCreatures.length
      ? this.saveState.capturedCreatures.join(", ")
      : "No creatures captured yet.";

    const parts = this.saveState.recoveredParts.length
      ? this.saveState.recoveredParts.join(", ")
      : "No machine shards recovered yet.";

    return [
      `Recovered shards: ${parts}`,
      `Captured species: ${captured}`,
      `Unlocked rifts: ${this.saveState.unlockedRifts.join(", ")}`,
      `Upgrades · Capture ${this.saveState.upgrades.capturePower} / Move ${this.saveState.upgrades.movement} / Dodge ${this.saveState.upgrades.dodge} / Oxygen ${this.saveState.upgrades.oxygen} / Hazard ${this.saveState.upgrades.hazardResistance}`,
    ];
  }
}
