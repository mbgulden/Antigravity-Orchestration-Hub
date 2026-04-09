const http = require('http');

async function testPort(port) {
    try {
        console.log(`Probing port ${port}...`);
        const targets = await new Promise((resolve, reject) => {
            const req = http.request({
                method: 'GET',
                hostname: '127.0.0.1',
                port: port,
                path: '/json/list',
                // Host header removed to let Node generate `127.0.0.1:65045` automatically
            }, (res) => {
                let data = '';
                res.on('data', chunk => data += chunk);
                res.on('end', () => {
                    if (res.statusCode !== 200) {
                        return reject(new Error(`HTTP ${res.statusCode}: ${data}`));
                    }
                    try { resolve(JSON.parse(data)); } catch(e) { reject(e); }
                });
            });
            req.on('error', reject);
            req.end();
        });
        console.log(`Port ${port} success! Found ${targets.length} targets`);
        console.log(targets.map(t => t.title || t.url));
    } catch(e) {
        console.log(`Port ${port} Error: ${e.message}`);
    }
}

testPort(9000);
testPort(65045);
testPort(65046);
