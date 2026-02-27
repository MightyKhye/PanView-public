/**
 * Genus-level danger list for flagging notable/dangerous species.
 * Matched against taxon.name (scientific name) by splitting on the first space.
 * Expand this list as needed — species-level matches also work (full name match).
 */

export const DANGER_GENERA = new Set([
  // ── Venomous snakes ──────────────────────────────────────────
  'Crotalus',      // Rattlesnakes (many North American species)
  'Sistrurus',     // Massasauga & pygmy rattlesnakes
  'Agkistrodon',   // Copperheads & cottonmouths/water moccasins
  'Micrurus',      // Coral snakes (Americas)
  'Micruroides',   // Sonoran coral snake
  'Naja',          // Cobras
  'Dendroaspis',   // Mambas
  'Bitis',         // Puff adders, gaboon vipers
  'Vipera',        // European vipers
  'Bothrops',      // Fer-de-lance & lancehead vipers (Central/South America)
  'Lachesis',      // Bushmaster
  'Oxyuranus',     // Taipans (Australia)
  'Pseudonaja',    // Brown snakes (Australia)
  'Notechis',      // Tiger snakes (Australia)
  'Acanthophis',   // Death adders (Australia/PNG)
  'Hydrophis',     // Sea snakes
  'Trimeresurus',  // Asian bamboo/pit vipers
  'Daboia',        // Russell's viper (Asia)

  // ── Venomous spiders ─────────────────────────────────────────
  'Latrodectus',   // Black widows & redbacks (US: all regions)
  'Loxosceles',    // Brown recluse spiders (US: South/Midwest; 13 US species)
  'Cheiracanthium', // Yellow sac spiders (US: all states; most commonly biting spider in US)
  'Atrax',         // Sydney funnel-web spider (Australia)
  'Hadronyche',    // Tree/southern funnel-web spiders (Australia)
  'Phoneutria',    // Brazilian wandering spiders (South America)
  'Sicarius',      // Six-eyed sand spiders (South America/Africa)

  // ── Venomous scorpions ────────────────────────────────────────
  'Centruroides',  // Bark scorpions (US: AZ, NM, TX, CA) — only medically dangerous scorpion in continental US

  // ── Toxic/dangerous plants ────────────────────────────────────
  'Toxicodendron', // Poison ivy, poison oak, poison sumac
  'Conium',        // Poison hemlock
  'Cicuta',        // Water hemlock
  'Atropa',        // Deadly nightshade / belladonna
  'Datura',        // Jimsonweed / thornapple
  'Brugmansia',    // Angel's trumpets
  'Nerium',        // Oleander
  'Aconitum',      // Monkshood / wolfsbane
  'Heracleum',     // Giant hogweed (causes severe phototoxic burns)

  // ── Dangerous insects ─────────────────────────────────────────
  'Vespa',         // True hornets (aggressive large wasps)
  'Solenopsis',    // Fire ants (US: Southeast, spreading north)
  'Pogonomyrmex',  // Harvester ants (potent sting, US: South/Southwest)
  'Megalopyge',    // Puss caterpillars / asp caterpillars (US: SE) — most dangerous stinging caterpillar in US
  'Acharia',       // Saddleback caterpillar (US: East/Southeast) — severe contact venom
]);

/**
 * Human-readable danger label for each genus.
 */
export const DANGER_LABELS = {
  // Snakes
  Crotalus: 'Venomous Rattlesnake',
  Sistrurus: 'Venomous Rattlesnake',
  Agkistrodon: 'Venomous Pit Viper',
  Micrurus: 'Venomous Coral Snake',
  Micruroides: 'Venomous Coral Snake',
  Naja: 'Venomous Cobra',
  Dendroaspis: 'Venomous Mamba',
  Bitis: 'Venomous Viper',
  Vipera: 'Venomous Viper',
  Bothrops: 'Venomous Pit Viper',
  Lachesis: 'Venomous Bushmaster',
  Oxyuranus: 'Venomous Taipan',
  Pseudonaja: 'Venomous Brown Snake',
  Notechis: 'Venomous Tiger Snake',
  Acanthophis: 'Venomous Death Adder',
  Hydrophis: 'Venomous Sea Snake',
  Trimeresurus: 'Venomous Pit Viper',
  Daboia: "Venomous Russell's Viper",
  // Spiders
  Latrodectus: 'Venomous Black Widow',
  Loxosceles: 'Venomous Brown Recluse',
  Cheiracanthium: 'Venomous Yellow Sac Spider',
  Atrax: 'Venomous Funnel-Web Spider',
  Hadronyche: 'Venomous Funnel-Web Spider',
  Phoneutria: 'Venomous Wandering Spider',
  Sicarius: 'Venomous Sand Spider',
  // Scorpions
  Centruroides: 'Venomous Bark Scorpion',
  // Plants
  Toxicodendron: 'Toxic Plant — Contact Irritant',
  Conium: 'Toxic Plant — Poison Hemlock',
  Cicuta: 'Toxic Plant — Water Hemlock',
  Atropa: 'Toxic Plant — Deadly Nightshade',
  Datura: 'Toxic Plant — Jimsonweed',
  Brugmansia: "Toxic Plant — Angel's Trumpet",
  Nerium: 'Toxic Plant — Oleander',
  Aconitum: 'Toxic Plant — Wolfsbane',
  Heracleum: 'Toxic Plant — Causes Severe Burns',
  // Insects
  Vespa: 'Aggressive Hornet',
  Solenopsis: 'Stinging Fire Ant',
  Pogonomyrmex: 'Stinging Harvester Ant',
  Megalopyge: 'Stinging Puss Caterpillar',
  Acharia: 'Stinging Saddleback Caterpillar',
};

/**
 * Returns a danger label if the scientific name belongs to a flagged genus,
 * or null if the species is not in the danger list.
 *
 * @param {string|null|undefined} scientificName  e.g. "Crotalus atrox"
 * @returns {string|null}
 */
export function getDangerInfo(scientificName) {
  if (!scientificName) return null;
  const genus = scientificName.split(' ')[0];
  if (DANGER_GENERA.has(genus)) {
    return DANGER_LABELS[genus] ?? 'Potentially Dangerous Species';
  }
  return null;
}
