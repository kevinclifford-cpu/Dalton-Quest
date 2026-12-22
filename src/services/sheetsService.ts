import sampleQuestionsJson from '../data/sample_questions.json';
import kingdomsJson from '../data/kingdoms.json';
import itemsJson from '../data/items.json';
import type {
  AnnouncementRewardRecord,
  AttemptRecord,
  GameOptions,
  ItemDefinition,
  KingdomDefinition,
  QuestionItem,
  StudentProfile,
  TreasureCodeRecord
} from '../types/game';

export const DEFAULT_OPTIONS: GameOptions = {
  graphicsQuality: 'medium',
  masterVolume: 0.7,
  ambienceVolume: 0.5,
  sfxVolume: 0.8,
  muted: false,
  fontScale: 'normal',
  teacherPin: '2026',
  appsScriptUrl: '',
  csvUrls: { questions: '', treasureCodes: '', items: '', kingdoms: '' }
};

export const DEFAULT_CODES: TreasureCodeRecord[] = [
  { code: 'DALTON-D1', active: true, allowed_kingdom: 'ANY', min_rarity: 'Common', notes: 'Map completion chest code' },
  { code: 'BONFIRE-7', active: true, allowed_kingdom: 'ANY', min_rarity: 'Uncommon', notes: 'Class effort bonus code' },
  { code: 'EIKEN-RARE', active: true, allowed_kingdom: 'ANY', min_rarity: 'Rare', notes: 'Hard/Expert realm code' },
  { code: 'DALTON-UNIFORM', active: true, allowed_kingdom: 'ANY', min_rarity: 'Extremely Rare', guaranteed_item_id: 'armor_dalton_tokyo', notes: 'Legendary Dalton Tokyo School Clothes' }
];

const DEMO_STUDENTS: StudentProfile[] = [
  {
    student_id: 'kenji07', display_name: 'Sir Kenji', class_group: '7A', char_class: 'Warrior', gender: 'Male',
    rank: 5, xp: '430', gold: 260, english_level: 'Eiken 3 - Intermediate',
    inventory: ['armor_basic', 'weapon_iron_blade', 'item_backpack', 'armor_upgraded_chain'],
    equipped: { hairStyle: 'short', hairColor: '#2c221e', armorId: 'armor_upgraded_chain', weaponId: 'weapon_iron_blade', accessoryId: 'item_backpack' },
    redeemed_codes: ['DALTON-D1'], kingdom_progress: { D: { victories: 2, completed: true }, A: { victories: 2, completed: true } },
    last_saved: '2026-12-20T09:15:00.000Z'
  },
  {
    student_id: 'hana07', display_name: 'Archmage Hana', class_group: '7A', char_class: 'Wizard', gender: 'Female',
    rank: 6, xp: '890', gold: 510, english_level: 'Eiken 3 - Intermediate',
    inventory: ['armor_basic', 'weapon_oak_staff', 'item_water_bottle', 'armor_sapphire_plate'],
    equipped: { hairStyle: 'braided', hairColor: '#4b3621', armorId: 'armor_sapphire_plate', weaponId: 'weapon_oak_staff', accessoryId: 'item_water_bottle' },
    redeemed_codes: ['DALTON-D1', 'BONFIRE-7'], kingdom_progress: { D: { victories: 2, completed: true }, A: { victories: 2, completed: true }, L: { victories: 3, completed: true } },
    last_saved: '2026-12-21T11:30:00.000Z'
  },
  {
    student_id: 'sora07', display_name: 'Sora the Swift', class_group: '7B', char_class: 'Warrior', gender: 'Female',
    rank: 3, xp: '145', gold: 110, english_level: 'Eiken 3 - Beginner',
    inventory: ['armor_basic', 'item_pencils'],
    equipped: { hairStyle: 'long', hairColor: '#1f2937', armorId: 'armor_basic', weaponId: '', accessoryId: 'item_pencils' },
    redeemed_codes: [], kingdom_progress: { D: { victories: 2, completed: true } },
    last_saved: '2026-12-21T14:05:00.000Z'
  }
];

const DEMO_ATTEMPTS: AttemptRecord[] = [
  { timestamp: '2026-12-20T09:10:00.000Z', student_id: 'kenji07', question_id: 'Q19', kingdom: 'T', is_correct: false, selected_answer: 'went', prompt_snapshot: 'I have (   ) to Hokkaido twice with my family.' },
  { timestamp: '2026-12-21T11:20:00.000Z', student_id: 'hana07', question_id: 'Q27', kingdom: 'O', is_correct: false, selected_answer: 'will rain', prompt_snapshot: 'If it (   ) tomorrow, the soccer match will be canceled.' },
  { timestamp: '2026-12-21T14:02:00.000Z', student_id: 'sora07', question_id: 'Q19', kingdom: 'T', is_correct: false, selected_answer: 'go', prompt_snapshot: 'I have (   ) to Hokkaido twice with my family.' },
  { timestamp: '2026-12-21T14:03:00.000Z', student_id: 'kenji07', question_id: 'Q01', kingdom: 'D', is_correct: true, selected_answer: 'become', prompt_snapshot: 'My brother wants to (   ) a doctor in the future.' }
];

const KEYS = {
  OPTIONS: 'dq2_options', STUDENTS: 'dq2_students', ATTEMPTS: 'dq2_attempts',
  CODES: 'dq2_codes', ANNOUNCEMENTS: 'dq2_announcements', LAST_ID: 'dq2_last_id'
};

const read = <T,>(k: string, fb: T): T => {
  try { const raw = localStorage.getItem(k); return raw ? (JSON.parse(raw) as T) : fb; } catch { return fb; }
};
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } };

export function parseCSV(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i], n = text[i + 1];
    if (inQ) {
      if (c === '"' && n === '"') { field += '"'; i++; }
      else if (c === '"') inQ = false;
      else field += c;
    } else {
      if (c === '"') inQ = true;
      else if (c === ',') { row.push(field.trim()); field = ''; }
      else if (c === '\r' && n === '\n') { row.push(field.trim()); rows.push(row); row = []; field = ''; i++; }
      else if (c === '\n' || c === '\r') { row.push(field.trim()); rows.push(row); row = []; field = ''; }
      else field += c;
    }
  }
  if (field.length || row.length) { row.push(field.trim()); rows.push(row); }
  const clean = rows.filter((r) => r.some((cell) => cell !== ''));
  if (clean.length < 2) return [];
  const headers = clean[0].map((h) => h.replace(/^\uFEFF/, '').trim());
  return clean.slice(1).map((cols) => Object.fromEntries(headers.map((h, i) => [h, cols[i] ?? ''])));
}

export function validateQuestionBank(questions: QuestionItem[], kingdoms: KingdomDefinition[]) {
  const issues: Array<{ questionId: string; severity: 'error' | 'warning'; message: string }> = [];
  const validK = new Set(kingdoms.map((k) => k.id.toUpperCase()));
  const seen = new Set<string>();
  questions.forEach((q, i) => {
    const id = q.id || `Row ${i + 2}`;
    if (!q.id) issues.push({ questionId: id, severity: 'error', message: 'Missing question ID.' });
    else if (seen.has(q.id)) issues.push({ questionId: id, severity: 'warning', message: 'Duplicate question ID.' });
    seen.add(q.id);
    if (!q.prompt?.trim()) issues.push({ questionId: id, severity: 'error', message: 'Empty question prompt.' });
    if (!q.correct_answer?.trim()) issues.push({ questionId: id, severity: 'error', message: 'Missing correct_answer.' });
    if (q.kingdom && !validK.has(q.kingdom.toUpperCase())) issues.push({ questionId: id, severity: 'warning', message: `Unknown kingdom "${q.kingdom}".` });
    const choices = [q.choice_a, q.choice_b, q.choice_c, q.choice_d].filter((c) => c?.trim());
    if (choices.length && q.questionMode !== 'short_input' && !choices.some((c) => c.trim().toLowerCase() === q.correct_answer.trim().toLowerCase())) {
      issues.push({ questionId: id, severity: 'error', message: `correct_answer "${q.correct_answer}" does not match choices A–D.` });
    }
  });
  return issues;
}

export const StorageService = {
  getOptions: (): GameOptions => {
    const s = read<Partial<GameOptions>>(KEYS.OPTIONS, {});
    return { ...DEFAULT_OPTIONS, ...s, csvUrls: { ...DEFAULT_OPTIONS.csvUrls, ...(s.csvUrls || {}) } };
  },
  saveOptions: (o: GameOptions) => write(KEYS.OPTIONS, o),
  getLastStudentId: () => localStorage.getItem(KEYS.LAST_ID) || '',
  setLastStudentId: (id: string) => localStorage.setItem(KEYS.LAST_ID, id),
  getStudents: (): StudentProfile[] => {
    const s = read<StudentProfile[] | null>(KEYS.STUDENTS, null);
    if (!s) { write(KEYS.STUDENTS, DEMO_STUDENTS); return [...DEMO_STUDENTS]; }
    return s;
  },
  saveStudents: (s: StudentProfile[]) => write(KEYS.STUDENTS, s),
  upsertStudent: (p: StudentProfile) => {
    const all = StorageService.getStudents();
    const idx = all.findIndex((s) => s.student_id.toLowerCase() === p.student_id.toLowerCase());
    const next = { ...p, last_saved: new Date().toISOString() };
    if (idx >= 0) all[idx] = next; else all.push(next);
    write(KEYS.STUDENTS, all);
    localStorage.setItem(KEYS.LAST_ID, next.student_id);
    return all;
  },
  getAttempts: (): AttemptRecord[] => {
    const a = read<AttemptRecord[] | null>(KEYS.ATTEMPTS, null);
    if (!a) { write(KEYS.ATTEMPTS, DEMO_ATTEMPTS); return [...DEMO_ATTEMPTS]; }
    return a;
  },
  appendAttempt: (a: AttemptRecord) => { const all = StorageService.getAttempts(); all.push(a); write(KEYS.ATTEMPTS, all); return all; },
  getCodes: (): TreasureCodeRecord[] => {
    const c = read<TreasureCodeRecord[] | null>(KEYS.CODES, null);
    if (!c) { write(KEYS.CODES, DEFAULT_CODES); return [...DEFAULT_CODES]; }
    return c;
  },
  saveCodes: (c: TreasureCodeRecord[]) => write(KEYS.CODES, c),
  getAnnouncements: (): AnnouncementRewardRecord[] => read(KEYS.ANNOUNCEMENTS, []),
  saveAnnouncements: (a: AnnouncementRewardRecord[]) => write(KEYS.ANNOUNCEMENTS, a),
  exportSnapshot: () => JSON.stringify({ students: StorageService.getStudents(), attempts: StorageService.getAttempts(), treasureCodes: StorageService.getCodes(), announcements: StorageService.getAnnouncements() }, null, 2),
  importSnapshot: (json: string) => {
    const d = JSON.parse(json);
    if (Array.isArray(d.students)) write(KEYS.STUDENTS, d.students);
    if (Array.isArray(d.attempts)) write(KEYS.ATTEMPTS, d.attempts);
    if (Array.isArray(d.treasureCodes)) write(KEYS.CODES, d.treasureCodes);
    if (Array.isArray(d.announcements)) write(KEYS.ANNOUNCEMENTS, d.announcements);
  }
};

export const SheetsService = {
  async loadContent(options: GameOptions) {
    let questions = sampleQuestionsJson as QuestionItem[];
    let kingdoms = kingdomsJson as KingdomDefinition[];
    let items = itemsJson as ItemDefinition[];
    let treasureCodes = StorageService.getCodes();
    let sourceLabel = 'Local JSON / Offline Demo Mode';

    if (options.appsScriptUrl?.trim().startsWith('http')) {
      try {
        const res = await fetch(`${options.appsScriptUrl.trim()}?action=bootstrap`);
        if (res.ok) {
          const d = await res.json();
          if (d.questions?.length) questions = d.questions;
          if (d.treasureCodes?.length) { treasureCodes = d.treasureCodes; StorageService.saveCodes(treasureCodes); }
          if (d.items?.length) items = d.items;
          if (d.kingdoms?.length) kingdoms = d.kingdoms;
          if (d.students?.length) StorageService.saveStudents(d.students);
          if (d.attempts?.length) write(KEYS.ATTEMPTS, d.attempts);
          if (d.announcements?.length) StorageService.saveAnnouncements(d.announcements);
          return { questions, kingdoms, items, treasureCodes, sourceLabel: 'Google Apps Script (Two-Way Sync)' };
        }
      } catch { /* fall through */ }
    }

    const fetchCsv = async (url: string) => (url?.trim().startsWith('http') ? parseCSV(await (await fetch(url.trim())).text()) : null);
    try {
      const [qRows, cRows] = await Promise.all([
        fetchCsv(options.csvUrls.questions).catch(() => null),
        fetchCsv(options.csvUrls.treasureCodes).catch(() => null)
      ]);
      if (qRows?.length) {
        questions = qRows.filter((r) => r.prompt && r.correct_answer).map((r, i) => ({
          id: r.id || `CSV_Q${i + 1}`,
          kingdom: (r.kingdom || 'D').toUpperCase(),
          difficulty: (r.difficulty as QuestionItem['difficulty']) || 'Easy',
          category: (r.category as QuestionItem['category']) || 'Grammar',
          questionMode: r.choice_a ? 'mc' : 'short_input',
          prompt: r.prompt, choice_a: r.choice_a || '', choice_b: r.choice_b || '', choice_c: r.choice_c || '', choice_d: r.choice_d || '',
          correct_answer: r.correct_answer, explanation: r.explanation || 'Review Eiken Grade 3 grammar notes.', audio_url: r.audio_url || ''
        }));
        sourceLabel = 'Google Sheets (Published CSV Mode)';
      }
      if (cRows?.length) {
        treasureCodes = cRows.filter((r) => r.code).map((r) => ({
          code: r.code.trim().toUpperCase(), active: String(r.active ?? 'TRUE').toLowerCase() !== 'false',
          allowed_kingdom: (r.allowed_kingdom || 'ANY').toUpperCase(),
          min_rarity: (r.min_rarity as TreasureCodeRecord['min_rarity']) || 'Common',
          guaranteed_item_id: r.guaranteed_item_id || undefined, notes: r.notes || ''
        }));
        StorageService.saveCodes(treasureCodes);
      }
    } catch { /* fallback */ }

    return { questions, kingdoms, items, treasureCodes, sourceLabel };
  },

  async syncStudentSave(options: GameOptions, profile: StudentProfile): Promise<boolean> {
    StorageService.upsertStudent(profile);
    if (!options.appsScriptUrl?.trim().startsWith('http')) return false;
    try {
      const res = await fetch(options.appsScriptUrl.trim(), {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'saveStudent', profile })
      });
      return res.ok;
    } catch { return false; }
  },

  async logAttempt(options: GameOptions, attempt: AttemptRecord): Promise<void> {
    StorageService.appendAttempt(attempt);
    if (!options.appsScriptUrl?.trim().startsWith('http')) return;
    fetch(options.appsScriptUrl.trim(), {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'logAttempt', attempt })
    }).catch(() => {});
  },

  async pushAnnouncement(options: GameOptions, record: AnnouncementRewardRecord): Promise<void> {
    const list = StorageService.getAnnouncements();
    list.unshift(record);
    StorageService.saveAnnouncements(list);
    if (!options.appsScriptUrl?.trim().startsWith('http')) return;
    fetch(options.appsScriptUrl.trim(), {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'pushAnnouncement', record })
    }).catch(() => {});
  }
};
