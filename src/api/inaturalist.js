const BASE = 'https://api.inaturalist.org/v1';

/**
 * Fetch research-grade observations near a coordinate, deduplicated by taxon.
 * Returns an array of observation objects (each with a .taxon property).
 */
export async function fetchNearbySpecies(latitude, longitude, radiusKm = 25) {
  // Build query manually to avoid URLSearchParams encoding issues with array params
  const query = [
    `lat=${latitude}`,
    `lng=${longitude}`,
    `radius=${radiusKm}`,
    `per_page=100`,
    `order=desc`,
    `order_by=observed_on`,
    `quality_grade=research`,
    `has[]=taxon`,
    `has[]=photos`,
  ].join('&');

  const res = await fetch(`${BASE}/observations?${query}`);
  if (!res.ok) throw new Error(`iNaturalist API error ${res.status}`);
  const data = await res.json();

  // Deduplicate: keep one observation per unique taxon ID
  const seen = new Set();
  const unique = [];
  for (const obs of data.results ?? []) {
    if (obs.taxon && !seen.has(obs.taxon.id)) {
      seen.add(obs.taxon.id);
      unique.push(obs);
    }
  }
  return unique;
}

/**
 * Submit an image to the iNaturalist computer vision API.
 * Returns an array of scored taxon suggestions (highest score first).
 *
 * Requires an iNaturalist API token for production use.
 * Get yours at: https://www.inaturalist.org/users/api_token
 */
export async function identifyImage(imageUri, apiToken) {
  const formData = new FormData();
  formData.append('image', {
    uri: imageUri,
    type: 'image/jpeg',
    name: 'photo.jpg',
  });

  const headers = {};
  if (apiToken) {
    headers['Authorization'] = `Bearer ${apiToken}`;
  }

  // Do NOT set Content-Type manually — React Native will add the multipart boundary
  const res = await fetch(`${BASE}/computervision/score_image`, {
    method: 'POST',
    headers,
    body: formData,
  });

  if (!res.ok) throw new Error(`Vision API error ${res.status}`);
  const data = await res.json();
  return data.results ?? [];
}

/**
 * Check whether a taxon has been observed near the given location.
 * Returns true if at least one research-grade observation exists within the radius.
 */
export async function checkLocalObservation(taxonId, latitude, longitude, radiusKm = 25) {
  const query = [
    `taxon_id=${taxonId}`,
    `lat=${latitude}`,
    `lng=${longitude}`,
    `radius=${radiusKm}`,
    `per_page=1`,
    `quality_grade=research`,
  ].join('&');

  const res = await fetch(`${BASE}/observations?${query}`);
  if (!res.ok) return false;
  const data = await res.json();
  return (data.total_results ?? 0) > 0;
}

/**
 * Fetch research-grade observations near a coordinate that have NO observations
 * in the last 6 months — i.e. historically present but not recently active.
 * Returns an array of observation objects deduplicated by taxon.
 *
 * Pass the caller's recentTaxonIds Set to exclude species already shown in
 * the recent sections.
 */
export async function fetchHistoricalSpecies(latitude, longitude, radiusKm = 25) {
  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
  const d2 = sixMonthsAgo.toISOString().split('T')[0]; // YYYY-MM-DD

  const query = [
    `lat=${latitude}`,
    `lng=${longitude}`,
    `radius=${radiusKm}`,
    `per_page=100`,
    `order=desc`,
    `order_by=observed_on`,
    `quality_grade=research`,
    `has[]=taxon`,
    `has[]=photos`,
    `d2=${d2}`,
  ].join('&');

  const res = await fetch(`${BASE}/observations?${query}`);
  if (!res.ok) throw new Error(`iNaturalist API error ${res.status}`);
  const data = await res.json();

  // Deduplicate by taxon ID
  const seen = new Set();
  const unique = [];
  for (const obs of data.results ?? []) {
    if (obs.taxon && !seen.has(obs.taxon.id)) {
      seen.add(obs.taxon.id);
      unique.push(obs);
    }
  }
  return unique;
}

/**
 * Fetch full taxon details including wikipedia_summary and description.
 * Passing fields=all ensures the API returns every available field,
 * including wikipedia_summary, description, and wikipedia_url.
 */
export async function fetchTaxonInfo(taxonId) {
  const res = await fetch(`${BASE}/taxa/${taxonId}?fields=all`);
  if (!res.ok) return null;
  const data = await res.json();
  return data.results?.[0] ?? null;
}

// ── Taxon-by-name cache ───────────────────────────────────────────────────────
// Module-level so it survives re-renders and component remounts.
// Each unique scientific name is fetched at most once per app session.
const taxonByNameCache = new Map();

/**
 * Look up a taxon by scientific name (e.g. for known-presence species that
 * have no iNaturalist taxon ID). Results are cached in memory.
 */
export async function fetchTaxonByName(scientificName) {
  if (taxonByNameCache.has(scientificName)) {
    return taxonByNameCache.get(scientificName);
  }
  try {
    const res = await fetch(
      `${BASE}/taxa?q=${encodeURIComponent(scientificName)}&per_page=1&fields=all`
    );
    const result = res.ok ? (await res.json()).results?.[0] ?? null : null;
    taxonByNameCache.set(scientificName, result);
    return result;
  } catch {
    taxonByNameCache.set(scientificName, null);
    return null;
  }
}
