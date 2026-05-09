## YYYY-MM-DD - [LineageManager Async Directory Scanning]
**Learning:** When refactoring to check the existence of multiple files within a directory in Node.js, reading the directory once using `fs.promises.readdir` and caching the contents in a `Set` is significantly faster and more performant than performing individual `fs.promises.stat` or `fs.existsSync` calls for each file. This massively reduces file descriptor usage and prevents `EMFILE` limits when handling thousands of folders.
**Action:** Use this directory reading + `Set` approach for all similar bulk filesystem checks.
