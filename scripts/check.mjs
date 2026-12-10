// Syntax-checks every script in the extension and validates manifest.json.
// Usage: npm run check
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const MODULES = ['background.js', 'popup.js', 'lib/shared.js', 'lib/api.js'];
const CLASSIC = ['content.js'];
let failed = 0;

function check(file, isModule) {
  const args = isModule ? ['--input-type=module', '--check'] : ['--check', file];
  const res = spawnSync(process.execPath, args, {
    input: isModule ? readFileSync(file) : undefined,
    encoding: 'utf8',
  });
  if (res.status === 0) {
    console.log(`ok   ${file}`);
  } else {
    failed++;
    console.error(`FAIL ${file}\n${res.stderr}`);
  }
}

MODULES.forEach(f => check(f, true));
CLASSIC.forEach(f => check(f, false));

try {
  const manifest = JSON.parse(readFileSync('manifest.json', 'utf8'));
  if (manifest.manifest_version !== 3) throw new Error('manifest_version must be 3');
  console.log(`ok   manifest.json (v${manifest.version})`);
} catch (e) {
  failed++;
  console.error(`FAIL manifest.json: ${e.message}`);
}

process.exit(failed ? 1 : 0);
