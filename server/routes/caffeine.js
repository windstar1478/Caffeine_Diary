const express = require('express');
const fs = require('fs');
const path = require('path');
const router = express.Router();
const {
  calculateRemainingCaffeine,
  assessSleepRisk,
  calculateCutoffTime,
} = require('../../shared/calcCaffeine');

const RECORDS_PATH = path.join(__dirname, '../../data/records.json');
// 24시간제 HH:MM (예: 07:30, 23:00). 형식이 다르면 계산 결과가 0mg '안전' 으로 잘못 나온다.
const BEDTIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

// GET /api/caffeine/status?bedtime=23:00
router.get('/status', (req, res) => {
  const bedtime = req.query.bedtime || '23:00';
  if (typeof bedtime !== 'string' || !BEDTIME_PATTERN.test(bedtime)) {
    return res.status(400).json({ error: 'bedtime은 24시간제 HH:MM 형식이어야 합니다. 예: 23:00' });
  }
  let records = [];

  if (fs.existsSync(RECORDS_PATH)) {
    try {
      const raw = fs.readFileSync(RECORDS_PATH, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        records = parsed;
      }
    } catch (e) {
      records = [];
    }
  }

  const now = new Date();
  const currentRemaining = calculateRemainingCaffeine(records, now);
  const risk = assessSleepRisk(records, bedtime, now);
  const cutoffTime = calculateCutoffTime(bedtime);

  res.json({
    currentRemaining,
    bedtimeRemaining: risk.bedtimeRemaining,
    riskLevel: risk.level,
    riskLabel: risk.label,
    cutoffTime,
  });
});

module.exports = router;
