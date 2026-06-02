import type { EnemyDef } from '../core/content';

export const enemyDefs: readonly EnemyDef[] = [
  {
    id: 'crab',
    name: 'Crab',
    maxHp: 75,
    speed: 0.22, // cols/sec — a slow, deliberate march (~40s to cross the board)
    attackDamage: 20,
    attackIntervalMs: 1000,
    bounty: 25,
  },
  {
    id: 'scuttler',
    name: 'Scuttler',
    maxHp: 45,
    speed: 0.4, // cols/sec — a fragile rusher (~22s to cross the 9-col board)
    attackDamage: 14,
    attackIntervalMs: 900,
    bounty: 18,
  },
  {
    id: 'brute',
    name: 'Brute',
    maxHp: 170,
    speed: 0.14, // cols/sec — a slow wall-breaker (~64s to cross the 9-col board)
    attackDamage: 34,
    attackIntervalMs: 1200,
    bounty: 55,
  },
  {
    id: 'tortoise',
    name: 'Tortoise',
    maxHp: 140,
    speed: 0.16, // cols/sec — a slow armored shell (~56s to cross the 9-col board)
    attackDamage: 26,
    attackIntervalMs: 1300,
    bounty: 50,
    armor: 12, // flat per-hit cut: a 25-dmg harpoon does ~13, the mortar's 70 folds it
  },
  {
    id: 'diver',
    name: 'Diver',
    maxHp: 70,
    speed: 0.34, // cols/sec — fast, but only on flooded lanes; beaches on Dry terrain
    attackDamage: 18,
    attackIntervalMs: 1000,
    bounty: 30,
    aquatic: true, // stalls on Dry cells: dangerous at high tide, harmless at low
  },
  {
    id: 'gull',
    name: 'Gull',
    maxHp: 40,
    speed: 0.42, // cols/sec — a fragile FLIER: passes over ground defenders, only anti-air hits it
    attackDamage: 16,
    attackIntervalMs: 900,
    bounty: 28,
    flying: true,
  },
  {
    // Storm Coast's heavy flier — slow, tanky, hits hard. Like every flier it sails
    // OVER ground defenders (no melee/block); only an anti-air unit (skylance) can
    // shoot it down before it reaches the lighthouse (the lane mower is the last resort).
    id: 'stormray',
    name: 'Storm Ray',
    maxHp: 120,
    speed: 0.3,
    attackDamage: 22,
    attackIntervalMs: 1100,
    bounty: 42,
    flying: true,
  },
  {
    id: 'swarm',
    name: 'Swarm',
    maxHp: 22,
    speed: 0.5, // cols/sec — the fastest, frailest rusher (~18s); spawned in packs
    attackDamage: 8,
    attackIntervalMs: 700,
    bounty: 9,
  },
  {
    id: 'boss',
    name: 'Giant Crab',
    maxHp: 900,
    speed: 0.1, // cols/sec — the capstone wall-breaker (~90s to cross the 9-col board)
    attackDamage: 60,
    attackIntervalMs: 1400,
    bounty: 220,
    armor: 8, // shrugs off chip damage; the 1.5x display size is a VIEW concern (item 14)
    isBoss: true, // VIEW marker: shows the boss healthbar (core never branches on it)
  },
  // --- Rocky Cliffs (Map 4) — jumper + sprinter (reuse the scuttler silhouette) ---
  {
    // A pole-vaulter: leaps the FIRST blocking defender once, then marches/melees.
    id: 'vaulter',
    name: 'Vaulter',
    maxHp: 90,
    speed: 0.4,
    attackDamage: 18,
    attackIntervalMs: 1000,
    bounty: 38,
    jumpy: true,
  },
  {
    // The fastest rusher — pure speed, very frail. (Fast is 100% data: just speed.)
    id: 'sprinter',
    name: 'Sprinter',
    maxHp: 35,
    speed: 0.66,
    attackDamage: 10,
    attackIntervalMs: 700,
    bounty: 16,
  },
  // --- The Deep (Map 5) — the final boss (reuse the Giant Crab silhouette, bigger) ---
  {
    id: 'leviathan',
    name: 'Leviathan',
    maxHp: 1600,
    speed: 0.08, // glacial — the capstone wall that ends the campaign
    attackDamage: 90,
    attackIntervalMs: 1500,
    bounty: 400,
    armor: 14,
    isBoss: true,
  },
];
