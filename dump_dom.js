const http = require('http');
const WebSocket = require('ws');
const fs = require('fs');

async function dumpDom(port) {
    console.log(`Probing port ${port}...`);
    try {
        const targets = await new Promise((resolve, reject) => {
            http.get(`http://127.0.0.1:${port}/json/list`, (res) => {
                let data = '';
                res.on('data', chunk => data += chunk);
                res.on('end', () => {
                    resolve(JSON.parse(data));
                });
            }).on('error', reject);
        });

        const target = targets.find(t => t.type === 'page' || t.title.includes('Antigravity') || t.url.includes('workbench'));
        if (!target) {
            console.log('No suitable target found on port ' + port);
            return;
        }

        console.log(`Found target: ${target.title} (${target.url})`);
        const ws = new WebSocket(target.webSocketDebuggerUrl);

        ws.on('open', () => {
            ws.send(JSON.stringify({
                id: 1,
                method: 'Runtime.evaluate',
                params: {
                    expression: 'document.body.outerHTML',
                    returnByValue: true
                }
            }));
        });

        ws.on('message', (data) => {
            const response = JSON.parse(data);
            if (response.id === 1 && response.result && response.result.result) {
                fs.writeFileSync('dom_dump_agent_manager.html', response.result.result.value);
                console.log('DOM saved to dom_dump_agent_manager.html');
                ws.close();
            }
        });

    } catch (e) {
        console.log(`Error on port ${port}: ${e.message}`);
    }
}

dumpDom(9000);
