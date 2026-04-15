const fs = require('fs');
const path = require('path');

function walkDir(dir, callback) {
    if (!fs.existsSync(dir)) return;
    fs.readdirSync(dir).forEach(f => {
        let dirPath = path.join(dir, f);
        if (dirPath.includes('node_modules') || dirPath.includes('.git') || dirPath.includes('dist') || dirPath.includes('out') || dirPath.includes('.agents')) return;
        let isDirectory = fs.statSync(dirPath).isDirectory();
        isDirectory ? walkDir(dirPath, callback) : callback(dirPath);
    });
}

function processFile(filePath) {
    if (!filePath.endsWith('.ts') && !filePath.endsWith('.md') && !filePath.endsWith('.json') && !filePath.endsWith('.html')) return;
    
    let content = fs.readFileSync(filePath, 'utf8');
    let original = content;
    
    // Replace names
    content = content.replace(/Auto-Continue Plus Plus/ig, 'Antigravity Orchestration Hub');
    content = content.replace(/Auto-Continue\+\+/ig, 'Antigravity Orchestration Hub');
    content = content.replace(/auto-continue-plus-plus/ig, 'antigravity-orchestration-hub');
    
    // Replace titles / user facing
    content = content.replace(/Auto-Continue Swarm:/g, 'Antigravity Swarm:');
    content = content.replace(/Auto-Continue:/g, 'Antigravity:');
    content = content.replace(/Auto-Continue /g, 'Antigravity ');
    content = content.replace(/Auto-Continue/g, 'Antigravity Orchestration Hub');
    
    // We want to restore internal settings and commands if they got mangled
    // They are usually auto-continue. or autoContinue.
    content = content.replace(/Antigravity Orchestration Hub\./g, 'auto-continue.');
    
    if (content !== original) {
        fs.writeFileSync(filePath, content, 'utf8');
        console.log('Updated: ' + filePath);
    }
}

walkDir('.', processFile);
