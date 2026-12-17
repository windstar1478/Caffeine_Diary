const assert = require("node:assert/strict");
const {
  calculateRemainingCaffeine,
  assessSleepRisk,
  isBedtimePassed,
  calculateCutoffTime,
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

// 6. 목표 취침 시각이 지난 뒤에는 다음 날 밤이 아니라 지금 잔여량으로 판정 (#33)
const grandeAt2300 = [
  { drinkName: "아메리카노 Grande", caffeineMg: 225, intakeTime: "2026-12-17T23:00:00+09:00" },
];
const danger = (bedtimeRemaining) => ({ bedtimeRemaining, level: "danger", label: "위험 (각성 주의)" });

// 취침 30분 지남: 210mg 남아 있으므로 위험 (수정 전에는 다음 날 23:00 기준 8mg '안전')
const at2330 = new Date("2026-12-17T23:30:00+09:00");
assert.deepEqual(assessSleepRisk(grandeAt2300, "23:00", at2330), danger(210));
assert.equal(isBedtimePassed("23:00", at2330), true);

// 자정을 넘겨도 전날 밤 취침 시각 기준으로 본다
const at0040 = new Date("2026-12-18T00:40:00+09:00");
assert.deepEqual(assessSleepRisk(grandeAt2300, "23:00", at0040), danger(179));
assert.equal(isBedtimePassed("23:00", at0040), true);

// 취침 시각 정각도 지금 잔여량으로 판정
const at2300 = new Date("2026-12-17T23:00:00+09:00");
assert.deepEqual(assessSleepRisk(grandeAt2300, "23:00", at2300), danger(225));

// 취침 전에는 기존처럼 오늘 밤 취침 시각 기준
const at2230 = new Date("2026-12-17T22:30:00+09:00");
const grandeAt2200 = [
  { drinkName: "아메리카노 Grande", caffeineMg: 225, intakeTime: "2026-12-17T22:00:00+09:00" },
];
assert.deepEqual(assessSleepRisk(grandeAt2200, "23:00", at2230), danger(196));
assert.equal(isBedtimePassed("23:00", at2230), false);

// 6시간 경계: 05:00까지는 지난 것으로 보고, 그 뒤(아침)는 오늘 밤 23:00 기준
assert.equal(isBedtimePassed("23:00", new Date("2026-12-18T05:00:00+09:00")), true);
assert.equal(isBedtimePassed("23:00", new Date("2026-12-18T05:01:00+09:00")), false);
assert.deepEqual(assessSleepRisk(grandeAt2300, "23:00", new Date("2026-12-18T08:00:00+09:00")), {
  bedtimeRemaining: 8,
  level: "safe",
  label: "안전 (숙면 가능)",
});

// 새벽 취침(02:00)도 같은 규칙: 03:00은 지남, 저녁 18:00은 그날 밤 02:00 기준
assert.equal(isBedtimePassed("02:00", new Date("2026-12-18T03:00:00+09:00")), true);
assert.equal(isBedtimePassed("02:00", new Date("2026-12-17T18:00:00+09:00")), false);

console.log("calcCaffeine 테스트 통과");
