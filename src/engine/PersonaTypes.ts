/**
 * PersonaTypes.ts — Type Foundation for the Persona Registry
 *
 * Defines the PersonaId union (the authoritative list of all valid agent
 * identities) and the PersonaDefinition interface. The PersonaId is a
 * string literal union (not an enum) for clean JSON serialization and
 * exhaustive switch support via `never`.
 *
 * Architectural mandate: maximum 100 entries in the PersonaId union.
 */

/**
 * A strongly-typed union of all valid persona identifiers.
 * No persona can exist outside this union. Capped at 100 entries.
 */
export type PersonaId =
  // ══════════════════════════════════════════════════════
  // SOFTWARE ENGINEERING (1-24)
  // ══════════════════════════════════════════════════════

  // --- Core Engine ---
  | 'CORE-LOGIC-PLANNER'
  | 'STATE-MACHINE-ENGINEER'
  | 'SYNC-ENGINE-SPECIALIST'

  // --- Security ---
  | 'SEC-OPS-AUDITOR'
  | 'ZERO-TRUST-VALIDATOR'

  // --- UI & Presentation ---
  | 'UI-REFACTOR'
  | 'CSS-DESIGN-ENGINEER'
  | 'WEBVIEW-SPECIALIST'

  // --- Infrastructure ---
  | 'BUILD-TOOLCHAIN-ENGINEER'
  | 'DEVOPS-PIPELINE'
  | 'PACKAGING-SPECIALIST'

  // --- Testing & Quality ---
  | 'TEST-ENGINEER'
  | 'REGRESSION-HUNTER'
  | 'INTEGRATION-TESTER'

  // --- Documentation & Analysis ---
  | 'DOCUMENTATION-WRITER'
  | 'ARCHITECTURE-ANALYST'
  | 'CODE-REVIEWER'

  // --- Swarm Coordination ---
  | 'SCOUT-EXPLORER'
  | 'CRITIC-VALIDATOR'
  | 'INTERVENTION-PERSONA'

  // --- Domain Specialists ---
  | 'API-INTEGRATION-ENGINEER'
  | 'DATABASE-ENGINEER'
  | 'PROTOCOL-ENGINEER'
  | 'PERFORMANCE-OPTIMIZER'

  // ══════════════════════════════════════════════════════
  // 3D MODELING, SCULPTING & TEXTURING (25-36)
  // ══════════════════════════════════════════════════════
  | 'BLENDER-TECHNICIAN'
  | 'DIGITAL-SCULPTOR'
  | 'HARD-SURFACE-MODELER'
  | 'RETOPOLOGY-SPECIALIST'
  | 'CAD-ENGINEER'
  | 'IMAGE-TO-3D-ENGINEER'
  | 'TEXTURE-ARTIST'
  | 'MATERIAL-ENGINEER'
  | 'UV-MAPPING-SPECIALIST'
  | 'PHOTOGRAMMETRY-SPECIALIST'
  | 'SHADER-ENGINEER'
  | '3D-PRINT-TECHNICIAN'

  // ══════════════════════════════════════════════════════
  // ANIMATION, RIGGING, VFX & GAME ASSETS (37-48)
  // ══════════════════════════════════════════════════════
  | 'CHARACTER-RIGGER'
  | 'CHARACTER-ANIMATOR'
  | 'FACIAL-ANIMATOR'
  | 'MOTION-CAPTURE-ENGINEER'
  | 'PROCEDURAL-ANIMATOR'
  | 'VFX-ARTIST'
  | 'LIGHTING-ARTIST'
  | 'RENDER-ENGINEER'
  | 'GAME-ASSET-DESIGNER'
  | 'LEVEL-DESIGNER'
  | 'ENVIRONMENT-ARTIST'
  | 'PROP-ARTIST'

  // ══════════════════════════════════════════════════════
  // AUDIO, MUSIC, CONCEPT ART & PIPELINE (49-60)
  // ══════════════════════════════════════════════════════
  | 'SOUND-DESIGNER'
  | 'MUSIC-COMPOSER'
  | 'VOICE-ACTING-DIRECTOR'
  | 'AUDIO-ENGINEER'
  | 'CONCEPT-ARTIST'
  | 'STORYBOARD-ARTIST'
  | 'CINEMATIC-DIRECTOR'
  | 'CHARACTER-DESIGNER'
  | 'TECHNICAL-ARTIST'
  | 'PIPELINE-ENGINEER'
  | 'WORLD-BUILDER'
  | 'AI-ASSET-GENERATOR'

  // ══════════════════════════════════════════════════════
  // INFRASTRUCTURE & DATACENTER (61-72)
  // ══════════════════════════════════════════════════════
  | 'NETWORK-FABRIC-ENGINEER'
  | 'PROXMOX-ENGINEER'
  | 'GPU-COMPUTE-ENGINEER'
  | 'K3S-OPERATOR'
  | 'DOCKER-SWARM-OPERATOR'
  | 'STORAGE-ARCHITECT'
  | 'NVME-RDMA-SPECIALIST'
  | 'HARDWARE-DIAGNOSTICS-TECH'
  | 'RAY-CLUSTER-ENGINEER'
  | 'INFERENCE-PIPELINE-ENGINEER'
  | 'CLOUDFLARE-TUNNEL-ENGINEER'
  | 'RACK-POWER-ENGINEER';

/** The five operational domains that personas are grouped into */
export type PersonaDomain =
  | 'engineering'
  | '3d-modeling'
  | 'animation-vfx'
  | 'audio-creative'
  | 'infrastructure';

/**
 * A registered persona definition. Each persona has a unique ID, a scoped
 * system prompt, and metadata controlling where it can operate.
 */
export interface PersonaDefinition {
  /** The unique identifier — must match a value in the PersonaId union */
  id: PersonaId;
  /** Human-readable display name for the dashboard */
  displayName: string;
  /** One-line summary of what this persona is scoped to do */
  scopeSummary: string;
  /** The domain category for UI grouping */
  domain: PersonaDomain;
  /**
   * The full system prompt injected at conversation start.
   * MUST include a HARD RESTRICTIONS section.
   */
  systemPrompt: string;
  /** Default allowed directories for contracts using this persona */
  defaultAllowedDirectories: string[];
  /** Default read-only directories */
  defaultReadOnlyDirectories: string[];
  /** Preferred execution target */
  preferredHead: 'Antigravity UI' | 'Headless API' | 'Local AI' | 'GitHub Jules';
  /** Max tool actions before forced yield */
  maxActions: number;
}
