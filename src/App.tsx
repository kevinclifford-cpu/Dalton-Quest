import React, { useEffect, useMemo, useRef, useState } from 'react';
import enemiesJson from './data/enemies.json';
import mapD from './data/maps/kingdom_d.json';
import mapA from './data/maps/kingdom_a.json';
import mapL from './data/maps/kingdom_l.json';
import mapT from './data/maps/kingdom_t.json';
import mapO from './data/maps/kingdom_o.json';
import mapN from './data/maps/kingdom_n.json';
import map7 from './data/maps/kingdom_7_template.json';
import {
  PROGRESSION_CONFIG, calculateRankFromXp, computeEnglishLevelLabel,
  formatBigIntXP, getRankProgressInfo, parseBigIntSafe, rollTreasureReward, validateTreasureCode
} from './config/progression';
import { SheetsService, StorageService, validateQuestionBank } from './services/sheetsService';
import { AudioEngine, SceneEngine } from './engine/SceneEngine';
import type {
  AnnouncementRewardRecord, AttemptRecord, CharacterClass, EnemyDefinition,
  GameOptions, GenderVariant, ItemDefinition, KingdomDefinition, QuestionItem,
  StudentProfile, SubMapDefinition, TreasureCodeRecord
} from './types/game';

const SUBMAPS: Record<string, SubMapDefinition> = {
  D: mapD as SubMapDefinition, A: mapA as SubMapDefinition, L: mapL as SubMapDefinition,
  T: mapT as SubMapDefinition, O: mapO as SubMapDefinition, N: mapN as SubMapDefinition,
  K7: map7 as SubMapDefinition
};
const ENEMIES = enemiesJson as EnemyDefinition[];

type OverlayKind = 'none' | 'creator' | 'load' | 'options' | 'wardrobe' | 'map' | 'quests' | 'combat' | 'chest' | 'teacher_pin' | 'teacher';

export default function App() {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SceneEngine | null>(null);

  const [options, setOptions] = useState<GameOptions>(() => StorageService.getOptions());
  const [screen, setScreen] = useState<'menu' | 'world'>('menu');
  const [overlay, setOverlay] = useState<OverlayKind>('none');
  const [toast, setToast] = useState<string>('');

  // Content synced from JSON / CSV / Apps Script
  const [kingdoms, setKingdoms] = useState<KingdomDefinition[]>([]);
  const [items, setItems] = useState<ItemDefinition[]>([]);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [codes, setCodes] = useState<TreasureCodeRecord[]>(() => StorageService.getCodes());
  const [sourceLabel, setSourceLabel] = useState<string>('Loading...');

  // Classroom state
  const [students, setStudents] = useState<StudentProfile[]>(() => StorageService.getStudents());
  const [attempts, setAttempts] = useState<AttemptRecord[]>(() => StorageService.getAttempts());
  const [announcements, setAnnouncements] = useState<AnnouncementRewardRecord[]>(() => StorageService.getAnnouncements());
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [pendingNotices, setPendingNotices] = useState<AnnouncementRewardRecord[]>([]);

  // World navigation state
  const [activeKingdom, setActiveKingdom] = useState<KingdomDefinition | null>(null);
  const [nearPortal, setNearPortal] = useState<KingdomDefinition | null>(null);
  const [nearChest, setNearChest] = useState(false);
  const [nearEnemy, setNearEnemy] = useState(false);

  // Character Creator form
  const [newId, setNewId] = useState('');
  const [newName, setNewName] = useState('');
  const [newGroup, setNewGroup] = useState('7A');
  const [newClass, setNewClass] = useState<CharacterClass>('Warrior');
  const [newGender, setNewGender] = useState<GenderVariant>('Male');
  const [newHairStyle, setNewHairStyle] = useState('short');
  const [newHairColor, setNewHairColor] = useState('#2b211c');

  // Combat state
  const [combatEnemy, setCombatEnemy] = useState<EnemyDefinition | null>(null);
  const [enemyHp, setEnemyHp] = useState(60);
  const [playerHp, setPlayerHp] = useState(100);
  const [currentQ, setCurrentQ] = useState<QuestionItem | null>(null);
  const [shortInput, setShortInput] = useState('');
  const [combatFeedback, setCombatFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // Treasure Chest state
  const [chestCodeInput, setChestCodeInput] = useState('');
  const [chestResult, setChestResult] = useState<{ rarity: string; name: string; desc: string; gold: number } | null>(null);
  const [chestError, setChestError] = useState('');

  // Teacher Dashboard state
  const [pinInput, setPinInput] = useState('');
  const [teacherTab, setTeacherTab] = useState<'board' | 'analytics' | 'reprimand' | 'rewards' | 'codes' | 'bank'>('board');
  const [filterGroup, setFilterGroup] = useState('ALL');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('ALL');
  const [selectedTargets, setSelectedTargets] = useState<string[]>([]);
  const [actionGold, setActionGold] = useState(50);
  const [actionXp, setActionXp] = useState(50);
  const [actionItemId, setActionItemId] = useState('');
  const [actionReason, setActionReason] = useState('');
  const [newCodeText, setNewCodeText] = useState('');
  const [newCodeMinRarity, setNewCodeMinRarity] = useState<TreasureCodeRecord['min_rarity']>('Common');

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3400);
  };

  // Bootstrap content & Three.js engine
  useEffect(() => {
    AudioEngine.configure(options);
    document.documentElement.dataset.fontScale = options.fontScale;
  }, [options]);

  const refreshContent = async (opts = options) => {
    const bundle = await SheetsService.loadContent(opts);
    setKingdoms(bundle.kingdoms);
    setItems(bundle.items);
    setQuestions(bundle.questions);
    setCodes(bundle.treasureCodes);
    setSourceLabel(bundle.sourceLabel);
    setStudents(StorageService.getStudents());
    setAttempts(StorageService.getAttempts());
    setAnnouncements(StorageService.getAnnouncements());
    return bundle;
  };

  useEffect(() => {
    let mounted = true;
    refreshContent(options).then((bundle) => {
      if (!mounted || !canvasHostRef.current) return;
      const engine = new SceneEngine(canvasHostRef.current, options.graphicsQuality, {
        onApproachPortal: (k) => setNearPortal(k),
        onEnterPortal: (k) => enterKingdom(k, bundle.kingdoms),
        onApproachChest: (near) => setNearChest(near),
        onApproachEnemy: (near) => setNearEnemy(near)
      });
      engine.loadHubWorld(bundle.kingdoms, true);
      engineRef.current = engine;
    });
    return () => {
      mounted = false;
      engineRef.current?.dispose();
    };
  }, []);

  // Sync movement lock when overlays open/close
  useEffect(() => {
    engineRef.current?.setMovementEnabled(screen === 'world' && overlay === 'none' && pendingNotices.length === 0);
  }, [screen, overlay, pendingNotices.length]);

  // Update 3D hero when profile/equipment changes
  useEffect(() => {
    if (profile && items.length && engineRef.current) {
      engineRef.current.updateHeroAppearance(profile.char_class, profile.gender, profile.equipped, items);
    }
  }, [profile?.char_class, profile?.gender, profile?.equipped, items]);

  const applyPendingTeacherNotices = (student: StudentProfile): StudentProfile => {
    const allNotices = StorageService.getAnnouncements();
    const unseen = allNotices.filter((n) => {
      if (n.applied_to_ids.includes(student.student_id)) return false;
      if (n.target_type === 'all') return true;
      if (n.target_type === 'group') return n.target_ids.includes(student.class_group);
      return n.target_ids.includes(student.student_id);
    });
    if (!unseen.length) return student;

    let xpBig = parseBigIntSafe(student.xp);
    let gold = student.gold;
    const inv = [...student.inventory];

    unseen.forEach((n) => {
      gold = Math.max(0, gold + n.gold_delta);
      const nextXp = xpBig + BigInt(n.xp_delta);
      xpBig = nextXp < 0n ? 0n : nextXp;
      if (n.item_id && !inv.includes(n.item_id)) inv.push(n.item_id);
      n.applied_to_ids = [...n.applied_to_ids, student.student_id];
    });

    StorageService.saveAnnouncements(allNotices);
    setAnnouncements([...allNotices]);
    setPendingNotices(unseen);

    const nextRank = calculateRankFromXp(xpBig);
    return {
      ...student,
      xp: xpBig.toString(),
      rank: nextRank,
      gold,
      inventory: inv,
      english_level: computeEnglishLevelLabel(nextRank)
    };
  };

  const enterHub = (student: StudentProfile) => {
    const synced = applyPendingTeacherNotices(student);
    setProfile(synced);
    StorageService.upsertStudent(synced);
    setStudents(StorageService.getStudents());
    setActiveKingdom(null);
    setNearPortal(null);
    setNearChest(false);
    setNearEnemy(false);
    setScreen('world');
    setOverlay('none');
    engineRef.current?.loadHubWorld(kingdoms, false);
    engineRef.current?.updateHeroAppearance(synced.char_class, synced.gender, synced.equipped, items);
  };

  const handleCreateProfile = () => {
    const id = newId.trim().toLowerCase() || `hero_${Date.now().toString().slice(-4)}`;
    const displayName = newName.trim() || id;
    const starterWeapon = newClass === 'Wizard' ? 'weapon_oak_staff' : 'weapon_iron_blade';
    const created: StudentProfile = {
      student_id: id, display_name: displayName, class_group: newGroup,
      char_class: newClass, gender: newGender, rank: 1, xp: '0', gold: 50,
      english_level: 'Eiken 3 - Beginner',
      inventory: ['armor_basic', starterWeapon],
      equipped: { hairStyle: newHairStyle, hairColor: newHairColor, armorId: 'armor_basic', weaponId: starterWeapon, accessoryId: '' },
      redeemed_codes: [], kingdom_progress: {}, last_saved: new Date().toISOString()
    };
    AudioEngine.levelUp();
    enterHub(created);
    SheetsService.syncStudentSave(options, created);
    notify(`Welcome to the Bonfire Sanctuary, ${created.display_name}!`);
  };

  const enterKingdom = (k: KingdomDefinition, kingdomList = kingdoms) => {
    if (!k.unlocked) { notify(`${k.name} is sealed. Unlock it in kingdoms.json or Google Sheets!`); return; }
    const active = profile || StorageService.getStudents().find((s) => s.student_id === StorageService.getLastStudentId());
    if (!active) return;

    const sub = SUBMAPS[k.id] || SUBMAPS.D;
    const prog = active.kingdom_progress[k.id] || { victories: 0, completed: false };
    const enemyId = k.enemyIds[prog.victories % k.enemyIds.length] || 'hollow_skeleton';
    const enemy = ENEMIES.find((e) => e.id === enemyId) || ENEMIES[0];

    AudioEngine.click();
    setActiveKingdom(k);
    setCombatEnemy(enemy);
    setEnemyHp(enemy.maxHp);
    setPlayerHp(100);
    setNearPortal(null);
    setOverlay('none');
    engineRef.current?.loadKingdomArena(k, sub, enemy, prog.completed);
    notify(`Entered ${k.name} (${k.path_difficulty} — ${k.xp_multiplier}× XP)`);
  };

  const pickQuestionForKingdom = (kingdomId: string): QuestionItem => {
    const pool = questions.filter((q) => q.kingdom.toUpperCase() === kingdomId.toUpperCase());
    const activePool = pool.length ? pool : questions;
    return activePool[Math.floor(Math.random() * activePool.length)];
  };

  const startCombat = () => {
    if (!activeKingdom || !combatEnemy) return;
    setCurrentQ(pickQuestionForKingdom(activeKingdom.id));
    setShortInput('');
    setCombatFeedback(null);
    setOverlay('combat');
  };

  const submitAnswer = async (answer: string) => {
    if (!profile || !activeKingdom || !combatEnemy || !currentQ) return;
    const isCorrect = answer.trim().toLowerCase() === currentQ.correct_answer.trim().toLowerCase();

    const attempt: AttemptRecord = {
      timestamp: new Date().toISOString(), student_id: profile.student_id,
      question_id: currentQ.id, kingdom: activeKingdom.id,
      is_correct: isCorrect, selected_answer: answer || '(blank)', prompt_snapshot: currentQ.prompt
    };
    await SheetsService.logAttempt(options, attempt);
    const updatedAttempts = StorageService.getAttempts();
    setAttempts(updatedAttempts);

    if (isCorrect) {
      engineRef.current?.triggerHeroAttack(profile.char_class);
      if (profile.char_class === 'Wizard') AudioEngine.spellCast(); else AudioEngine.steelClash();

      const wep = items.find((i) => i.id === profile.equipped.weaponId);
      const armor = items.find((i) => i.id === profile.equipped.armorId);
      const bonusPct = (wep?.stats.xpBonusPct || 0) + (armor?.stats.xpBonusPct || 0);
      const damage = 25 + (wep?.stats.attack || 0);
      const earnedXp = Math.round(PROGRESSION_CONFIG.baseCorrectXp * activeKingdom.xp_multiplier * (1 + bonusPct / 100));
      const nextEnemyHp = Math.max(0, enemyHp - damage);
      setEnemyHp(nextEnemyHp);

      let totalGain = BigInt(earnedXp);
      let goldGain = 0;
      const nextProg = { ...profile.kingdom_progress };
      const kp = nextProg[activeKingdom.id] || { victories: 0, completed: false };

      if (nextEnemyHp === 0) {
        totalGain += BigInt(Math.round(combatEnemy.xpBonus * activeKingdom.xp_multiplier));
        goldGain += combatEnemy.goldBonus;
        const newVic = kp.victories + 1;
        const completed = kp.completed || newVic >= activeKingdom.requiredVictories;
        nextProg[activeKingdom.id] = { victories: newVic, completed };

        setCombatFeedback({
          ok: true,
          msg: `VICTORY! Defeated ${combatEnemy.name}! +${totalGain.toString()} XP & +${goldGain} Gold.${completed ? ' The Map Treasure Box is now UNLOCKED!' : ''}`
        });
      } else {
        setCombatFeedback({ ok: true, msg: `Direct hit for ${damage} DMG! +${earnedXp} XP.` });
      }

      const nextXp = parseBigIntSafe(profile.xp) + totalGain;
      const nextRank = calculateRankFromXp(nextXp);
      if (nextRank > profile.rank) AudioEngine.levelUp();

      const mine = updatedAttempts.filter((a) => a.student_id === profile.student_id);
      const acc = mine.length ? (mine.filter((a) => a.is_correct).length / mine.length) * 100 : undefined;

      const updated: StudentProfile = {
        ...profile, xp: nextXp.toString(), rank: nextRank, gold: profile.gold + goldGain,
        english_level: computeEnglishLevelLabel(nextRank, acc), kingdom_progress: nextProg
      };
      setProfile(updated);
      SheetsService.syncStudentSave(options, updated);
      setStudents(StorageService.getStudents());

      if (nextEnemyHp === 0) {
        window.setTimeout(() => {
          setOverlay('none');
          const sub = SUBMAPS[activeKingdom.id] || SUBMAPS.D;
          const nowDone = nextProg[activeKingdom.id].completed;
          const nextEnemyId = activeKingdom.enemyIds[nextProg[activeKingdom.id].victories % activeKingdom.enemyIds.length];
          const nextE = ENEMIES.find((e) => e.id === nextEnemyId) || combatEnemy;
          setCombatEnemy(nextE);
          setEnemyHp(nextE.maxHp);
          engineRef.current?.loadKingdomArena(activeKingdom, sub, nextE, nowDone);
        }, 1400);
      } else {
        window.setTimeout(() => {
          setCurrentQ(pickQuestionForKingdom(activeKingdom.id));
          setShortInput('');
          setCombatFeedback(null);
        }, 900);
      }
    } else {
      engineRef.current?.triggerEnemyCounterattack();
      AudioEngine.enemyHit();
      const nextHp = Math.max(10, playerHp - combatEnemy.attackDamage);
      setPlayerHp(nextHp);
      setCombatFeedback({ ok: false, msg: `Counterattack! (-${combatEnemy.attackDamage} HP) Hint: ${currentQ.explanation}` });
    }
  };

  const handleRedeemChest = () => {
    if (!profile || !activeKingdom) return;
    const prog = profile.kingdom_progress[activeKingdom.id];
    if (!prog?.completed) {
      setChestError('Defeat this Kingdom’s guardians first to unlock the Map Treasure Box!');
      return;
    }
    const check = validateTreasureCode(chestCodeInput, activeKingdom.id, profile, codes);
    if (!check.ok || !check.record) { setChestError(check.error || 'Invalid code'); return; }

    const reward = rollTreasureReward(check.record, items, profile.char_class);
    AudioEngine.chestOpen();

    const inv = reward.item.slot === 'currency' || profile.inventory.includes(reward.item.id)
      ? [...profile.inventory]
      : [...profile.inventory, reward.item.id];
    const updated: StudentProfile = {
      ...profile,
      gold: profile.gold + reward.goldGranted,
      inventory: inv,
      redeemed_codes: [...profile.redeemed_codes, check.record.code]
    };
    setProfile(updated);
    SheetsService.syncStudentSave(options, updated);
    setStudents(StorageService.getStudents());
    setChestError('');
    setChestResult({ rarity: reward.rarity, name: reward.item.name, desc: reward.item.description, gold: reward.goldGranted });
  };

  const rankInfo = useMemo(() => (profile ? getRankProgressInfo(profile.xp) : null), [profile]);
  const quizIssues = useMemo(() => validateQuestionBank(questions, kingdoms), [questions, kingdoms]);

  // Analytics: most-missed questions
  const missedAnalytics = useMemo(() => {
    const filtered = attempts.filter((a) => !a.is_correct && (selectedStudentId === 'ALL' || a.student_id === selectedStudentId));
    const map = new Map<string, { id: string; prompt: string; kingdom: string; count: number; lastDate: string }>();
    filtered.forEach((a) => {
      const q = questions.find((x) => x.id === a.question_id);
      const cur = map.get(a.question_id) || { id: a.question_id, prompt: q?.prompt || a.prompt_snapshot || a.question_id, kingdom: a.kingdom, count: 0, lastDate: a.timestamp };
      cur.count += 1;
      if (a.timestamp > cur.lastDate) cur.lastDate = a.timestamp;
      map.set(a.question_id, cur);
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [attempts, selectedStudentId, questions]);

  const sendTeacherAction = async (kind: 'reward' | 'reprimand') => {
    if (!actionReason.trim()) { notify('Please enter a reason note.'); return; }
    const targetIds = selectedTargets.length ? selectedTargets : students.map((s) => s.student_id);
    const rec: AnnouncementRewardRecord = {
      id: `ACT_${Date.now()}`,
      target_type: selectedTargets.length ? 'students' : 'all',
      target_ids: targetIds,
      gold_delta: kind === 'reprimand' ? -Math.abs(actionGold) : Math.abs(actionGold),
      xp_delta: kind === 'reprimand' ? 0 : Math.abs(actionXp),
      item_id: kind === 'reward' && actionItemId ? actionItemId : undefined,
      reason: actionReason.trim(),
      applied_to_ids: [],
      timestamp: new Date().toISOString(),
      kind
    };
    await SheetsService.pushAnnouncement(options, rec);
    setAnnouncements(StorageService.getAnnouncements());
    setActionReason('');
    notify(kind === 'reprimand' ? 'Conduct adjustment logged & queued for student sync.' : 'Reward broadcast queued for students!');
  };

  return (
    <div className="dq-root">
      {/* FULL-SCREEN 100vw x 100vh THREE.JS CANVAS */}
      <div ref={canvasHostRef} className="dq-canvas-host" />

      {toast && <div className="dq-toast">{toast}</div>}

      {/* MAIN MENU OVER LIVE ANIMATED BONFIRE */}
      {screen === 'menu' && (
        <div className="dq-main-menu">
          <div className="dq-menu-card">
            <div className="dq-eyebrow">EIKEN GRADE 3 DARK-FANTASY ESL RPG</div>
            <h1 className="dq-title">DALTON QUEST</h1>
            <p className="dq-subtitle">Kindle the bonfire. Conquer Kingdoms D–A–L–T–O–N through English mastery.</p>
            <div className="dq-menu-buttons">
              <button className="dq-btn dq-btn-primary" onClick={() => { AudioEngine.click(); setOverlay('creator'); }}>Start</button>
              <button className="dq-btn" onClick={() => { AudioEngine.click(); setOverlay('load'); }}>Load</button>
              <button className="dq-btn" onClick={() => { AudioEngine.click(); setOverlay('options'); }}>Options</button>
            </div>
            <div className="dq-source-pill">{sourceLabel}</div>
          </div>
          <button className="dq-teacher-corner" onClick={() => { AudioEngine.click(); setPinInput(''); setOverlay('teacher_pin'); }}>
            Teacher Panel
          </button>
        </div>
      )}

      {/* IN-GAME HUD (TOP-LEFT & BOTTOM-LEFT EXACT LAYOUT) */}
      {screen === 'world' && profile && rankInfo && (
        <>
          <div className="dq-hud-top-left">
            <div className="dq-hud-header">
              <span className="dq-hud-class">{profile.char_class} · {profile.display_name}</span>
              <span className="dq-hud-rank">Rank {rankInfo.rank}</span>
            </div>
            <div className="dq-xp-track"><div className="dq-xp-fill" style={{ width: `${rankInfo.progressPct}%` }} /></div>
            <div className="dq-hud-meta">
              <span>{profile.english_level}</span>
              <span className="dq-gold">{profile.gold.toLocaleString()} G</span>
            </div>
            <div className="dq-hud-xp-text">
              XP: {formatBigIntXP(rankInfo.currentXp)} / {rankInfo.isMaxRank ? 'MAX' : formatBigIntXP(rankInfo.nextRankThreshold)}
            </div>
          </div>

          <div className="dq-hud-top-right">
            <div className="dq-realm-name">{activeKingdom ? activeKingdom.name : 'Central Bonfire Sanctuary'}</div>
            <div className="dq-realm-hint">
              {activeKingdom
                ? `Victories: ${(profile.kingdom_progress[activeKingdom.id]?.victories || 0)}/${activeKingdom.requiredVictories} · ${activeKingdom.path_difficulty} (${activeKingdom.xp_multiplier}× XP)`
                : 'WASD / Arrows or Click Ground to Explore · 7 Kingdom Paths'}
            </div>
          </div>

          {/* CONTEXT ACTION PROMPTS */}
          <div className="dq-context-bar">
            {!activeKingdom && nearPortal && (
              <button className="dq-btn dq-btn-primary" onClick={() => enterKingdom(nearPortal)}>
                {nearPortal.unlocked ? `Enter ${nearPortal.name}` : `${nearPortal.name} (Locked Expansion Slot)`}
              </button>
            )}
            {activeKingdom && !profile.kingdom_progress[activeKingdom.id]?.completed && (
              <button className="dq-btn dq-btn-primary" onClick={startCombat}>
                ⚔️ Engage {combatEnemy?.name || 'Guardian'} {nearEnemy ? '(In Range)' : ''}
              </button>
            )}
            {activeKingdom && (
              <button
                className={`dq-btn ${profile.kingdom_progress[activeKingdom.id]?.completed ? 'dq-btn-gold' : ''}`}
                onClick={() => { setChestCodeInput(''); setChestResult(null); setChestError(''); setOverlay('chest'); }}
              >
                🧰 {profile.kingdom_progress[activeKingdom.id]?.completed ? 'Open Map Treasure Box' : 'Treasure Box (Defeat Guardians First)'} {nearChest ? '★' : ''}
              </button>
            )}
            {activeKingdom && (
              <button className="dq-btn" onClick={() => enterHub(profile)}>🔥 Return to Bonfire Hub</button>
            )}
          </div>

          {/* BOTTOM-LEFT MENU */}
          <div className="dq-hud-bottom-left">
            <button className="dq-btn dq-btn-sm" onClick={async () => { AudioEngine.click(); const ok = await SheetsService.syncStudentSave(options, profile); notify(ok ? 'Saved to Google Sheets & Local Storage!' : 'Saved locally!'); }}>Save</button>
            <button className="dq-btn dq-btn-sm" onClick={() => { AudioEngine.click(); setOverlay('wardrobe'); }}>Wardrobe</button>
            <button className="dq-btn dq-btn-sm" onClick={() => { AudioEngine.click(); setOverlay('map'); }}>Kingdom Map</button>
            <button className="dq-btn dq-btn-sm" onClick={() => { AudioEngine.click(); setOverlay('quests'); }}>Quest Log</button>
            <button className="dq-btn dq-btn-sm" onClick={() => { AudioEngine.click(); setOverlay('options'); }}>Options</button>
            <button className="dq-btn dq-btn-sm" onClick={() => { AudioEngine.click(); setScreen('menu'); setOverlay('none'); engineRef.current?.loadHubWorld(kingdoms, true); }}>Main Menu</button>
          </div>
        </>
      )}

      {/* CHARACTER CREATOR MODAL */}
      {overlay === 'creator' && (
        <div className="dq-modal-bg">
          <div className="dq-modal">
            <h2>Forge Your Hero</h2>
            <div className="dq-grid-2">
              <label>Student ID<input value={newId} onChange={(e) => setNewId(e.target.value)} placeholder="e.g. kenji07" /></label>
              <label>Hero Name<input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Sir Kenji" /></label>
              <label>Class Group<select value={newGroup} onChange={(e) => setNewGroup(e.target.value)}><option>7A</option><option>7B</option><option>7C</option><option>7D</option></select></label>
              <label>Class<select value={newClass} onChange={(e) => setNewClass(e.target.value as CharacterClass)}><option value="Warrior">Warrior</option><option value="Wizard">Wizard</option></select></label>
              <label>Body Variant<select value={newGender} onChange={(e) => setNewGender(e.target.value as GenderVariant)}><option value="Male">Male</option><option value="Female">Female</option></select></label>
              <label>Hair Style<select value={newHairStyle} onChange={(e) => setNewHairStyle(e.target.value)}><option value="short">Short</option><option value="braided">Braided</option><option value="long">Long</option><option value="spiky">Spiky</option><option value="hooded">Hooded</option></select></label>
              <label>Hair Color<input type="color" value={newHairColor} onChange={(e) => setNewHairColor(e.target.value)} /></label>
            </div>
            <div className="dq-modal-actions">
              <button className="dq-btn dq-btn-primary" onClick={handleCreateProfile}>Enter Bonfire Field</button>
              <button className="dq-btn" onClick={() => setOverlay('none')}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* LOAD PROFILE MODAL */}
      {overlay === 'load' && (
        <div className="dq-modal-bg">
          <div className="dq-modal">
            <h2>Load Saved Hero</h2>
            <div className="dq-list">
              {students.map((s) => (
                <div key={s.student_id} className="dq-row">
                  <div>
                    <strong>{s.display_name}</strong> ({s.student_id} · {s.class_group})
                    <div className="dq-muted">{s.char_class} ({s.gender}) · Rank {s.rank} · {s.english_level} · {s.gold}G</div>
                  </div>
                  <button className="dq-btn dq-btn-primary" onClick={() => { AudioEngine.click(); enterHub(s); }}>Resume</button>
                </div>
              ))}
            </div>
            <div className="dq-modal-actions"><button className="dq-btn" onClick={() => setOverlay('none')}>Close</button></div>
          </div>
        </div>
      )}

      {/* CENTER-SCREEN ENGLISH COMBAT OVERLAY */}
      {overlay === 'combat' && currentQ && combatEnemy && (
        <div className="dq-vignette">
          <div className="dq-combat-card">
            <div className="dq-combat-bars">
              <div><div className="dq-muted">YOU ({playerHp} HP)</div><div className="dq-hp-track"><div className="dq-hp-player" style={{ width: `${playerHp}%` }} /></div></div>
              <div className="dq-center"><strong>{combatEnemy.name}</strong><div className="dq-muted">{currentQ.category} · {currentQ.difficulty}</div></div>
              <div><div className="dq-muted">ENEMY ({enemyHp}/{combatEnemy.maxHp})</div><div className="dq-hp-track"><div className="dq-hp-enemy" style={{ width: `${(enemyHp / combatEnemy.maxHp) * 100}%` }} /></div></div>
            </div>

            <div className="dq-question-box">
              {currentQ.prompt}
              {currentQ.audio_url && (
                <div style={{ marginTop: 10 }}>
                  <audio controls src={currentQ.audio_url} />
                </div>
              )}
            </div>

            {currentQ.questionMode === 'short_input' || !currentQ.choice_a ? (
              <div className="dq-short-input">
                <input value={shortInput} onChange={(e) => setShortInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submitAnswer(shortInput)} placeholder="Type your English answer..." autoFocus />
                <button className="dq-btn dq-btn-primary" onClick={() => submitAnswer(shortInput)}>Strike!</button>
              </div>
            ) : (
              <div className="dq-choices">
                {[currentQ.choice_a, currentQ.choice_b, currentQ.choice_c, currentQ.choice_d].filter(Boolean).map((ch, idx) => (
                  <button key={idx} className="dq-btn dq-choice-btn" onClick={() => submitAnswer(ch)}>
                    <span className="dq-choice-key">{['A', 'B', 'C', 'D'][idx]}</span> {ch}
                  </button>
                ))}
              </div>
            )}

            {combatFeedback && (
              <div className={`dq-feedback ${combatFeedback.ok ? 'ok' : 'err'}`}>{combatFeedback.msg}</div>
            )}

            <div className="dq-modal-actions">
              <button className="dq-btn" onClick={() => setOverlay('none')}>Retreat to Path</button>
            </div>
          </div>
        </div>
      )}

      {/* TEACHER-GATED TREASURE CHEST MODAL */}
      {overlay === 'chest' && (
        <div className="dq-vignette">
          <div className="dq-modal">
            <h2>🧰 Ancient Kingdom Treasure Box</h2>
            <p className="dq-muted">Enter the one-time Teacher Code written on the classroom board. (Demo codes: DALTON-D1, BONFIRE-7, EIKEN-RARE, DALTON-UNIFORM)</p>
            <input value={chestCodeInput} onChange={(e) => setChestCodeInput(e.target.value.toUpperCase())} placeholder="ENTER BOARD CODE..." />
            {chestError && <div className="dq-feedback err">{chestError}</div>}
            {chestResult && (
              <div className={`dq-loot-card rarity-${chestResult.rarity.replace(/\s+/g, '')}`}>
                <div className="dq-eyebrow">{chestResult.rarity}</div>
                <h3>{chestResult.name}</h3>
                <p>{chestResult.desc}</p>
                {chestResult.gold > 0 && <strong className="dq-gold">+{chestResult.gold} Gold Added!</strong>}
              </div>
            )}
            <div className="dq-modal-actions">
              <button className="dq-btn dq-btn-gold" onClick={handleRedeemChest}>Unlock Chest</button>
              <button className="dq-btn" onClick={() => setOverlay('none')}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* WARDROBE / INVENTORY MODAL */}
      {overlay === 'wardrobe' && profile && (
        <div className="dq-modal-bg">
          <div className="dq-modal">
            <h2>Wardrobe & Equipment Loadout</h2>
            <div className="dq-grid-2">
              <label>Hair Style
                <select value={profile.equipped.hairStyle} onChange={(e) => setProfile({ ...profile, equipped: { ...profile.equipped, hairStyle: e.target.value } })}>
                  <option value="short">Short</option><option value="braided">Braided</option><option value="long">Long</option><option value="spiky">Spiky</option><option value="hooded">Hooded</option>
                </select>
              </label>
              <label>Hair Color
                <input type="color" value={profile.equipped.hairColor} onChange={(e) => setProfile({ ...profile, equipped: { ...profile.equipped, hairColor: e.target.value } })} />
              </label>
            </div>
            <div className="dq-list">
              {profile.inventory.map((id) => {
                const it = items.find((x) => x.id === id);
                if (!it) return null;
                const equipped = profile.equipped.armorId === it.id || profile.equipped.weaponId === it.id || profile.equipped.accessoryId === it.id;
                return (
                  <div key={it.id} className="dq-row">
                    <div>
                      <span className={`dq-tag rarity-${it.rarity.replace(/\s+/g, '')}`}>[{it.rarity}]</span> <strong>{it.name}</strong>
                      <div className="dq-muted">{it.description} (Value: {it.gold_value}G)</div>
                    </div>
                    <div className="dq-inline-actions">
                      {['armor', 'weapon', 'accessory', 'hair'].includes(it.slot) && (
                        <button className="dq-btn dq-btn-sm dq-btn-primary" disabled={equipped} onClick={() => {
                          const eq = { ...profile.equipped };
                          if (it.slot === 'armor') eq.armorId = it.id;
                          if (it.slot === 'weapon') eq.weaponId = it.id;
                          if (it.slot === 'accessory') eq.accessoryId = it.id;
                          if (it.slot === 'hair') { eq.hairStyle = it.model_or_style_key; if (it.colorHex) eq.hairColor = it.colorHex; }
                          const next = { ...profile, equipped: eq };
                          setProfile(next); SheetsService.syncStudentSave(options, next);
                        }}>{equipped ? 'Equipped' : 'Equip'}</button>
                      )}
                      {it.slot === 'gem' && (
                        <button className="dq-btn dq-btn-sm dq-btn-gold" onClick={() => {
                          const next = { ...profile, gold: profile.gold + it.gold_value, inventory: profile.inventory.filter((x) => x !== it.id) };
                          setProfile(next); SheetsService.syncStudentSave(options, next); notify(`Sold ${it.name} for +${it.gold_value}G!`);
                        }}>Sell (+{it.gold_value}G)</button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="dq-modal-actions"><button className="dq-btn" onClick={() => setOverlay('none')}>Close</button></div>
          </div>
        </div>
      )}

      {/* KINGDOM MAP MODAL */}
      {overlay === 'map' && profile && (
        <div className="dq-modal-bg">
          <div className="dq-modal">
            <h2>Kingdoms of Dalton</h2>
            <div className="dq-list">
              {kingdoms.map((k) => {
                const done = profile.kingdom_progress[k.id]?.completed;
                return (
                  <div key={k.id} className="dq-row">
                    <div>
                      <strong>{k.name}</strong> <span className="dq-muted">({k.path_difficulty} · {k.xp_multiplier}× XP)</span>
                      <div className="dq-muted">{k.description}</div>
                    </div>
                    <button className="dq-btn dq-btn-sm dq-btn-primary" disabled={!k.unlocked} onClick={() => enterKingdom(k)}>
                      {!k.unlocked ? 'Sealed' : done ? 'Revisit ✓' : 'Travel'}
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="dq-modal-actions"><button className="dq-btn" onClick={() => setOverlay('none')}>Close</button></div>
          </div>
        </div>
      )}

      {/* QUEST LOG MODAL */}
      {overlay === 'quests' && profile && (
        <div className="dq-modal-bg">
          <div className="dq-modal">
            <h2>Quest Log & Eiken 3 Mastery</h2>
            <p className="dq-muted">Defeat each Kingdom’s guardians to unlock its Treasure Box, then enter Teacher’s classroom board code.</p>
            <div className="dq-list">
              {kingdoms.filter((k) => k.unlocked).map((k) => {
                const p = profile.kingdom_progress[k.id] || { victories: 0, completed: false };
                return (
                  <div key={k.id} className="dq-row">
                    <span>{k.name}</span>
                    <span className={p.completed ? 'dq-gold' : 'dq-muted'}>{p.completed ? 'CLEAR — Chest Unlocked' : `${p.victories}/${k.requiredVictories} Guardians`}</span>
                  </div>
                );
              })}
            </div>
            <div className="dq-modal-actions"><button className="dq-btn" onClick={() => setOverlay('none')}>Close</button></div>
          </div>
        </div>
      )}

      {/* OPTIONS MODAL (GRAPHICS, AUDIO, ACCESSIBILITY, GOOGLE SHEETS) */}
      {overlay === 'options' && (
        <div className="dq-modal-bg">
          <div className="dq-modal">
            <h2>Options & Google Sheets Pipeline</h2>
            <div className="dq-grid-2">
              <label>Graphics Quality (School Laptops)
                <select value={options.graphicsQuality} onChange={(e) => { const next = { ...options, graphicsQuality: e.target.value as GameOptions['graphicsQuality'] }; setOptions(next); StorageService.saveOptions(next); engineRef.current?.applyQuality(next.graphicsQuality); }}>
                  <option value="low">Low (Chromebook)</option><option value="medium">Medium</option><option value="high">High</option>
                </select>
              </label>
              <label>Font Size (Accessibility)
                <select value={options.fontScale} onChange={(e) => { const next = { ...options, fontScale: e.target.value as GameOptions['fontScale'] }; setOptions(next); StorageService.saveOptions(next); }}>
                  <option value="normal">Normal</option><option value="large">Large</option><option value="xlarge">Extra Large</option>
                </select>
              </label>
              <label>Master Volume ({Math.round(options.masterVolume * 100)}%)
                <input type="range" min="0" max="1" step="0.05" value={options.masterVolume} onChange={(e) => { const next = { ...options, masterVolume: Number(e.target.value) }; setOptions(next); StorageService.saveOptions(next); }} />
              </label>
              <label>Mute All Audio
                <select value={options.muted ? 'yes' : 'no'} onChange={(e) => { const next = { ...options, muted: e.target.value === 'yes' }; setOptions(next); StorageService.saveOptions(next); }}>
                  <option value="no">Sound On</option><option value="yes">Muted</option>
                </select>
              </label>
            </div>
            <label>Google Apps Script Web App URL (Full Two-Way Classroom Sync)
              <input value={options.appsScriptUrl} onChange={(e) => setOptions({ ...options, appsScriptUrl: e.target.value })} placeholder="https://script.google.com/macros/s/.../exec" />
            </label>
            <label>Published Questions CSV URL (Simple Read-Only Mode)
              <input value={options.csvUrls.questions} onChange={(e) => setOptions({ ...options, csvUrls: { ...options.csvUrls, questions: e.target.value } })} placeholder="https://docs.google.com/spreadsheets/d/.../pub?output=csv" />
            </label>
            <div className="dq-modal-actions">
              <button className="dq-btn dq-btn-primary" onClick={async () => { StorageService.saveOptions(options); await refreshContent(options); notify('Options saved & content synced!'); setOverlay('none'); }}>Save & Sync</button>
              <button className="dq-btn" onClick={() => setOverlay('none')}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* TEACHER PIN GATE */}
      {overlay === 'teacher_pin' && (
        <div className="dq-modal-bg">
          <div className="dq-modal" style={{ maxWidth: 400 }}>
            <h2>Teacher Classroom Access</h2>
            <p className="dq-muted">Enter Teacher PIN (default: 2026)</p>
            <input type="password" value={pinInput} onChange={(e) => setPinInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && pinInput === options.teacherPin) setOverlay('teacher'); }} placeholder="PIN" autoFocus />
            <div className="dq-modal-actions">
              <button className="dq-btn dq-btn-primary" onClick={() => { if (pinInput === options.teacherPin) setOverlay('teacher'); else notify('Incorrect Teacher PIN.'); }}>Unlock</button>
              <button className="dq-btn" onClick={() => setOverlay('none')}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* 6-TAB TEACHER CLASSROOM MANAGEMENT DASHBOARD */}
      {overlay === 'teacher' && (
        <div className="dq-modal-bg">
          <div className="dq-modal dq-modal-wide">
            <div className="dq-hud-header">
              <h2>Teacher Classroom Management Dashboard</h2>
              <button className="dq-btn dq-btn-sm" onClick={() => setOverlay('none')}>Close</button>
            </div>
            <div className="dq-tabs">
              {([['board', '1. Leaderboard'], ['analytics', '2. Struggle Analytics'], ['reprimand', '3. Reprimand'], ['rewards', '4. Rewards'], ['codes', '5. Treasure Codes'], ['bank', '6. Quiz Bank']] as const).map(([k, lbl]) => (
                <button key={k} className={`dq-btn dq-btn-sm ${teacherTab === k ? 'dq-btn-primary' : ''}`} onClick={() => setTeacherTab(k)}>{lbl}</button>
              ))}
            </div>

            {teacherTab === 'board' && (
              <div>
                <div className="dq-inline-actions" style={{ marginBottom: 10 }}>
                  <select value={filterGroup} onChange={(e) => setFilterGroup(e.target.value)} style={{ maxWidth: 160 }}>
                    <option value="ALL">All Groups</option><option value="7A">7A</option><option value="7B">7B</option><option value="7C">7C</option><option value="7D">7D</option>
                  </select>
                  <button className="dq-btn dq-btn-sm" onClick={() => { navigator.clipboard?.writeText(StorageService.exportSnapshot()); notify('JSON snapshot copied to clipboard!'); }}>Export JSON</button>
                </div>
                <table className="dq-table">
                  <thead><tr><th>Hero</th><th>Group</th><th>Class</th><th>Rank</th><th>XP</th><th>Gold</th><th>English Level</th><th>Cleared</th></tr></thead>
                  <tbody>
                    {[...students].filter((s) => filterGroup === 'ALL' || s.class_group === filterGroup)
                      .sort((a, b) => (parseBigIntSafe(b.xp) > parseBigIntSafe(a.xp) ? 1 : -1))
                      .map((s) => (
                        <tr key={s.student_id}>
                          <td>{s.display_name}</td><td>{s.class_group}</td><td>{s.char_class}</td><td>Rank {s.rank}</td>
                          <td>{formatBigIntXP(s.xp)}</td><td className="dq-gold">{s.gold}G</td><td>{s.english_level}</td>
                          <td>{Object.values(s.kingdom_progress).filter((p) => p.completed).length}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}

            {teacherTab === 'analytics' && (
              <div>
                <label>Inspect Student or Whole Class
                  <select value={selectedStudentId} onChange={(e) => setSelectedStudentId(e.target.value)}>
                    <option value="ALL">Class-Wide Aggregate</option>
                    {students.map((s) => <option key={s.student_id} value={s.student_id}>{s.display_name} ({s.class_group})</option>)}
                  </select>
                </label>
                <table className="dq-table">
                  <thead><tr><th>Q-ID</th><th>Kingdom</th><th>Most-Missed Question</th><th>Misses</th><th>Last Missed</th></tr></thead>
                  <tbody>
                    {missedAnalytics.map((m) => (
                      <tr key={m.id}><td>{m.id}</td><td>{m.kingdom}</td><td>{m.prompt}</td><td className="dq-err">{m.count}</td><td>{m.lastDate.slice(0, 10)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {(teacherTab === 'reprimand' || teacherTab === 'rewards') && (
              <div>
                <p className="dq-muted">Select specific students below, or leave none checked to target ALL students:</p>
                <div className="dq-chip-list">
                  {students.map((s) => {
                    const on = selectedTargets.includes(s.student_id);
                    return (
                      <button key={s.student_id} className={`dq-btn dq-btn-sm ${on ? 'dq-btn-primary' : ''}`} onClick={() => setSelectedTargets(on ? selectedTargets.filter((x) => x !== s.student_id) : [...selectedTargets, s.student_id])}>
                        {on ? '☑ ' : '☐ '}{s.display_name} ({s.class_group})
                      </button>
                    );
                  })}
                </div>
                <div className="dq-grid-2">
                  <label>{teacherTab === 'reprimand' ? 'Gold Deduction Amount' : 'Gold Bonus'}<input type="number" value={actionGold} onChange={(e) => setActionGold(Number(e.target.value))} /></label>
                  {teacherTab === 'rewards' && <label>XP Bonus<input type="number" value={actionXp} onChange={(e) => setActionXp(Number(e.target.value))} /></label>}
                  {teacherTab === 'rewards' && (
                    <label>Optional Treasure Item
                      <select value={actionItemId} onChange={(e) => setActionItemId(e.target.value)}>
                        <option value="">None</option>
                        {items.filter((i) => i.slot !== 'currency').map((i) => <option key={i.id} value={i.id}>[{i.rarity}] {i.name}</option>)}
                      </select>
                    </label>
                  )}
                </div>
                <label>Required Reason / Message Shown to Student<input value={actionReason} onChange={(e) => setActionReason(e.target.value)} placeholder={teacherTab === 'reprimand' ? 'e.g. Off-task behavior during partner practice' : 'e.g. Outstanding teamwork in Period 2!'} /></label>
                <button className={`dq-btn ${teacherTab === 'reprimand' ? 'dq-btn-danger' : 'dq-btn-gold'}`} onClick={() => sendTeacherAction(teacherTab === 'reprimand' ? 'reprimand' : 'reward')}>
                  {teacherTab === 'reprimand' ? 'Apply Conduct Gold Deduction' : 'Send Reward'}
                </button>
              </div>
            )}

            {teacherTab === 'codes' && (
              <div>
                <div className="dq-inline-actions" style={{ marginBottom: 10 }}>
                  <input value={newCodeText} onChange={(e) => setNewCodeText(e.target.value.toUpperCase())} placeholder="NEW CODE (e.g. EIKEN-W4)" />
                  <select value={newCodeMinRarity} onChange={(e) => setNewCodeMinRarity(e.target.value as TreasureCodeRecord['min_rarity'])}>
                    <option>Common</option><option>Uncommon</option><option>Rare</option><option>Extremely Rare</option>
                  </select>
                  <button className="dq-btn dq-btn-primary" onClick={() => {
                    if (!newCodeText.trim()) return;
                    const next = [{ code: newCodeText.trim(), active: true, allowed_kingdom: 'ANY', min_rarity: newCodeMinRarity }, ...codes];
                    setCodes(next); StorageService.saveCodes(next); setNewCodeText('');
                  }}>Add Code</button>
                </div>
                <table className="dq-table">
                  <thead><tr><th>Code</th><th>Min Rarity</th><th>Status</th><th>Redeemed By</th><th>Action</th></tr></thead>
                  <tbody>
                    {codes.map((c, idx) => (
                      <tr key={c.code}>
                        <td><strong>{c.code}</strong></td><td>{c.min_rarity}</td><td>{c.active ? 'Active' : 'Disabled'}</td>
                        <td>{students.filter((s) => s.redeemed_codes.includes(c.code)).map((s) => s.display_name).join(', ') || '—'}</td>
                        <td><button className="dq-btn dq-btn-sm" onClick={() => { const next = [...codes]; next[idx] = { ...c, active: !c.active }; setCodes(next); StorageService.saveCodes(next); }}>{c.active ? 'Disable' : 'Enable'}</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {teacherTab === 'bank' && (
              <div>
                <div className="dq-inline-actions" style={{ marginBottom: 10 }}>
                  <button className="dq-btn dq-btn-primary" onClick={async () => { await refreshContent(options); notify('Synced & validated question bank!'); }}>Refresh from Google Sheets</button>
                  <span className="dq-muted">Loaded {questions.length} questions · {quizIssues.length} validation issue(s) · Source: {sourceLabel}</span>
                </div>
                {quizIssues.length === 0 ? (
                  <div className="dq-feedback ok">All {questions.length} questions passed validation with zero errors!</div>
                ) : (
                  <div className="dq-list">
                    {quizIssues.map((iss, i) => <div key={i} className={`dq-feedback ${iss.severity === 'error' ? 'err' : ''}`}>[{iss.questionId}] {iss.message}</div>)}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TEACHER REWARD / CONDUCT NOTIFICATION POPUP */}
      {pendingNotices.length > 0 && (
        <div className="dq-vignette">
          <div className="dq-modal" style={{ maxWidth: 480 }}>
            <h2>{pendingNotices[0].kind === 'reprimand' ? '⚠️ Classroom Conduct Notice' : '✨ Teacher Reward Received!'}</h2>
            <p>{pendingNotices[0].reason}</p>
            <div className="dq-muted">
              {pendingNotices[0].gold_delta !== 0 && `Gold: ${pendingNotices[0].gold_delta > 0 ? '+' : ''}${pendingNotices[0].gold_delta}G  `}
              {pendingNotices[0].xp_delta > 0 && `XP: +${pendingNotices[0].xp_delta}`}
            </div>
            <div className="dq-modal-actions">
              <button className="dq-btn dq-btn-primary" onClick={() => setPendingNotices((prev) => prev.slice(1))}>Acknowledge</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}