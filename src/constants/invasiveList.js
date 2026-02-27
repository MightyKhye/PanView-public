/**
 * Genus-level invasive species list for the continental US.
 * Matched against taxon.name (scientific name) by splitting on the first space.
 *
 * Each entry has:
 *   label      – short display label shown as the INVASIVE badge text
 *   action     – guidance shown in orange on the species card
 *   reportable – show a "Report Sighting" badge when true
 */

export const INVASIVE_GENERA = new Set([
  // ── Insects ──────────────────────────────────────────────────────────────
  'Lycorma',          // Spotted lanternfly — rapid spreader, major agricultural threat
  'Agrilus',          // Emerald ash borer — has killed billions of ash trees
  'Anoplophora',      // Asian longhorned beetle — threatens hardwood forests
  'Lymantria',        // Sponge moth (formerly gypsy moth) — defoliates millions of acres
  'Popillia',         // Japanese beetle — widespread turf and garden pest
  'Halyomorpha',      // Brown marmorated stink bug — major agricultural pest

  // ── Reptiles ─────────────────────────────────────────────────────────────
  'Python',           // Burmese python — devastated Everglades small mammal populations

  // ── Amphibians ───────────────────────────────────────────────────────────
  'Rhinella',         // Cane toad — toxic to pets and wildlife; spreading in FL, TX, HI

  // ── Mammals ──────────────────────────────────────────────────────────────
  'Sus',              // Feral hog — >$2.5B agricultural damage/year; 35+ US states
  'Myocastor',        // Nutria — destroys coastal wetland vegetation

  // ── Fish ─────────────────────────────────────────────────────────────────
  'Hypophthalmichthys', // Bighead & silver carp — outcompete native fish, threaten Great Lakes
  'Mylopharyngodon',    // Black carp — threatens native mollusks
  'Ctenopharyngodon',   // Grass carp — disrupts aquatic vegetation; widespread
  'Pterois',            // Lionfish — decimating reef fish populations in Atlantic/Gulf

  // ── Plants ───────────────────────────────────────────────────────────────
  'Reynoutria',       // Japanese knotweed — extremely hard to eradicate; damages foundations
  'Pueraria',         // Kudzu — "the vine that ate the South"; smothers native vegetation
  'Ailanthus',        // Tree of heaven — host plant for spotted lanternfly; allelopathic
  'Lythrum',          // Purple loosestrife — dominates wetlands, eliminates native plants
  'Alliaria',         // Garlic mustard — disrupts mycorrhizal fungi; shades out natives
  'Eichhornia',       // Water hyacinth — clogs waterways; depletes oxygen

  // ── Aquatic invertebrates ─────────────────────────────────────────────────
  'Dreissena',        // Zebra/quagga mussels — devastate native mussels; foul infrastructure
]);

/**
 * Invasive species info keyed by genus.
 */
export const INVASIVE_INFO = {
  // Insects
  Lycorma: {
    label: 'Invasive Spotted Lanternfly',
    action: 'Destroy egg masses; report sighting to your state agriculture department.',
    reportable: true,
  },
  Agrilus: {
    label: 'Invasive Emerald Ash Borer',
    action: 'Report to your state agriculture or forestry department.',
    reportable: true,
  },
  Anoplophora: {
    label: 'Invasive Asian Longhorned Beetle',
    action: 'Report immediately — threatens hardwood trees statewide.',
    reportable: true,
  },
  Lymantria: {
    label: 'Invasive Sponge Moth',
    action: 'Report to your state department of agriculture.',
    reportable: true,
  },
  Popillia: {
    label: 'Invasive Japanese Beetle',
    action: 'Use approved traps; contact your county extension office.',
    reportable: false,
  },
  Halyomorpha: {
    label: 'Invasive Stink Bug',
    action: 'Seal building entry points; report large outdoor infestations.',
    reportable: false,
  },
  // Reptiles
  Python: {
    label: 'Invasive Burmese Python',
    action: 'Do not approach — report sighting to Florida FWC immediately.',
    reportable: true,
  },
  // Amphibians
  Rhinella: {
    label: 'Invasive Cane Toad',
    action: 'Do not touch — skin toxin is dangerous to pets; report sighting.',
    reportable: true,
  },
  // Mammals
  Sus: {
    label: 'Invasive Feral Hog',
    action: 'Do not approach — report to your state wildlife agency.',
    reportable: true,
  },
  Myocastor: {
    label: 'Invasive Nutria',
    action: 'Report to your state wildlife or coastal management agency.',
    reportable: true,
  },
  // Fish
  Hypophthalmichthys: {
    label: 'Invasive Asian Carp',
    action: 'Report to your state fisheries department; do not release.',
    reportable: true,
  },
  Mylopharyngodon: {
    label: 'Invasive Black Carp',
    action: 'Report to your state fisheries department immediately.',
    reportable: true,
  },
  Ctenopharyngodon: {
    label: 'Invasive Grass Carp',
    action: 'Report unusual concentrations to state fisheries.',
    reportable: true,
  },
  Pterois: {
    label: 'Invasive Lionfish',
    action: 'Report sighting; local removal derbies welcome harvesting.',
    reportable: true,
  },
  // Plants
  Reynoutria: {
    label: 'Invasive Japanese Knotweed',
    action: 'Do not mow or dig — fragments spread it; report large stands.',
    reportable: true,
  },
  Pueraria: {
    label: 'Invasive Kudzu',
    action: 'Report large infestations to your county extension office.',
    reportable: true,
  },
  Ailanthus: {
    label: 'Invasive Tree of Heaven',
    action: 'Cut and treat stumps immediately; do not compost.',
    reportable: false,
  },
  Lythrum: {
    label: 'Invasive Purple Loosestrife',
    action: 'Remove before seed set; report wetland infestations.',
    reportable: true,
  },
  Alliaria: {
    label: 'Invasive Garlic Mustard',
    action: 'Pull before seed set and bag for trash (do not compost).',
    reportable: false,
  },
  Eichhornia: {
    label: 'Invasive Water Hyacinth',
    action: 'Report to your state water management authority.',
    reportable: true,
  },
  // Aquatic invertebrates
  Dreissena: {
    label: 'Invasive Dreissenid Mussel',
    action: 'Clean, drain, and dry boats; report to state fisheries.',
    reportable: true,
  },
};

/**
 * Returns invasive info { label, action, reportable } if the scientific name
 * belongs to a flagged genus, or null if not invasive.
 *
 * @param {string|null|undefined} scientificName  e.g. "Lycorma delicatula"
 * @returns {{ label: string, action: string, reportable: boolean }|null}
 */
export function getInvasiveInfo(scientificName) {
  if (!scientificName) return null;
  const genus = scientificName.split(' ')[0];
  return INVASIVE_INFO[genus] ?? null;
}
