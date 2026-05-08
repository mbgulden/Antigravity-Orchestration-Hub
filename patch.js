const fs = require('fs');
const path = require('path');

try {
    const contractManagerPath = 'src/engine/ContractManager.ts';
    console.log('Reading ' + contractManagerPath);
    let contractManagerContent = fs.readFileSync(contractManagerPath, 'utf8');

    const getAllContractsImplementation = `
    /**
     * Retrieves all active contracts for worker agents.
     */
    public getAllContracts(): AgentContract[] {
        const dir = this._getContractsDirPath();
        if (!dir || !fs.existsSync(dir)) return [];

        const contracts: AgentContract[] = [];
        try {
            const files = fs.readdirSync(dir);
            for (const file of files) {
                if (file.endsWith('.json')) {
                    try {
                        const content = fs.readFileSync(path.join(dir, file), 'utf8');
                        contracts.push(JSON.parse(content) as AgentContract);
                    } catch (e) {
                        console.error(\`[ContractManager] Failed to parse contract \${file}\`, e);
                    }
                }
            }
        } catch (e) {
            console.error(\`[ContractManager] Failed to read contracts directory\`, e);
        }
        return contracts;
    }
`;

    if (!contractManagerContent.includes('getAllContracts')) {
        const lastBracketIndex = contractManagerContent.lastIndexOf('}');
        contractManagerContent = contractManagerContent.substring(0, lastBracketIndex) + getAllContractsImplementation + '}\n';
        fs.writeFileSync(contractManagerPath, contractManagerContent, 'utf8');
        console.log('ContractManager.ts patched');
    } else {
        console.log('ContractManager already has getAllContracts');
    }

    const orchestratorAgentPath = 'src/engine/OrchestratorAgent.ts';
    console.log('Reading ' + orchestratorAgentPath);
    let orchestratorAgentContent = fs.readFileSync(orchestratorAgentPath, 'utf8');

    if (orchestratorAgentContent.includes(".filter(c => c.status === 'active')")) {
        orchestratorAgentContent = orchestratorAgentContent.replace(
            "const activeContracts = this._contractManager.getAllContracts().filter(c => c.status === 'active');",
            "const activeContracts = this._contractManager.getAllContracts();"
        );
        fs.writeFileSync(orchestratorAgentPath, orchestratorAgentContent, 'utf8');
        console.log('OrchestratorAgent.ts patched');
    } else {
        console.log('OrchestratorAgent does not have the filter string');
    }
} catch (e) {
    console.error(e);
}
