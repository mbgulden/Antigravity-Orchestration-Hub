# Jules CLI and API Integration Patterns

To execute the mass-scale background configurations detailed in the orchestration workflows, Antigravity requires robust Node.js integration logic. 

Below are the refined API patterns synthesized from the Jules internal documentation.

## 1. REST API Configuration

Jules exposes `https://jules.googleapis.com/v1alpha/sessions`. Authentication is via standard `x-goog-api-key` headers.

### Headless Session Dispatcher (TypeScript Snippet)

This snippet demonstrates how `JulesExecutor.ts` can programmatically spawn a new Jules task in the cloud, bypassing the GitHub UI.

```typescript
import * as https from 'https';

export async function dispatchJulesTask(repo: string, branch: string, taskInstruction: string, apiKey: string): Promise<string> {
    const payload = JSON.stringify({
        session: {
            source: `sources/${repo}`,
            branch: branch,
            task: {
                prompt: taskInstruction,
                allowNativeBuilds: true
            }
        }
    });

    return new Promise((resolve, reject) => {
        const req = https.request('https://jules.googleapis.com/v1alpha/sessions', {
            method: 'POST',
            headers: {
                'x-goog-api-key': apiKey,
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(payload)
            }
        }, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                if (res.statusCode === 200) {
                    const parsed = JSON.parse(data);
                    resolve(parsed.name); // returns sessions/{sessionId}
                } else {
                    reject(new Error(`Jules API Error: ${res.statusCode} ${data}`));
                }
            });
        });
        
        req.on('error', reject);
        req.write(payload);
        req.end();
    });
}
```

## 2. CLI Tooling Integration

Jules also offers a CLI (`jules-cli`) for local environment testing and CI/CD pipelines.

### Automated Local Testing Script

If Antigravity wants to test a Jules plan against the local repo *before* committing it to the cloud, it can invoke the CLI. Ensure the `jules` binary is installed in the path.

```bash
# Example: Triggering a headless plan generation locally
jules plan --prompt "Migrate all CSS files to Tailwind classes" --repo my-repo --branch feature/tailwind

# Example: Fetching the status of concurrent activities
jules activities list --session-id "sessions/1234abcd"
```

## 3. Best Practices for Polling

When polling the activities endpoint to check on the 60 concurrent tasks:
- **Do not poll aggressively**: Use exponential backoff or poll once every 15-30 seconds.
- Use `pageSize` tokens to fetch bulk session statuses.

```bash
curl -H "x-goog-api-key: $JULES_API_KEY" "https://jules.googleapis.com/v1alpha/sessions?pageSize=50"
```
