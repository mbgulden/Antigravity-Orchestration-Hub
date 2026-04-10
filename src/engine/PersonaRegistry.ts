import type { PersonaId, PersonaDefinition, PersonaDomain } from './PersonaTypes';
import { ENGINEERING_PERSONAS } from './personas/EngineeringPersonas';
import { MODELING_3D_PERSONAS } from './personas/Modeling3DPersonas';
import { ANIMATION_VFX_PERSONAS } from './personas/AnimationVFXPersonas';
import { AUDIO_CREATIVE_PERSONAS } from './personas/AudioCreativePersonas';
import { INFRASTRUCTURE_PERSONAS } from './personas/InfrastructurePersonas';

/**
 * PersonaRegistry — Immutable Persona Lookup Hub
 *
 * Merges all five domain persona arrays into a single immutable Map,
 * enforces the 100-persona architectural cap, and provides typed
 * query helpers for the Swarm Orchestrator and OrchestratorAgent.
 *
 * Why a static module-level Map instead of a class:
 * - Personas are defined at build time, not runtime. There is no
 *   "instance" needed — the registry IS the data.
 * - Module-level initialization ensures the cap and duplicate checks
 *   run exactly once, at extension activation time.
 */

/** Maximum allowed personas — architectural mandate */
const PERSONA_CAP = 100;

/** Immutable persona registry built from all domain files */
const REGISTRY: Map<PersonaId, PersonaDefinition> = new Map();

// Merge all domain persona arrays into the registry
const ALL_PERSONAS: PersonaDefinition[] = [
  ...ENGINEERING_PERSONAS,
  ...MODELING_3D_PERSONAS,
  ...ANIMATION_VFX_PERSONAS,
  ...AUDIO_CREATIVE_PERSONAS,
  ...INFRASTRUCTURE_PERSONAS,
];

// Runtime cap enforcement — hard fail if architectural limit exceeded
if (ALL_PERSONAS.length > PERSONA_CAP) {
  throw new Error(
    `[PersonaRegistry] FATAL: ${ALL_PERSONAS.length} personas registered, exceeding cap of ${PERSONA_CAP}.`
  );
}

// Build the registry map with duplicate detection
for (const persona of ALL_PERSONAS) {
  if (REGISTRY.has(persona.id)) {
    throw new Error(`[PersonaRegistry] FATAL: Duplicate persona ID "${persona.id}".`);
  }
  REGISTRY.set(persona.id, persona);
}

// ─── Public Query API ───────────────────────────────────────

/**
 * Retrieves a persona definition by its typed ID.
 * Throws if the persona is not found — callers can trust the return type.
 *
 * @param id - A valid PersonaId from the union type.
 * @returns The full PersonaDefinition for the requested persona.
 * @throws Error if the ID is not registered (should never happen with typed inputs).
 */
export function getPersona(id: PersonaId): PersonaDefinition {
  const persona = REGISTRY.get(id);
  if (!persona) {
    throw new Error(
      `[PersonaRegistry] Persona "${id}" not found in registry. ` +
      `This indicates a PersonaId union / definition mismatch.`
    );
  }
  return persona;
}

/**
 * Type guard: validates whether an arbitrary string is a registered PersonaId.
 *
 * Used by SwarmPlanner to validate LLM-generated role strings against
 * the registry before accepting them.
 *
 * @param candidate - Any string to test.
 * @returns True if the string is a registered PersonaId.
 */
export function isValidPersonaId(candidate: string): candidate is PersonaId {
  return REGISTRY.has(candidate as PersonaId);
}

/**
 * Returns all registered PersonaId values as an array.
 *
 * Used by SwarmPlanner to inject the valid persona list into the
 * LLM decomposition prompt, constraining role assignment.
 *
 * @returns Array of all registered PersonaIds (currently 72, max 100).
 */
export function getAllPersonaIds(): PersonaId[] {
  return Array.from(REGISTRY.keys());
}

/**
 * Returns all persona definitions belonging to a specific domain.
 *
 * Used by the Dashboard UI to group personas for display and
 * by the SwarmPlanner for domain-aware task routing.
 *
 * @param domain - The domain to filter by.
 * @returns Array of PersonaDefinitions matching the domain.
 */
export function getPersonasByDomain(domain: PersonaDomain): PersonaDefinition[] {
  return ALL_PERSONAS.filter(p => p.domain === domain);
}
