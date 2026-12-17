/* 카페인 반감기(5시간) 기반 체내 잔여량 및 수면 위험도 계산 */

const HALF_LIFE_HOURS = 5; // 카페인 평균 반감기: 5시간
const SAFE_THRESHOLD_MG = 50; // 숙면 권장 최대 잔여량 기준: 50mg

// 한국 시간(KST) 기준 오늘 날짜 문자열("YYYY-MM-DD") 반환
function getTodayKSTDateStr(baseDate = new Date()) {
  const kstOffset = 9 * 60 * 60 * 1000;
  const kstDate = new Date(baseDate.getTime() + kstOffset);
  return kstDate.toISOString().split('T')[0];
}

// 1. 특정 기준 시각(targetDate)의 총 잔여 카페인 계산
function calculateRemainingCaffeine(records, targetDate = new Date()) {
  let totalRemaining = 0;

  records.forEach((record) => {
    if (!record.intakeTime || typeof record.caffeineMg !== 'number') return;
    // 문자열("2026-11-13T18:00:00")이 들어오면 HH:MM만 추출
  
    const intakeDate = record.intakeTime.includes('T')
      ? new Date(record.intakeTime)
      : new Date(`${getTodayKSTDateStr(targetDate)}T${record.intakeTime}:00+09:00`);

    if (isNaN(intakeDate.getTime())) return;

    const elapsedHours = (targetDate.getTime() - intakeDate.getTime()) / (1000 * 60 * 60);

    // 기준 시각보다 이전에 마신 기록만 반감기 누적 계산
    if (elapsedHours >= 0) {
      const remaining = record.caffeineMg * Math.pow(0.5, elapsedHours / HALF_LIFE_HOURS);
      totalRemaining += remaining;
    }
  });

  return Math.round(totalRemaining);
}

// 목표 취침 시각이 지난 뒤 이 시간 안이면 아직 그날 밤으로 본다 (예: 23:00 취침이면 05:00까지)
const BEDTIME_GRACE_HOURS = 6;
const HOUR_MS = 60 * 60 * 1000;

// 판정에 쓸 취침 시각을 정한다
// - 가장 최근에 지난 취침 시각이 6시간 이내이면 "취침 시각이 지남" → 지금 시각 기준
// - 그 밖에는 다가오는 취침 시각 (자정을 넘겨도 전날 밤 취침 시각을 함께 본다)
function resolveBedtime(bedtimeStr, now) {
  const todayBedtime = new Date(`${getTodayKSTDateStr(now)}T${bedtimeStr}:00+09:00`);
  const lastBedtime = todayBedtime.getTime() <= now.getTime()
    ? todayBedtime
    : new Date(todayBedtime.getTime() - 24 * HOUR_MS);

  if (now.getTime() - lastBedtime.getTime() <= BEDTIME_GRACE_HOURS * HOUR_MS) {
    return { bedtimeDate: now, passed: true };
  }
  return { bedtimeDate: new Date(lastBedtime.getTime() + 24 * HOUR_MS), passed: false };
}

// 목표 취침 시각이 지나 지금 잔여량으로 판정하는 중인지
function isBedtimePassed(bedtimeStr = '23:00', now = new Date()) {
  return resolveBedtime(bedtimeStr, now).passed;
}

// 2. 목표 취침 시각 기준 예상 잔여량 및 수면 위험도 판정
// 취침 시각이 지났으면 다음 날 밤이 아니라 지금 남아 있는 양으로 판정한다
function assessSleepRisk(records, bedtimeStr = '23:00', now = new Date()) {
  const { bedtimeDate } = resolveBedtime(bedtimeStr, now);

  const bedtimeRemaining = calculateRemainingCaffeine(records, bedtimeDate);

  let level = 'safe';
  let label = '안전 (숙면 가능)';

  if (bedtimeRemaining >= 100) {
    level = 'danger';
    label = '위험 (각성 주의)';
  } else if (bedtimeRemaining >= SAFE_THRESHOLD_MG) {
    level = 'warning';
    label = '주의 (입면 지연 가능)';
  }

  return {
    bedtimeRemaining,
    level, // 'safe' | 'warning' | 'danger'
    label,
  };
}

// 3. 숙면을 위한 마지막 카페인(아메리카노 1잔 150mg 기준) 섭취 마지노선 시각 역산
function calculateCutoffTime(bedtimeStr = '23:00', standardDoseMg = 150) {
  const [bedHours, bedMinutes] = bedtimeStr.split(':').map(Number);

  // 150mg이 50mg 이하로 떨어지는 데 필요한 시간: 5 * log2(150 / 50) = 7.92시간
  const requiredHours = HALF_LIFE_HOURS * Math.log2(standardDoseMg / SAFE_THRESHOLD_MG);
  const requiredMinutes = Math.round(requiredHours * 60);

  const totalBedMinutes = bedHours * 60 + bedMinutes;
  let cutoffTotalMinutes = totalBedMinutes - requiredMinutes;

  if (cutoffTotalMinutes < 0) {
    cutoffTotalMinutes += 24 * 60;
  }

  const cutoffH = String(Math.floor(cutoffTotalMinutes / 60)).padStart(2, '0');
  const cutoffM = String(cutoffTotalMinutes % 60).padStart(2, '0');

  return `${cutoffH}:${cutoffM}`;
}

module.exports = {
  calculateRemainingCaffeine,
  assessSleepRisk,
  isBedtimePassed,
  calculateCutoffTime,
};
