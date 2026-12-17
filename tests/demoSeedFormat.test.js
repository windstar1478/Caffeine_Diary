const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { seedDemoData } = require('../server/services/demoSeed');

for (const file of ['records.json', 'sleep.json']) {
  test(file + '이 배열이 아니면 두 기록 파일을 모두 보존한다', (t) => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'demo-seed-'));
    t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
    const files = { 'records.json': '[]', 'sleep.json': '[]' };
    files[file] = '{"id":"keep"}';
    for (const [name, value] of Object.entries(files)) {
      fs.writeFileSync(path.join(dataDir, name), value);
    }
    fs.writeFileSync(path.join(dataDir, 'seed.json'), '{"records":[],"sleep":[]}');
    assert.throws(() => seedDemoData({ dataDir }), /배열/);
    for (const [name, value] of Object.entries(files)) {
      assert.equal(fs.readFileSync(path.join(dataDir, name), 'utf8'), value);
    }
  });
}
