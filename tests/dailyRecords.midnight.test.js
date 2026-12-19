const test = require("node:test");
const assert = require("node:assert/strict");
const { buildDailyRecords } = require("../shared/dailyRecords");

test("윤일 자정 전후의 섭취 기록을 현지 날짜별로 나눠 다음 날 수면 기록과 연결한다", () => {
  const records = [
    { intakeTime: "2024-03-01T00:00:00+09:00", caffeineMg: 30 },
    { intakeTime: "2024-02-29T23:59:00+09:00", caffeineMg: 80 },
  ];
  const sleepLogs = [
    { date: "2024-03-01", sleepOnsetDifficulty: "hard", refreshScore: 2 },
    { date: "2024-03-02", sleepOnsetDifficulty: "easy", refreshScore: 5 },
  ];

  assert.deepEqual(buildDailyRecords(records, sleepLogs), [
    {
      date: "2024-02-29",
      sleepDate: "2024-03-01",
      drinks: ["23:59"],
      caffeineMg: 80,
      refreshScore: 2,
      sleepDifficulty: true,
    },
    {
      date: "2024-03-01",
      sleepDate: "2024-03-02",
      drinks: ["00:00"],
      caffeineMg: 30,
      refreshScore: 5,
      sleepDifficulty: false,
    },
  ]);
});
