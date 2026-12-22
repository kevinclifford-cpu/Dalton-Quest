import progressionJson from '../data/progression.json';
import type {
  CharacterClass,
  ItemDefinition,
  ProgressionConfig,
  ProgressionMode,
  Rarity,
  StudentProfile,
  TreasureCodeRecord
} from '../types/game';

export const PROGRESSION_CONFIG: ProgressionConfig = progressionJson as ProgressionConfig;

export function parseBigIntSafe(value: string | number | bigint | undefined | null): bigint {
  if (typeof value === 'bigint') return value < 0n ? 0n : value;
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? BigInt(Math.floor(value)) : 0n;
  if (typeof value === 'string') {
    const cleaned = value.trim().replace(/,/g, '');
    if (/^\d+$/.test(cleaned)) return BigInt(cleaned);
    const num = Number(cleaned);
    if (Number.isFinite(num) && num >= 0) return BigInt(Math.floor(num));
  }
  return 0n;
}

export function getXpRequiredForRank(
  rank: number,
  mode: ProgressionMode = PROGRESSION_CONFIG.mode
): bigint {
  const clamped = Math.max(1, Math.min(PROGRESSION_CONFIG.maxRank, Math.floor(rank)));
  if (clamped <= 1) return 0n;

  const base = BigInt(PROGRESSION_CONFIG.baseRank2Xp);
  if (mode === 'doubling_bigint') {
    return base * (1n << BigInt(clamped - 2));
  }
  if (mode === 'capped_doubling') {
    let total = 0n;
    const cap = BigInt(PROGRESSION_CONFIG.cappedDoublingMaxStep);
    for (let r = 2; r <= clamped; r++) {
      const step = base * (1n << BigInt(Math.min(r - 2, 30)));
      total += step > cap ? cap : step;
    }
    return total;
  }
  return BigInt(
    Math.max(50, Math.round(PROGRESSION_CONFIG.polynomialBase * Math.pow(clamped - 1, PROGRESSION_CONFIG.polynomialExponent)))
  );
}

export function calculateRankFromXp(xpInput: string | bigint, mode: ProgressionMode = PROGRESSION_CONFIG.mode): number {
  const xp = parseBigIntSafe(xpInput);
  let low = 1;
  let high = PROGRESSION_CONFIG.maxRank;
  let best = 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (xp >= getXpRequiredForRank(mid, mode)) {
      best = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return best;
}

export function getRankProgressInfo(xpInput: string | bigint, mode: ProgressionMode = PROGRESSION_CONFIG.mode) {
  const currentXp = parseBigIntSafe(xpInput);
  const rank = calculateRankFromXp(currentXp, mode);
  const isMaxRank = rank >= PROGRESSION_CONFIG.maxRank;
  const floor = getXpRequiredForRank(rank, mode);
  const next = isMaxRank ? floor : getXpRequiredForRank(rank + 1, mode);
  const span = next - floor;
  const progressPct = isMaxRank || span <= 0n ? 100 : Math.min(100, Math.max(0, Number(((currentXp - floor) * 1000n) / span) / 10));
  return { rank, currentXp, currentRankFloor: floor, nextRankThreshold: next, progressPct, isMaxRank };
}

export function formatBigIntXP(xpInput: string | bigint): string {
  const str = parseBigIntSafe(xpInput).toString();
  const len = str.length;
  if (len <= 3) return str;
  const suffixes = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No'];
  const group = Math.floor((len - 1) / 3);
  if (group < suffixes.length) {
    const intDigits = len - group * 3;
    const head = str.slice(0, intDigits);
    const dec = str.slice(intDigits, intDigits + 2).replace(/0+$/, '');
    return dec ? `${head}.${dec}${suffixes[group]}` : `${head}${suffixes[group]}`;
  }
  return `${str[0]}.${str.slice(1, 3)}e${len - 1}`;
}

export function computeEnglishLevelLabel(rank: number, accuracyPct?: number): string {
  if (rank >= 12 || (accuracyPct !== undefined && accuracyPct >= 90 && rank >= 6)) return 'Eiken 3 - Mastery';
  if (rank >= 6 || (accuracyPct !== undefined && accuracyPct >= 75 && rank >= 4)) return 'Eiken 3 - Intermediate';
  return 'Eiken 3 - Beginner';
}

const RARITY_ORDER: Rarity[] = ['Common', 'Uncommon', 'Rare', 'Extremely Rare'];

export function rollTreasureReward(
  codeRecord: TreasureCodeRecord,
  allItems: ItemDefinition[],
  playerClass: CharacterClass
): { rarity: Rarity; item: ItemDefinition; goldGranted: number } {
  if (codeRecord.guaranteed_item_id) {
    const fixed = allItems.find((i) => i.id === codeRecord.guaranteed_item_id);
    if (fixed) return { rarity: fixed.rarity, item: fixed, goldGranted: fixed.slot === 'currency' ? fixed.gold_value : 0 };
  }
  const minIdx = Math.max(0, RARITY_ORDER.indexOf(codeRecord.min_rarity || 'Common'));
  const eligible = RARITY_ORDER.slice(minIdx);
  const total = eligible.reduce((s, r) => s + (PROGRESSION_CONFIG.dropWeights[r] || 1), 0);
  let rRoll = Math.random() * total;
  let rarity: Rarity = eligible[eligible.length - 1];
  for (const r of eligible) {
    rRoll -= PROGRESSION_CONFIG.dropWeights[r] || 1;
    if (rRoll <= 0) {
      rarity = r;
      break;
    }
  }
  const pool = allItems.filter((i) => i.rarity === rarity && (i.class_restriction === 'Any' || i.class_restriction === playerClass));
  const picked = (pool.length ? pool : allItems.filter((i) => i.rarity === rarity))[
    Math.floor(Math.random() * Math.max(1, pool.length || allItems.filter((i) => i.rarity === rarity).length))
  ] || allItems[0];

  const { small, medium, large } = PROGRESSION_CONFIG.goldTiers;
  const item = { ...picked };
  let goldGranted = 0;
  if (item.id === 'gold_small') { goldGranted = small; item.gold_value = small; }
  else if (item.id === 'gold_medium') { goldGranted = medium; item.gold_value = medium; }
  else if (item.id === 'gold_large') { goldGranted = large; item.gold_value = large; }
  else if (item.id === 'gold_hoard_4x') { goldGranted = large * 4; item.gold_value = large * 4; }
  else if (item.id === 'item_ruby') { item.gold_value = large * 2; }
  else if (item.slot === 'currency') { goldGranted = item.gold_value; }

  return { rarity, item, goldGranted };
}

export function validateTreasureCode(
  rawCode: string,
  kingdomId: string,
  student: StudentProfile,
  codes: TreasureCodeRecord[]
): { ok: boolean; error?: string; record?: TreasureCodeRecord } {
  const code = rawCode.trim().toUpperCase();
  if (!code) return { ok: false, error: 'Enter the Treasure Code written on the classroom board.' };
  if (student.redeemed_codes.map((c) => c.toUpperCase()).includes(code)) {
    return { ok: false, error: `You have already redeemed "${code}". Each code works only once per student.` };
  }
  const record = codes.find((c) => c.code.toUpperCase() === code);
  if (!record) return { ok: false, error: `Unknown treasure code "${code}".` };
  if (!record.active) return { ok: false, error: `Code "${code}" is no longer active.` };
  const allowed = (record.allowed_kingdom || 'ANY').toUpperCase();
  if (allowed !== 'ANY' && allowed !== kingdomId.toUpperCase()) {
    return { ok: false, error: `Code "${code}" is only valid in Kingdom ${allowed}.` };
  }
  return { ok: true, record };
}