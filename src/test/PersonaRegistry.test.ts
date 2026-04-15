import * as assert from 'assert';
import { getPersona, isValidPersonaId, getAllPersonaIds, getPersonasByDomain } from '../engine/PersonaRegistry';
import type { PersonaId } from '../engine/PersonaTypes';
import { ENGINEERING_PERSONAS } from '../engine/personas/EngineeringPersonas';
import { MODELING_3D_PERSONAS } from '../engine/personas/Modeling3DPersonas';
import { ANIMATION_VFX_PERSONAS } from '../engine/personas/AnimationVFXPersonas';
import { AUDIO_CREATIVE_PERSONAS } from '../engine/personas/AudioCreativePersonas';
import { INFRASTRUCTURE_PERSONAS } from '../engine/personas/InfrastructurePersonas';

suite('PersonaRegistry Test Suite', () => {
    test('getAllPersonaIds returns exactly 72 personas', () => {
        const ids = getAllPersonaIds();
        assert.strictEqual(ids.length, 72, 'Should have exactly 72 registered personas');
    });

    test('getPersona retrieves a valid persona with mapped fields', () => {
        const p = getPersona('CORE-LOGIC-PLANNER');
        assert.strictEqual(p.id, 'CORE-LOGIC-PLANNER');
        assert.strictEqual(p.domain, 'engineering');
        assert.ok(p.systemPrompt.includes('HARD RESTRICTIONS:'), 'System prompt must include hard restrictions');
    });

    test('getPersona throws Error for unregistered IDs', () => {
        assert.throws(
            () => getPersona('NOT-A-REAL-PERSONA' as PersonaId),
            /not found in registry/,
            'Should throw error for unregistered persona ID'
        );
    });

    test('isValidPersonaId identifies registered and unregistered strings', () => {
        assert.strictEqual(isValidPersonaId('SEC-OPS-AUDITOR'), true);
        assert.strictEqual(isValidPersonaId('CHARACTER-RIGGER'), true);
        assert.strictEqual(isValidPersonaId('RANDOM-STRING'), false);
    });

    test('getPersonasByDomain groups personas correctly', () => {
        const engineering = getPersonasByDomain('engineering');
        assert.strictEqual(engineering.length, ENGINEERING_PERSONAS.length);

        const modeling3d = getPersonasByDomain('3d-modeling');
        assert.strictEqual(modeling3d.length, MODELING_3D_PERSONAS.length);

        const animationVFX = getPersonasByDomain('animation-vfx');
        assert.strictEqual(animationVFX.length, ANIMATION_VFX_PERSONAS.length);

        const audioCreative = getPersonasByDomain('audio-creative');
        assert.strictEqual(audioCreative.length, AUDIO_CREATIVE_PERSONAS.length);

        const infra = getPersonasByDomain('infrastructure');
        assert.strictEqual(infra.length, INFRASTRUCTURE_PERSONAS.length);
    });
});
