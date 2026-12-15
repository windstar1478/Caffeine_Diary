const assert = require("node:assert/strict");
const {
  calculateRemainingCaffeine,
  assessSleepRisk,
  calculateCutoffTime,
  calculateAllowance,
} = require("../shared/calcCaffeine");

const singleRecord = [
  { drinkName: "아메리카노", caffeineMg: 150, intakeTime: "2026-12-11T14:00:00+09:00" },
];

const multiRecords = [
  { drinkName: "아메리카노", caffeineMg: 150, intakeTime: "2026-12-11T16:00:00+09:00" }, // 10시간 경과 -> 37.5mg
  { drinkName: "몬스터", caffeineMg: 100, intakeTime: "2026-12-11T21:00:00+09:00" },     // 5시간 경과 -> 50mg
];

// 1. 단일 음료 반감기(5시간) 계산 검증
const after5Hours = new Date("2026-12-11T19:00:00+09:00");
assert.equal(calculateRemainingCaffeine(singleRecord, after5Hours), 75);

// 2. 여러 잔 중첩 섭취한 경우와 자정 이후 잔여량 누적 검증 (37.5 + 50 = 87.5 -> 88mg)
const nextDay2AM = new Date("2026-12-12T02:00:00+09:00");
assert.equal(calculateRemainingCaffeine(multiRecords, nextDay2AM), 88);

// 3. 목표 취침 시각 기준 수면 위험도 및 새벽 시간 보정 검증
const now = new Date("2026-12-11T18:00:00+09:00");
const eveningRecords = [
  { drinkName: "몬스터", caffeineMg: 100, intakeTime: "2026-12-11T18:00:00+09:00" },
  { drinkName: "몬스터", caffeineMg: 100, intakeTime: "2026-12-11T18:00:00+09:00" },
];

assert.deepEqual(assessSleepRisk(eveningRecords, "23:00", now), {
  bedtimeRemaining: 100,
  level: "danger",
  label: "위험 (각성 주의)",
});

assert.deepEqual(assessSleepRisk(eveningRecords, "04:00", now), {
  bedtimeRemaining: 50,
  level: "warning",
  label: "주의 (입면 지연 가능)",
});

assert.deepEqual(assessSleepRisk([], "23:00", now), {
  bedtimeRemaining: 0,
  level: "safe",
  label: "안전 (숙면 가능)",
});

// 4. 마지막 카페인 섭취 마지노선 시각 역산 검증 (예시: 150mg -> 50mg까지 7시간 55분)
assert.equal(calculateCutoffTime("23:00", 150), "15:05");
assert.equal(calculateCutoffTime("02:00", 150), "18:05");

// 5. 빈 배열 및 잘못된 입력 방어
assert.equal(calculateRemainingCaffeine([], now), 0);
assert.equal(calculateRemainingCaffeine([{ intakeTime: "bad", caffeineMg: 100 }], now), 0);

// 6. 이미 마신 카페인을 반영한 남은 허용량 검증
const morning = new Date("2026-12-11T10:00:00+09:00"); // 23:00 취침까지 13시간

// 아무것도 안 마셨으면 여유 50mg -> 50 x 2^(13/5) = 303mg, 한 잔의 마지노선은 3번과 같은 15:05
assert.deepEqual(calculateAllowance([], "23:00", morning), {
  status: "ok",
  allowedNowMg: 303,
  cups: 2,
  cutoffTime: "15:05",
});
assert.equal(calculateAllowance([], "23:00", morning).cutoffTime, calculateCutoffTime("23:00", 150));

// 08:00에 150mg을 마셨으면 취침 때 18.75mg이 남아 여유는 31.25mg
// -> 31.25 x 2^(13/5) = 189mg, 마지노선은 5 x log2(150 / 31.25) = 11시간 19분 전인 11:41
const morningCoffee = [
  { drinkName: "아메리카노", caffeineMg: 150, intakeTime: "2026-12-11T08:00:00+09:00" },
];
assert.deepEqual(calculateAllowance(morningCoffee, "23:00", morning), {
  status: "ok",
  allowedNowMg: 189,
  cups: 1,
  cutoffTime: "11:41",
});

// 한 잔은 안 되지만 조금은 되는 경우: 18:00, 기록 없음 -> 50 x 2^(5/5) = 100mg
assert.deepEqual(calculateAllowance([], "23:00", now), {
  status: "less_than_cup",
  allowedNowMg: 100,
  cups: 0,
  cutoffTime: null,
});

// 이미 마신 것만으로 취침 때 50mg을 넘는 경우 (3번 검증의 eveningRecords: 취침 때 100mg)
assert.deepEqual(calculateAllowance(eveningRecords, "23:00", now), {
  status: "over_bedtime",
  allowedNowMg: 0,
  cups: 0,
  cutoffTime: null,
});

// 취침 때 정확히 50mg이 남으면 여유가 0이라 더 마실 수 없다
const exactThreshold = [
  { drinkName: "몬스터", caffeineMg: 100, intakeTime: "2026-12-11T18:00:00+09:00" },
];
assert.equal(calculateAllowance(exactThreshold, "23:00", now).status, "over_bedtime");

// 취침이 멀어 수면 기준으로는 많이 남아도 하루 권고량(400mg)에서 오늘 마신 양을 뺀 만큼만
const earlyMorning = new Date("2026-12-11T08:00:00+09:00"); // 다음 날 04:00 취침까지 20시간
const heavyMorning = [
  { drinkName: "아메리카노", caffeineMg: 190, intakeTime: "2026-12-11T06:00:00+09:00" },
  { drinkName: "아메리카노", caffeineMg: 190, intakeTime: "2026-12-11T06:00:00+09:00" },
];
assert.deepEqual(calculateAllowance(heavyMorning, "04:00", earlyMorning), {
  status: "less_than_cup",
  allowedNowMg: 20,
  cups: 0,
  cutoffTime: null,
});

// 오늘 400mg을 채웠으면 수면 기준에 여유가 있어도 더 마시지 않게
const dailyLimitReached = [
  { drinkName: "아메리카노", caffeineMg: 200, intakeTime: "2026-12-11T06:00:00+09:00" },
  { drinkName: "아메리카노", caffeineMg: 200, intakeTime: "2026-12-11T06:00:00+09:00" },
];
assert.deepEqual(calculateAllowance(dailyLimitReached, "04:00", earlyMorning), {
  status: "over_daily",
  allowedNowMg: 0,
  cups: 0,
  cutoffTime: null,
});

// 어제 마신 것은 오늘 합계에 넣지 않는다 (잔여량에는 들어간다)
const yesterdayOnly = [
  { drinkName: "아메리카노", caffeineMg: 400, intakeTime: "2026-12-10T12:00:00+09:00" },
];
assert.equal(calculateAllowance(yesterdayOnly, "23:00", morning).status, "ok");

// 한 잔 기준이 여유(50mg)보다 작으면 취침 직전까지 마셔도 된다
assert.equal(calculateAllowance([], "23:00", morning, 30).cutoffTime, "23:00");

// 취침 시각이나 한 잔 기준이 잘못되면 계산하지 않는다
assert.equal(calculateAllowance([], "abc", morning), null);
assert.equal(calculateAllowance([], "25:00", morning), null);
assert.equal(calculateAllowance([], "9:00", morning), null);
assert.equal(calculateAllowance([], "23:00", morning, 0), null);

console.log("calcCaffeine 테스트 통과");
