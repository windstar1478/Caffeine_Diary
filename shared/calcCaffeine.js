/* 카페인 반감기(5시간) 기반 체내 잔여량 및 수면 위험도 계산 */

const HALF_LIFE_HOURS = 5; // 카페인 평균 반감기: 5시간
const SAFE_THRESHOLD_MG = 50; // 숙면 권장 최대 잔여량 기준: 50mg
const STANDARD_DOSE_MG = 150; // 한 잔 기준: 아메리카노 1잔
const DAILY_LIMIT_MG = 400; // 성인 1일 최대 섭취 권고량 (public/js/input.js와 같은 값)

// 한국 시간(KST) 기준 오늘 날짜 문자열("YYYY-MM-DD") 반환
function getTodayKSTDateStr(baseDate = new Date()) {
  const kstOffset = 9 * 60 * 60 * 1000;
  const kstDate = new Date(baseDate.getTime() + kstOffset);
  return kstDate.toISOString().split('T')[0];
}

// 섭취 기록의 시각을 Date로 변환. "HH:MM"만 있으면 기준 시각(baseDate)의 KST 날짜로 본다
function toIntakeDate(intakeTime, baseDate) {
  return intakeTime.includes('T')
    ? new Date(intakeTime)
    : new Date(`${getTodayKSTDateStr(baseDate)}T${intakeTime}:00+09:00`);
}

// 반올림하지 않은 잔여량 합계. 반올림한 값을 다른 계산에 다시 쓰면 오차가 쌓여서 따로 둔다
function sumRemainingCaffeine(records, targetDate) {
  let totalRemaining = 0;

  records.forEach((record) => {
    if (!record.intakeTime || typeof record.caffeineMg !== 'number') return;
    // 문자열("2026-11-13T18:00:00")이 들어오면 HH:MM만 추출
  
    const intakeDate = toIntakeDate(record.intakeTime, targetDate);

    if (isNaN(intakeDate.getTime())) return;

    const elapsedHours = (targetDate.getTime() - intakeDate.getTime()) / (1000 * 60 * 60);

    // 기준 시각보다 이전에 마신 기록만 반감기 누적 계산
    if (elapsedHours >= 0) {
      const remaining = record.caffeineMg * Math.pow(0.5, elapsedHours / HALF_LIFE_HOURS);
      totalRemaining += remaining;
    }
  });

  return totalRemaining;
}

// 1. 특정 기준 시각(targetDate)의 총 잔여 카페인 계산
function calculateRemainingCaffeine(records, targetDate = new Date()) {
  return Math.round(sumRemainingCaffeine(records, targetDate));
}

// 오늘 날짜 + 목표 취침 시각을 KST Date 객체로 생성
function resolveBedtime(bedtimeStr, now) {
  let bedtimeDate = new Date(`${getTodayKSTDateStr(now)}T${bedtimeStr}:00+09:00`);

  // 설정한 취침 시각이 현재 시각보다 이미 지났다면 다음 날로 보정
  if (bedtimeDate.getTime() <= now.getTime()) {
    bedtimeDate = new Date(bedtimeDate.getTime() + 24 * 60 * 60 * 1000);
  }

  return bedtimeDate;
}

// 2. 목표 취침 시각 기준 예상 잔여량 및 수면 위험도 판정
function assessSleepRisk(records, bedtimeStr = '23:00', now = new Date()) {
  const bedtimeDate = resolveBedtime(bedtimeStr, now);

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

// 오늘(KST) 마신 카페인 합계
function sumTodayIntake(records, now) {
  const todayStr = getTodayKSTDateStr(now);
  let total = 0;

  records.forEach((record) => {
    if (!record.intakeTime || typeof record.caffeineMg !== 'number') return;

    const intakeDate = toIntakeDate(record.intakeTime, now);
    if (isNaN(intakeDate.getTime())) return;

    if (getTodayKSTDateStr(intakeDate) === todayStr) {
      total += record.caffeineMg;
    }
  });

  return total;
}

// 4. 이미 마신 카페인을 반영한, 지금 더 마셔도 되는 양과 한 잔의 마지노선 시각 계산
//    3번(calculateCutoffTime)은 아무것도 마시지 않았다고 보고 한 잔만 계산한다.
//    여기서는 이미 마신 것이 취침 때 남기는 양을 먼저 빼고 계산한다.
//    - 취침 때 여유 = 기준(50mg) - 이미 마신 것의 취침 시 잔여량
//    - 지금 마셔도 되는 양 = 여유 x 2^(취침까지 남은 시간 / 반감기)
//      (지금 마신 것도 취침 때까지 줄어들기 때문에 여유보다 많이 마실 수 있다)
//    - 하루 권고량(400mg)에서 오늘 마신 양을 뺀 것보다 많이 알려 주지 않는다
//    - 한 잔의 마지노선 = 취침 시각 - 반감기 x log2(한 잔 / 여유)
//    status: 'ok'(한 잔 이상 가능) | 'less_than_cup'(한 잔은 안 됨) |
//            'over_bedtime'(이미 취침 기준 초과) | 'over_daily'(하루 권고량 도달)
//    취침 시각 형식이 잘못되면 null
function calculateAllowance(records, bedtimeStr = '23:00', now = new Date(), standardDoseMg = STANDARD_DOSE_MG) {
  if (typeof bedtimeStr !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(bedtimeStr)) return null;
  if (typeof standardDoseMg !== 'number' || !(standardDoseMg > 0)) return null;

  const bedtimeDate = resolveBedtime(bedtimeStr, now);
  const marginMg = SAFE_THRESHOLD_MG - sumRemainingCaffeine(records, bedtimeDate);
  const dailyRemainingMg = DAILY_LIMIT_MG - sumTodayIntake(records, now);

  if (marginMg <= 0) {
    return { status: 'over_bedtime', allowedNowMg: 0, cups: 0, cutoffTime: null };
  }
  if (dailyRemainingMg <= 0) {
    return { status: 'over_daily', allowedNowMg: 0, cups: 0, cutoffTime: null };
  }

  const hoursUntilBedtime = (bedtimeDate.getTime() - now.getTime()) / (1000 * 60 * 60);
  const allowedBySleep = marginMg * Math.pow(2, hoursUntilBedtime / HALF_LIFE_HOURS);

  // 넘치게 알려 주지 않도록 내림. 100이 99.999...로 계산되는 경우만 아주 작은 값으로 보정
  const allowedNowMg = Math.floor(Math.min(allowedBySleep, dailyRemainingMg) + 1e-6);
  const cups = Math.floor(allowedNowMg / standardDoseMg);

  if (cups < 1) {
    return { status: 'less_than_cup', allowedNowMg, cups: 0, cutoffTime: null };
  }

  // 여유가 한 잔보다 크면 취침 직전까지 마셔도 된다
  const requiredMinutes = marginMg >= standardDoseMg
    ? 0
    : Math.round(HALF_LIFE_HOURS * Math.log2(standardDoseMg / marginMg) * 60);
  const cutoffDate = new Date(bedtimeDate.getTime() - requiredMinutes * 60 * 1000);
  const cutoffTime = new Date(cutoffDate.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(11, 16);

  return { status: 'ok', allowedNowMg, cups, cutoffTime };
}

module.exports = {
  calculateRemainingCaffeine,
  assessSleepRisk,
  calculateCutoffTime,
  calculateAllowance,
};
