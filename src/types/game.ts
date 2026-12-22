export type CharacterClass = 'Warrior' | 'Wizard';
export type GenderVariant = 'Male' | 'Female';
export type Rarity = 'Common' | 'Uncommon' | 'Rare' | 'Extremely Rare';
export type ItemSlot = 'weapon' | 'armor' | 'hair' | 'accessory' | 'currency' | 'gem';
export type DifficultyTier = 'Easy' | 'Normal' | 'Hard' | 'Expert';
export type GraphicsQuality = 'low' | 'medium' | 'high';
export type FontScale = 'normal' | 'large' | 'xlarge';
export type ProgressionMode = 'doubling_bigint' | 'capped_doubling' | 'polynomial';

export interface BiomeConfig {
  skyColor: string;
  fogColor: string;
  fogDensity: number;
  groundTint: string;
  accentColor: string;
  torchColor: string;
  angleDeg: number;
}

export interface KingdomDefinition {
  id: string;
  name: string;
  letter: string;
  path_difficulty: DifficultyTier;
  xp_multiplier: number;
  unlocked: boolean;
  biome_config: BiomeConfig;
  description: string;
  enemyIds: string[];
  requiredVictories: number;
  mapFile?: string;
}

export interface SubMapDefinition {
  id: string;
  kingdomId: string;
  title: string;
  subtitle: string;
  arenaRadius: number;
  encounters: number;
  landmarks: Array<{
    type: 'arch' | 'pillar' | 'obelisk' | 'brazier' | 'ruin_wall';
    x: number;
    z: number;
    scale?: number;
    rotationY?: number;
  }>;
  chestPosition: { x: number; z: number };
}

export interface EnemyDefinition {
  id: string;
  name: string;
  title: string;
  kingdomIds: string[];
  difficulty: DifficultyTier;
  maxHp: number;
  attackDamage: number;
  xpBonus: number;
  goldBonus: number;
  primaryColor: string;
  accentColor: string;
  scale: number;
  silhouette: 'skeleton' | 'knight' | 'mage' | 'gargoyle' | 'drake' | 'warden';
  modelPath?: string;
}

export interface ItemDefinition {
  id: string;
  name: string;
  rarity: Rarity;
  slot: ItemSlot;
  class_restriction: 'Any' | CharacterClass;
  gold_value: number;
  stats: {
    attack?: number;
    defense?: number;
    xpBonusPct?: number;
  };
  model_or_style_key: string;
  colorHex?: string;
  accentHex?: string;
  description: string;
  modelPath?: string;
}

export interface QuestionItem {
  id: string;
  kingdom: string;
  difficulty: DifficultyTier;
  category: 'Vocabulary' | 'Grammar' | 'Reading' | 'Listening';
  questionMode?: 'mc' | 'short_input';
  prompt: string;
  choice_a: string;
  choice_b: string;
  choice_c: string;
  choice_d: string;
  correct_answer: string;
  explanation: string;
  audio_url?: string;
  isSample?: boolean;
}

export interface EquippedLoadout {
  hairStyle: string;
  hairColor: string;
  armorId: string;
  weaponId: string;
  accessoryId: string;
}

export interface StudentProfile {
  student_id: string;
  display_name: string;
  class_group: string;
  char_class: CharacterClass;
  gender: GenderVariant;
  rank: number;
  xp: string; // BigInt stored as decimal string for JSON safety
  gold: number;
  english_level: string;
  inventory: string[]; // Array of ItemDefinition.id
  equipped: EquippedLoadout;
  redeemed_codes: string[];
  kingdom_progress: Record<string, { victories: number; completed: boolean }>;
  last_saved: string;
}

export interface AttemptRecord {
  timestamp: string;
  student_id: string;
  question_id: string;
  kingdom: string;
  is_correct: boolean;
  selected_answer: string;
  prompt_snapshot?: string;
}

export interface TreasureCodeRecord {
  code: string;
  active: boolean;
  allowed_kingdom: string; // 'ANY' or kingdom id e.g. 'D'
  min_rarity: Rarity;
  guaranteed_item_id?: string;
  notes?: string;
}

export interface AnnouncementRewardRecord {
  id: string;
  target_type: 'all' | 'group' | 'students';
  target_ids: string[];
  gold_delta: number;
  xp_delta: number;
  item_id?: string;
  reason: string;
  applied_to_ids: string[];
  timestamp: string;
  kind: 'reward' | 'reprimand';
}

export interface GameOptions {
  graphicsQuality: GraphicsQuality;
  masterVolume: number;
  ambienceVolume: number;
  sfxVolume: number;
  muted: boolean;
  fontScale: FontScale;
  teacherPin: string;
  appsScriptUrl: string;
  csvUrls: {
    questions: string;
    treasureCodes: string;
    items: string;
    kingdoms: string;
  };
}

export interface ProgressionConfig {
  maxRank: number;
  mode: ProgressionMode;
  baseRank2Xp: number;
  cappedDoublingMaxStep: number;
  polynomialBase: number;
  polynomialExponent: number;
  baseCorrectXp: number;
  goldTiers: {
    small: number;
    medium: number;
    large: number;
  };
  dropWeights: Record<Rarity, number>;
}
