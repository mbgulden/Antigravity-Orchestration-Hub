import * as fs from 'fs';
import * as path from 'path';

export interface KnowledgeEntry {
    relativePath: string;
    description: string;
    wordCount: number;
}

export interface KnowledgeIndex {
    generatedAt: string;
    entries: KnowledgeEntry[];
}

export class KnowledgeIndexer {
    private static _cachedIndex: KnowledgeIndex | null = null;
    private static _lastMaxMtimeMs: number = 0;

    /**
     * Rebuilds or retrieves the cached KnowledgeIndex from .agents/knowledge.
     */
    public static generateIndex(workspaceRoot: string): KnowledgeIndex {
        const knowledgeDir = path.join(workspaceRoot, '.agents', 'knowledge');
        
        if (!fs.existsSync(knowledgeDir)) {
            return { generatedAt: new Date().toISOString(), entries: [] };
        }

        const mdFiles = this._findMarkdownFiles(knowledgeDir);
        let currentMaxMtimeMs = 0;
        
        // Find newest modification time
        for (const file of mdFiles) {
            try {
                const stat = fs.statSync(file);
                if (stat.mtimeMs > currentMaxMtimeMs) {
                    currentMaxMtimeMs = stat.mtimeMs;
                }
            } catch (e) {
                // Ignore file access errors
            }
        }

        // Return cache if unbroken
        if (this._cachedIndex && currentMaxMtimeMs <= this._lastMaxMtimeMs) {
            return this._cachedIndex;
        }

        const entries: KnowledgeEntry[] = [];

        for (const file of mdFiles) {
            try {
                const relativePath = path.relative(workspaceRoot, file).replace(/\\/g, '/');
                const content = fs.readFileSync(file, 'utf8');
                const description = this._extractDescription(content);
                // Approximate word count
                const wordCount = content.split(/\s+/).filter(w => w.trim().length > 0).length;

                entries.push({
                    relativePath,
                    description,
                    wordCount
                });
            } catch (e) {
                console.error(`[KnowledgeIndexer] Failed to process file ${file}:`, e);
            }
        }

        this._cachedIndex = {
            generatedAt: new Date().toISOString(),
            entries: entries.sort((a, b) => a.relativePath.localeCompare(b.relativePath))
        };
        this._lastMaxMtimeMs = currentMaxMtimeMs;

        return this._cachedIndex;
    }

    /**
     * Invalidate the cache explicitly if required.
     */
    public static invalidateCache(): void {
        this._cachedIndex = null;
        this._lastMaxMtimeMs = 0;
    }

    private static _findMarkdownFiles(dir: string, fileList: string[] = []): string[] {
        let items: fs.Dirent[] = [];
        try {
            items = fs.readdirSync(dir, { withFileTypes: true });
        } catch (e) {
            return fileList;
        }

        for (const item of items) {
            const fullPath = path.join(dir, item.name);
            if (item.isDirectory()) {
                this._findMarkdownFiles(fullPath, fileList);
            } else if (item.isFile() && item.name.toLowerCase().endsWith('.md')) {
                fileList.push(fullPath);
            }
        }
        return fileList;
    }

    /**
     * Extracts a concise intent blurb from either YAML frontmatter or the first substantial paragraph.
     */
    private static _extractDescription(content: string): string {
        const trimmed = content.trim();
        if (!trimmed) return 'Empty document';

        // Check for YAML frontmatter
        const frontmatterRegex = /^---\r?\n([\s\S]*?)\r?\n---/;
        const match = trimmed.match(frontmatterRegex);

        if (match && match[1]) {
            const yamlContent = match[1];
            // Look for a `description: "..."` or `summary: "..."` line in the YAML
            const descMatch = yamlContent.match(/^(?:description|summary):\s*(.+$)/im);
            if (descMatch && descMatch[1]) {
                return descMatch[1].replace(/['"]/g, '').trim();
            }
        }

        // Strip the frontmatter block if no description found, to parse actual text
        const contentWithoutFrontmatter = trimmed.replace(frontmatterRegex, '').trim();

        // Find the first paragraph that isn't a heading
        const lines = contentWithoutFrontmatter.split(/\r?\n/);
        for (const line of lines) {
            const l = line.trim();
            // Skip empty lines or headings
            if (l.length > 0 && !l.startsWith('#') && !l.startsWith('>') && !l.startsWith('![')) {
                // Return first 150 characters to keep payload tight
                return l.length > 150 ? l.substring(0, 147) + '...' : l;
            }
        }

        return 'No description available.';
    }
}
