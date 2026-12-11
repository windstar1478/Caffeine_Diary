/* records.json + sleep.json → 통계용 dailyRecords 변환 (담당 B)
 *
 * 출력 형식은 data/sample-data.json의 dailyRecords와 같다 (shared/stats.js 입력).
 *   {
 *     date: "2026-11-16",          // 섭취일
 *     sleepDate: "2026-11-17",     // 그날 밤 수면을 평가한 다음 날 아침 (= sleep.json의 date)
 *     drinks: ["09:30", "14:00"],  // 섭취 시각(HH:mm), 오름차순
 *     caffeineMg: 300,             // 섭취일 총 카페인
 *     refreshScore: 4,             // 1~5
 *     sleepDifficulty: false       // 입면 어려움 여부 (boolean)
 *   }
 *
 * 짝짓기 규칙 (#6): sleep.date는 기상한 날짜이므로, 그 전날 섭취 기록과 묶는다.
 * 입면 난이도 변환: hard → true, easy / normal → false
 */

const DIFFICULT_ONSET_LEVELS = ['hard'];

// "YYYY-MM-DD" 날짜 더하기 (시간대 영향 없도록 UTC 기준 계산)
function shiftDate(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * @param {object[]} records    records.json 배열 ({ intakeTime, caffeineMg, ... })
 * @param {object[]} sleepLogs  sleep.json 배열 ({ date, sleepOnsetDifficulty, refreshScore })
 * @param {{ includeUnrated?: boolean }} options
 *   includeUnrated: true면 수면 기록이 아직 없는 섭취일도 포함 (refreshScore·sleepDifficulty = null)
 *                   기본값 false — 두 통계 모두 수면 평가가 있는 날만 사용하기 때문
 * @returns {object[]} 섭취일 오름차순 dailyRecords
 */
function buildDailyRecords(records = [], sleepLogs = [], options = {}) {
  const { includeUnrated = false } = options;
  const intakeByDate = new Map();

  records.forEach((record) => {
    if (!record || typeof record.intakeTime !== 'string' || typeof record.caffeineMg !== 'number') return;
    // 오프셋 포함 ISO 문자열의 앞부분 = 기록 시점의 현지 날짜·시각
    const date = record.intakeTime.slice(0, 10);
    const time = record.intakeTime.slice(11, 16);
    if (!DATE_RE.test(date) || !TIME_RE.test(time)) return;

    if (!intakeByDate.has(date)) intakeByDate.set(date, { drinks: [], caffeineMg: 0 });
    const day = intakeByDate.get(date);
    day.drinks.push(time);
    day.caffeineMg += record.caffeineMg;
  });

  const sleepByIntakeDate = new Map();
  sleepLogs.forEach((log) => {
    if (!log || !DATE_RE.test(log.date)) return;
    sleepByIntakeDate.set(shiftDate(log.date, -1), log);
  });

  const dates = new Set(sleepByIntakeDate.keys());
  if (includeUnrated) intakeByDate.forEach((_, date) => dates.add(date));

  return [...dates].sort().map((date) => {
    const intake = intakeByDate.get(date) || { drinks: [], caffeineMg: 0 };
    const sleep = sleepByIntakeDate.get(date);
    return {
      date,
      sleepDate: shiftDate(date, 1),
      drinks: [...intake.drinks].sort(),
      caffeineMg: Math.round(intake.caffeineMg * 10) / 10,
      refreshScore: sleep ? sleep.refreshScore : null,
      sleepDifficulty: sleep ? DIFFICULT_ONSET_LEVELS.includes(sleep.sleepOnsetDifficulty) : null,
    };
  });
}

module.exports = {
  DIFFICULT_ONSET_LEVELS,
  buildDailyRecords,
};
