const fs = require('fs');

async function measure() {
    console.time('sync');
    // simulate sync code
    for(let i=0; i<100; i++){
        fs.readdirSync('.');
        try { fs.readFileSync('package.json', 'utf8') } catch(e){}
    }
    console.timeEnd('sync');

    console.time('async');
    // simulate async code
    for(let i=0; i<100; i++){
        await fs.promises.readdir('.');
        try { await fs.promises.readFile('package.json', 'utf8') } catch(e){}
    }
    console.timeEnd('async');
}

measure();
