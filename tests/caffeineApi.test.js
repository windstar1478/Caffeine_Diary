const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const router = require('../server/routes/caffeine');

test('카페인 상태 API: bedtime 형식 검사', async () => {
  const app = express();
  app.use('/api/caffeine', router);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/caffeine/status`;
  const status = async (query) => (await fetch(`${base}${query}`)).status;
  try {
    // 정상 형식과 기본값
    assert.equal(await status('?bedtime=23:00'), 200);
    assert.equal(await status('?bedtime=00:30'), 200);
    assert.equal(await status(''), 200);

    const ok = await (await fetch(`${base}?bedtime=23:00`)).json();
    assert.match(ok.cutoffTime, /^\d{2}:\d{2}$/);

    // 잘못된 형식은 0mg '안전' 대신 400
    for (const bad of ['abc', '25:00', '7:30', '23:60', '23:00:00']) {
      const response = await fetch(`${base}?bedtime=${encodeURIComponent(bad)}`);
      assert.equal(response.status, 400, bad);
      assert.ok((await response.json()).error, bad);
    }
    // 같은 이름을 두 번 보내면 배열이 되어 들어온다
    assert.equal(await status('?bedtime=23:00&bedtime=22:00'), 400);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});
