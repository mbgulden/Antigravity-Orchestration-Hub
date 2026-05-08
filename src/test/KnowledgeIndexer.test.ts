import * as assert from 'assert';
import * as fs from 'fs';
import * as path from 'path';
import { KnowledgeIndexer } from '../engine/KnowledgeIndexer';

suite('KnowledgeIndexer Constraint Testing Suite', () => {

    const FAKE_WORKSPACE = path.join(__dirname, 'fake_workspace');
    const KNOWLEDGE_DIR = path.join(FAKE_WORKSPACE, '.agents', 'knowledge');

    setup(() => {
        KnowledgeIndexer.invalidateCache();

        if (fs.existsSync(FAKE_WORKSPACE)) {
            fs.rmSync(FAKE_WORKSPACE, { recursive: true, force: true });
        }
        
        fs.mkdirSync(KNOWLEDGE_DIR, { recursive: true });
    });

    teardown(() => {
        if (fs.existsSync(FAKE_WORKSPACE)) {
            fs.rmSync(FAKE_WORKSPACE, { recursive: true, force: true });
        }
    });

    test('KnowledgeIndexer handles empty directories gracefully', () => {
        const index = KnowledgeIndexer.generateIndex(FAKE_WORKSPACE);
        assert.strictEqual(index.entries.length, 0);
    });

    test('KnowledgeIndexer extracts descriptions from YAML frontmatter', () => {
        const fileContent = `---
title: "Agent Ops"
description: "Master architecture node for cloud executions."
---
We don't care about this text.`;

        const subDir = path.join(KNOWLEDGE_DIR, 'architecture');
        fs.mkdirSync(subDir, { recursive: true });

        fs.writeFileSync(path.join(subDir, 'doc1.md'), fileContent, 'utf8');

        const index = KnowledgeIndexer.generateIndex(FAKE_WORKSPACE);
        assert.strictEqual(index.entries.length, 1);
        
        // Convert to posix style path separator for consistent assertions
        const relative = index.entries[0].relativePath.replace(/\\/g, '/');
        assert.strictEqual(relative, '.agents/knowledge/architecture/doc1.md');
        assert.strictEqual(index.entries[0].description, 'Master architecture node for cloud executions.');
    });

    test('KnowledgeIndexer extracts descriptions from headings and paragraphs if YAML missing', () => {
        const fileContent = `
# Master Blueprint

This is the very first paragraph that explains what the document is for. It should be extracted safely.

## Ignored section
Should not be text.
`;

        fs.writeFileSync(path.join(KNOWLEDGE_DIR, 'doc2.md'), fileContent, 'utf8');

        const index = KnowledgeIndexer.generateIndex(FAKE_WORKSPACE);
        assert.strictEqual(index.entries.length, 1);
        assert.strictEqual(index.entries[0].description, 'This is the very first paragraph that explains what the document is for. It should be extracted safely.');
    });

    test('KnowledgeIndexer uses cache when no file modifications occurred', () => {
        // Create initial index
        fs.writeFileSync(path.join(KNOWLEDGE_DIR, 'doc3.md'), 'Init', 'utf8');
        const firstIndex = KnowledgeIndexer.generateIndex(FAKE_WORKSPACE);
        
        // Generate immediately again
        const secondIndex = KnowledgeIndexer.generateIndex(FAKE_WORKSPACE);

        assert.strictEqual(firstIndex, secondIndex, 'Should return the exact same cached reference');
        assert.strictEqual(firstIndex.generatedAt, secondIndex.generatedAt, 'Timestamps should be identical');
    });

    test('KnowledgeIndexer breaks cache when file metadata changes', async () => {
        // Create initial index
        const filePath = path.join(KNOWLEDGE_DIR, 'doc4.md');
        fs.writeFileSync(filePath, 'Init', 'utf8');
        const firstIndex = KnowledgeIndexer.generateIndex(FAKE_WORKSPACE);
        
        // Wait a tiny bit and touch the file to mutate mtime
        await new Promise(resolve => setTimeout(resolve, 50));
        
        // Append something to force an mtime refresh
        fs.appendFileSync(filePath, '\nUpdate');

        const secondIndex = KnowledgeIndexer.generateIndex(FAKE_WORKSPACE);

        // Timestamps should shift indicating a fresh generation
        assert.notStrictEqual(firstIndex.generatedAt, secondIndex.generatedAt, 'Cache should miss due to mtime increment');
    });
});
