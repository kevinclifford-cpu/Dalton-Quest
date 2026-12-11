// =============================================================================
// DALTON QUEST — PAPER-DOLL ITEM & STUDENT MODDING REGISTRY
// =============================================================================
// How students add a custom item:
// 1. Draw transparent 256x256 PNGs: <spriteId>_down.png, _up.png, _right.png
//    (Left view is automatically mirrored from _right.png!)
// 2. Upload them to:
//      - Assets/Gear/Weapons/  (for type: "weapon")
//      - Assets/Gear/Shields/  (for type: "shield")
//      - Assets/Gear/Armor/    (for type: "armor")
// 3. Add one object below inside STUDENT_MOD_ITEMS!

const CORE_ITEMS = [
  // --- TRINKETS ---
  { name: "Wooden Pencils", type: "trinket", rarity: "Common", value: 15, shopPrice: 30, desc: "Classic classroom charm" },
  { name: "Hydro Water Bottle", type: "trinket", rarity: "Common", value: 15, shopPrice: 0, desc: "Stay hydrated on quests" },
  { name: "Canvas Backpack", type: "trinket", rarity: "Common", value: 20, shopPrice: 0, desc: "Sturdy school pack" },
  { name: "Dazzling Ruby (Worth 440G)", type: "ruby", rarity: "Rare", value: 440, shopPrice: 0, desc: "Sell at Dalton Goods for huge Gold!" },

  // --- AURAS / HAIR DYES ---
  { name: "Silver Frost Aura", type: "hair", color: "#e2e8f0", rarity: "Uncommon", value: 40, shopPrice: 60, desc: "Orbiting frost motes" },
  { name: "Crimson Flame Aura", type: "hair", color: "#ef4444", rarity: "Uncommon", value: 40, shopPrice: 60, desc: "Orbiting ember motes" },
  { name: "Emerald Wind Aura", type: "hair", color: "#10b981", rarity: "Uncommon", value: 40, shopPrice: 60, desc: "Orbiting green spirit motes" },
  { name: "Solar Gold Aura", type: "hair", color: "#facc15", rarity: "Uncommon", value: 40, shopPrice: 60, desc: "Orbiting golden spirit motes" },
  { name: "Azure Starlight Aura", type: "hair", color: "#38bdf8", rarity: "Uncommon", value: 40, shopPrice: 60, desc: "Orbiting sky-blue spirit motes" },

  // --- ARMOR (Assets/Gear/Armor/<spriteId>_<dir>.png) ---
  { name: "Basic Adventurer Gear", type: "armor", style: "basic", spriteId: "armor_basic", rarity: "Common", value: 20, shopPrice: 0, desc: "Simple starter tunic" },
  { name: "Upgraded Emerald Armor", type: "armor", style: "upgraded", spriteId: "armor_upgraded", rarity: "Uncommon", value: 50, shopPrice: 110, desc: "Reinforced emerald battle armor" },
  { name: "Royal Sapphire Plate", type: "armor", style: "rare", spriteId: "armor_rare", rarity: "Rare", value: 120, shopPrice: 260, desc: "Gleaming royal blue armor" },
  { name: "Legendary Dragonscale", type: "armor", style: "legendary", spriteId: "armor_legendary", rarity: "Extremely Rare", value: 350, shopPrice: 700, desc: "Forged in volcano fire" },
  { name: "Legendary Dalton Tokyo Uniform", type: "armor", style: "dalton", spriteId: "armor_dalton", rarity: "Extremely Rare", value: 400, shopPrice: 800, desc: "Dalton Tokyo uniform & gold crest" },

  // --- WEAPONS (Assets/Gear/Weapons/<spriteId>_<dir>.png) ---
  { name: "Tempered Steel Sword", type: "weapon", tier: 1, spriteId: "steel_sword", rarity: "Uncommon", value: 45, shopPrice: 95, desc: "Reliable iron-forged blade" },
  { name: "Runic Arcane Blade", type: "weapon", tier: 2, spriteId: "arcane_blade", rarity: "Rare", value: 110, shopPrice: 240, desc: "Glowing azure enchanted blade" },
  { name: "Legendary Mythril Blade", type: "weapon", tier: 3, spriteId: "mythril_blade", rarity: "Extremely Rare", value: 350, shopPrice: 650, desc: "Radiant golden mythril weapon" },

  // --- SHIELDS (Assets/Gear/Shields/<spriteId>_<dir>.png) ---
  { name: "Wooden Buckler", type: "shield", tier: 1, spriteId: "wooden_buckler", rarity: "Common", value: 25, shopPrice: 55, desc: "Light oak starter shield" },
  { name: "Iron Kite Shield", type: "shield", tier: 2, spriteId: "iron_kite", rarity: "Uncommon", value: 60, shopPrice: 130, desc: "Sturdy steel heater shield" },
  { name: "Dalton Crest Aegis", type: "shield", tier: 3, spriteId: "dalton_aegis", rarity: "Rare", value: 140, shopPrice: 300, desc: "Golden-trimmed shield of Dalton" }
];

// =============================================================================
// STUDENT MODS — ADD YOUR CUSTOM ITEMS HERE!
// =============================================================================
const STUDENT_MOD_ITEMS = [
  // Example (uncomment and edit to add a student's custom weapon!):
  // {
  //   name: "Kenji's Pixel Katana",
  //   type: "weapon",         // "weapon", "shield", "armor", or "hair"
  //   tier: 2,                // 1 (Uncommon), 2 (Rare), 3 (Legendary)
  //   spriteId: "kenji_katana",
  //   rarity: "Rare",         // "Common", "Uncommon", "Rare", or "Extremely Rare"
  //   value: 120,             // Sell value in Gold
  //   shopPrice: 250,         // Set to 0 if chest-drop only
  //   desc: "Crafted by Kenji in Period 2!"
  // }
];

// Gold drops for Treasure Chests
const GOLD_LOOT_DROPS = {
  "Common": { name: "Small Pouch of Gold", type: "gold", amount: 30, rarity: "Common" },
  "Uncommon": { name: "Medium Bag of Gold", type: "gold", amount: 90, rarity: "Uncommon" },
  "Rare": { name: "Large Chest of Gold", type: "gold", amount: 220, rarity: "Rare" },
  "Extremely Rare": { name: "Dragon Hoard of Gold", type: "gold", amount: 880, rarity: "Extremely Rare" }
};

// Automatically build ALL_ITEMS, DALTON_GOODS_SHOP, and LOOT_TABLES
const ALL_ITEMS = [...CORE_ITEMS, ...STUDENT_MOD_ITEMS];

const DALTON_GOODS_SHOP = ALL_ITEMS
  .filter(item => typeof item.shopPrice === "number" && item.shopPrice > 0)
  .map(item => Object.assign({}, item, { price: item.shopPrice }));

const LOOT_TABLES = {
  "Common": [GOLD_LOOT_DROPS["Common"]],
  "Uncommon": [GOLD_LOOT_DROPS["Uncommon"]],
  "Rare": [GOLD_LOOT_DROPS["Rare"]],
  "Extremely Rare": [GOLD_LOOT_DROPS["Extremely Rare"]]
};

ALL_ITEMS.forEach(item => {
  if (item.inLootPool === false) return;
  const bucket = LOOT_TABLES[item.rarity];
  if (bucket) bucket.push(Object.assign({}, item));
});
