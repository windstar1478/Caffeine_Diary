const assert = require("node:assert/strict");
const { buildDailyRecords } = require("../shared/dailyRecords");
const { calculateAverageCutoff, calculateSleepDifficultyRates } = require("../shared/stats");

const records = [
  { drinkName: "아메리카노", caffeineMg: 150, intakeTime: "2026-11-16T14:00:00+09:00" },
  { drinkName: "에스프레소", caffeineMg: 75, intakeTime: "2026-11-16T09:30:00+09:00" },
  { drinkName: "레드불", caffeineMg: 62.5, intakeTime: "2026-11-17T19:10:00+09:00" },
  { drinkName: "라떼", caffeineMg: 75, intakeTime: "2026-11-19T10:00:00+09:00" }, // 수면 기록 없음
];
const sleepLogs = [
  { date: "2026-11-17", sleepOnsetDifficulty: "easy", refreshScore: 4 },   // 11-16 밤
  { date: "2026-11-18", sleepOnsetDifficulty: "hard", refreshScore: 2 },   // 11-17 밤
  { date: "2026-11-19", sleepOnsetDifficulty: "normal", refreshScore: 5 }, // 11-18 밤 (섭취 없음)
];

// 1. 수면 기록 전날 섭취와 짝짓기, 시각 정렬, 총량 합산, hard만 true
const daily = buildDailyRecords(records, sleepLogs);
assert.deepEqual(daily, [
  { date: "2026-11-16", sleepDate: "2026-11-17", drinks: ["09:30", "14:00"], caffeineMg: 225, refreshScore: 4, sleepDifficulty: false },
  { date: "2026-11-17", sleepDate: "2026-11-18", drinks: ["19:10"], caffeineMg: 62.5, refreshScore: 2, sleepDifficulty: true },
  { date: "2026-11-18", sleepDate: "2026-11-19", drinks: [], caffeineMg: 0, refreshScore: 5, sleepDifficulty: false },
]);

// 2. 기본값: 수면 기록 없는 섭취일(11-19)은 제외 / includeUnrated면 null로 포함
const withUnrated = buildDailyRecords(records, sleepLogs, { includeUnrated: true });
assert.equal(withUnrated.length, 4);
assert.deepEqual(withUnrated[3], {
  date: "2026-11-19", sleepDate: "2026-11-20", drinks: ["10:00"], caffeineMg: 75, refreshScore: null, sleepDifficulty: null,
});

// 3. 월말·연말 경계
assert.equal(buildDailyRecords([], [{ date: "2027-01-01", sleepOnsetDifficulty: "easy", refreshScore: 3 }])[0].date, "2026-12-31");

// 4. 빈 입력, 잘못된 기록은 무시
assert.deepEqual(buildDailyRecords(), []);
assert.deepEqual(buildDailyRecords([{ intakeTime: "bad", caffeineMg: 10 }, null], []), []);

// 5. stats.js에 그대로 넣을 수 있는지
assert.equal(calculateAverageCutoff(daily), "14:00");
assert.deepEqual(calculateSleepDifficultyRates(daily).after18, { totalDays: 1, difficultDays: 1, rate: 100 });
assert.doesNotThrow(() => calculateSleepDifficultyRates(withUnrated));

console.log("dailyRecords tests passed");
