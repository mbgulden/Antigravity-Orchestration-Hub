const fs = require('fs');
const path = require('path');

try {
    const contractManagerPath = 'src/engine/ContractManager.ts';
    console.log('Reading ' + contractManagerPath);
    let content = fs.readFileSync(contractManagerPath, 'utf8');

    if (!content.includes('personaId?: string;')) {
        content = content.replace(
            "    localContextMax?: number;\n}",
            "    localContextMax?: number;\n    personaId?: string;\n    scopeBox?: {\n        allowed_files: string[];\n        forbidden_directories: string[];\n        max_actions: number;\n        objective_exit_criteria: string;\n    };\n}"
        );
        fs.writeFileSync(contractManagerPath, content, 'utf8');
        console.log('ContractManager.ts patched with personaId and scopeBox');
    } else {
        console.log('ContractManager already has personaId');
    }
} catch (e) {
    console.error(e);
}
