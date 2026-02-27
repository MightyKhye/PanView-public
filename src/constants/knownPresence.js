/**
 * Known species presence by region.
 *
 * Loads from region JSON databases (src/constants/regionData/*.json).
 * Returns synthetic observation objects shaped like iNaturalist observations
 * so SpeciesCard / HomeScreen routing handles them without special-casing.
 *
 *   isDangerous: true  →  _dangerInfo set   →  routed to Caution section
 *   isInvasive:  true  →  _invasiveInfo set  →  routed to Invasive section
 *   neither            →  routed to Nearby Species section
 */

import MISSOURI from './regionData/missouri.json';

// ── Category → iNaturalist iconic_taxon_name ──────────────────────────────────

const ICONIC_TAXON = {
  mammal:    'Mammalia',
  bird:      'Aves',
  reptile:   'Reptilia',
  amphibian: 'Amphibia',
  fish:      'Actinopterygii',
};

// Insect subcategories that belong in the Arachnida group
const ARACHNID_SUBCATS = new Set(['spider', 'scorpion', 'mite', 'tick']);

function iconicTaxon(category, subcategory) {
  if (category === 'insect') {
    return ARACHNID_SUBCATS.has(subcategory) ? 'Arachnida' : 'Insecta';
  }
  return ICONIC_TAXON[category] ?? 'Animalia';
}

// ── Region bounding-box check ─────────────────────────────────────────────────

function inBounds({ minLat, maxLat, minLng, maxLng }, lat, lng) {
  return lat >= minLat && lat <= maxLat && lng >= minLng && lng <= maxLng;
}

// ── Build a synthetic observation from one JSON species entry ─────────────────

function toObservation(entry, regionName) {
  const obs = {
    id: `kp_${regionName.toLowerCase()}_${entry.scientificName.toLowerCase().replace(/\s+/g, '_')}`,
    taxon: {
      id: null,
      name: entry.scientificName,
      preferred_common_name: entry.commonName,
      iconic_taxon_name: iconicTaxon(entry.category, entry.subcategory),
      default_photo: null,
    },
    observed_on: null,
    place_guess: null,
    _isKnownPresence: true,
    _knownRegion: regionName,
  };

  if (entry.isDangerous) {
    obs._dangerInfo = entry.dangerLabel ?? 'Dangerous Species';
  } else if (entry.isInvasive) {
    obs._invasiveInfo = {
      label:      entry.invasiveLabel    ?? 'Invasive Species',
      action:     entry.invasiveAction   ?? `Report sightings to the ${regionName} Department of Conservation.`,
      reportable: entry.invasiveReportable ?? true,
    };
  }

  return obs;
}

// ── Region databases (add new JSON imports here as regions expand) ────────────

const REGION_DATABASES = [
  { data: MISSOURI, name: 'Missouri' },
];

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Returns synthetic observation objects for all species known to be present
 * in the region at the given coordinates.
 *
 * Each object already carries _dangerInfo / _invasiveInfo / neither so the
 * caller (HomeScreen.loadSpecies) can route directly into the correct bucket
 * after deduplicating against real iNaturalist observations.
 *
 * @param {number} lat
 * @param {number} lng
 * @returns {Array}
 */
export function getKnownPresenceSpecies(lat, lng) {
  const results = [];
  for (const { data, name } of REGION_DATABASES) {
    if (!inBounds(data.boundingBox, lat, lng)) continue;
    for (const entry of data.species) {
      results.push(toObservation(entry, name));
    }
  }
  return results;
}
