import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Linking,
  StyleSheet,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRoute, useNavigation } from '@react-navigation/native';
import { fetchSpeciesContent } from '../api/supabase';
import { fetchTaxonInfo, fetchTaxonByName } from '../api/inaturalist';
import { WebView } from 'react-native-webview';

const LOGO = require('../../assets/logo_icon_clean.png');

// ── iNaturalist heatmap HTML for range map WebView ───────────────────────────
function buildRangeMapHtml(taxonId) {
  return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"><\/script>
  <style>
    body { margin: 0; background: #152515; }
    #map { width: 100%; height: 200px; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    var map = L.map('map', {
      center: [38, -96],
      zoom: 3,
      zoomControl: false,
      attributionControl: false
    });
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}.png').addTo(map);
    L.tileLayer('https://api.inaturalist.org/v1/colored_heatmap/{z}/{x}/{y}.png?taxon_id=${taxonId}', {
      opacity: 0.7
    }).addTo(map);
  <\/script>
</body>
</html>`;
}

// ── Strip HTML tags and decode common entities ────────────────────────────────
function stripHtml(html) {
  if (!html) return null;
  const plain = html
    .replace(/<[^>]*>/g, ' ')     // tags → space so words don't run together
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return plain || null;
}

// ─────────────────────────────────────────────────────────────────────────────

export default function SpeciesDetailScreen() {
  const route = useRoute();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { observation } = route.params;

  const taxon = observation.taxon ?? {};
  const scientificName = taxon.name ?? '';
  const commonName = taxon.preferred_common_name ?? scientificName;
  const taxonId = taxon.id ?? null;

  // Already-computed local-list flags (set by HomeScreen categorisation)
  const localDangerInfo = observation._dangerInfo ?? null;
  const localInvasiveInfo = observation._invasiveInfo ?? null;

  const [content, setContent] = useState(null);
  const [fallbackDescription, setFallbackDescription] = useState(null);
  const [descriptionSource, setDescriptionSource] = useState(null); // 'wikipedia' | null
  const [fetchedPhotoUrl, setFetchedPhotoUrl] = useState(null);
  const [heroError, setHeroError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [taxonomyInfo, setTaxonomyInfo] = useState(null); // { order, family }
  const [resolvedTaxonId, setResolvedTaxonId] = useState(null); // taxon ID resolved for known-presence species
  const [mapLoading, setMapLoading] = useState(true);
  const [mapFailed, setMapFailed] = useState(false);
  const mapTimeoutRef = useRef(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setHeroError(false);

      // 1. Try Supabase first
      const supabaseContent = await fetchSpeciesContent(scientificName);
      if (cancelled) return;
      setContent(supabaseContent);

      const needsDescription = !supabaseContent?.description?.trim();
      // Known-presence species have no default_photo and no obs photos
      const hasOwnPhoto = !!(
        supabaseContent?.photo_url ||
        taxon.default_photo?.large_url ||
        taxon.default_photo?.medium_url ||
        observation.photos?.[0]
      );
      const needsPhoto = !hasOwnPhoto;

      // 2. Fetch from iNaturalist when needed
      let descriptionFound = !needsDescription; // already satisfied by Supabase
      let fetchedId = null;
      if (needsDescription || needsPhoto) {
        // iNat species: use taxonId; known-presence (taxonId null): look up by name
        const taxonResult = taxonId
          ? await fetchTaxonInfo(taxonId)
          : await fetchTaxonByName(scientificName);

        if (!cancelled && taxonResult) {
          fetchedId = taxonResult.id ?? null;
          if (needsDescription) {
            const fallback =
              taxonResult.wikipedia_summary?.trim() ||
              taxonResult.description?.trim() ||
              null;
            if (fallback) {
              setFallbackDescription(fallback);
              setDescriptionSource('wikipedia');
              descriptionFound = true;
            }
          }
          if (needsPhoto) {
            setFetchedPhotoUrl(
              taxonResult.default_photo?.large_url ??
              taxonResult.default_photo?.medium_url ??
              null
            );
          }
          // Extract order / family from ancestors array
          const ancestors = taxonResult.ancestors ?? [];
          const orderName  = ancestors.find(a => a.rank === 'order')?.name ?? null;
          const familyName = ancestors.find(a => a.rank === 'family')?.name ?? null;
          if (orderName || familyName) setTaxonomyInfo({ order: orderName, family: familyName });
        }
      }

      // If taxon ID is still unknown (known-presence species skipped the iNat block),
      // do a targeted name lookup so the range map can render.
      if (!cancelled && !taxonId && !fetchedId && scientificName) {
        const lookupResult = await fetchTaxonByName(scientificName);
        if (!cancelled && lookupResult?.id) fetchedId = lookupResult.id;
      }
      if (!cancelled && fetchedId) setResolvedTaxonId(fetchedId);

      // 3. Wikipedia REST API — last resort if iNaturalist had no summary
      if (!cancelled && needsDescription && !descriptionFound) {
        try {
          const wikiName = scientificName.replace(/ /g, '_');
          const wikiRes = await fetch(
            `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wikiName)}`
          );
          if (!cancelled && wikiRes.ok) {
            const wikiData = await wikiRes.json();
            const wikiExtract = wikiData.extract?.trim() || null;
            if (wikiExtract) {
              setFallbackDescription(wikiExtract);
              setDescriptionSource('wikipedia');
            }
          }
        } catch {}
      }

      if (!cancelled) setLoading(false);
    }

    load();
    return () => { cancelled = true; };
  }, [scientificName, taxonId]);

  // ── Range map: start 10s timeout when an effective taxon ID becomes available ──
  const effectiveTaxonId = resolvedTaxonId ?? taxonId;
  useEffect(() => {
    if (!effectiveTaxonId) return;
    setMapLoading(true);
    setMapFailed(false);
    mapTimeoutRef.current = setTimeout(() => {
      setMapLoading(false);
      setMapFailed(true);
    }, 10000);
    return () => {
      if (mapTimeoutRef.current) clearTimeout(mapTimeoutRef.current);
    };
  }, [effectiveTaxonId]);

  // Photo priority: Supabase photo_url → iNat default_photo → obs photos → fetched by name
  const heroPhotoUrl = heroError ? null : (
    content?.photo_url ??
    taxon.default_photo?.large_url ??
    taxon.default_photo?.medium_url ??
    observation.photos?.[0]?.url?.replace('square', 'large') ??
    fetchedPhotoUrl ??
    null
  );

  // Strip HTML from whatever source the description came from
  const rawDescription = content?.description ?? fallbackDescription ?? null;
  const description = stripHtml(rawDescription);
  // Show attribution only when using iNat fallback (not Supabase, not missing)
  const showAttribution = !content?.description && !!description && descriptionSource === 'wikipedia';
  const whatToDo = content?.what_to_do ?? null;

  const isDangerous = content?.is_dangerous ?? !!localDangerInfo;
  const dangerLabel =
    content?.danger_label ??
    (typeof localDangerInfo === 'string' ? localDangerInfo : null) ??
    'Dangerous';

  const isInvasive = content?.is_invasive ?? !!localInvasiveInfo;
  const invasiveLabel = content?.invasive_label ?? localInvasiveInfo?.label ?? 'Invasive';
  const invasiveReportable =
    content?.invasive_reportable ?? localInvasiveInfo?.reportable ?? false;

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar barStyle="light-content" backgroundColor="#1B5E20" />

      {/* ── Header ── */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 24 }}
          activeOpacity={0.7}
        >
          <Text style={styles.backArrow}>‹</Text>
          <Text style={styles.backLabel}>Back</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>

        {/* ── Hero: full-width image with name overlay ── */}
        <View style={styles.heroWrap}>
          {heroPhotoUrl ? (
            <Image
              source={{ uri: heroPhotoUrl }}
              style={StyleSheet.absoluteFill}
              resizeMode="cover"
              onError={() => setHeroError(true)}
            />
          ) : (
            <View style={[StyleSheet.absoluteFill, styles.heroPlaceholder]}>
              <Image source={LOGO} style={styles.heroPlaceholderLogo} resizeMode="contain" />
            </View>
          )}

          {/* Dark gradient overlay with species names */}
          <View style={styles.heroOverlay}>
            <Text style={styles.heroCommonName} numberOfLines={2}>{commonName}</Text>
            <Text style={styles.heroSciName} numberOfLines={1}>{scientificName}</Text>
            {taxonomyInfo ? (
              <Text style={styles.heroTaxonomy} numberOfLines={1}>
                {[taxonomyInfo.order, taxonomyInfo.family].filter(Boolean).join('  ·  ')}
              </Text>
            ) : null}
          </View>
        </View>

        {/* ── Danger / invasive badges ── */}
        {(isDangerous || isInvasive) ? (
          <View style={styles.badgeBlock}>
            {isDangerous ? (
              <View style={[styles.badge, styles.dangerBadge]}>
                <Text style={styles.dangerBadgeText}>⚠  {dangerLabel}</Text>
              </View>
            ) : null}
            {isInvasive ? (
              <View style={[styles.badge, styles.invasiveBadge]}>
                <Text style={styles.invasiveBadgeText}>🚨  {invasiveLabel}</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* ── Last seen / known range metadata ── */}
        {observation._isKnownPresence ? (
          <Text style={styles.metaLine}>
            Known range — {observation._knownRegion ?? 'this region'}
          </Text>
        ) : (observation.observed_on || observation.place_guess) ? (
          <Text style={styles.metaLine}>
            {[
              observation.observed_on ? `Last seen: ${observation.observed_on}` : null,
              observation.place_guess,
            ].filter(Boolean).join('  ·  ')}
          </Text>
        ) : null}

        <View style={styles.divider} />

        {/* ── Description + What to do + Report ── */}
        {loading ? (
          <ActivityIndicator color="#F9A825" size="large" style={styles.spinner} />
        ) : (
          <>
            {description ? (
              <>
                <Text style={styles.description}>{description}</Text>
                {showAttribution ? (
                  <Text style={styles.descriptionSource}>Source: Wikipedia via iNaturalist</Text>
                ) : null}
              </>
            ) : (
              <Text style={styles.descriptionEmpty}>
                No description available for this species yet.
              </Text>
            )}

            {/* ── Range & Distribution map ── */}
            <Text style={styles.rangeHeader}>Range & Distribution</Text>
            {effectiveTaxonId && !mapFailed ? (
              <View style={styles.rangeMapContainer}>
                <WebView
                  source={{ html: buildRangeMapHtml(effectiveTaxonId) }}
                  style={styles.rangeMap}
                  scrollEnabled={false}
                  originWhitelist={['*']}
                  onLoadEnd={() => {
                    setMapLoading(false);
                    if (mapTimeoutRef.current) clearTimeout(mapTimeoutRef.current);
                  }}
                />
                {mapLoading && (
                  <View style={styles.rangeMapLoading}>
                    <ActivityIndicator size="small" color="rgba(255,255,255,0.5)" />
                  </View>
                )}
              </View>
            ) : (
              <View style={styles.rangeMapPlaceholder}>
                <Text style={styles.rangeMapUnavailable}>
                  Range map unavailable for this species
                </Text>
              </View>
            )}
            <Text style={styles.rangeAttribution}>Observations via iNaturalist</Text>

            {whatToDo ? (
              <View style={[
                styles.whatToDoBox,
                isDangerous && styles.whatToDoDanger,
                isInvasive && !isDangerous && styles.whatToDoInvasive,
              ]}>
                <Text style={[
                  styles.whatToDoLabel,
                  isDangerous && styles.whatToDoLabelDanger,
                  isInvasive && !isDangerous && styles.whatToDoLabelInvasive,
                ]}>
                  What to do
                </Text>
                <Text style={styles.whatToDoText}>{whatToDo}</Text>
              </View>
            ) : null}

            {invasiveReportable ? (
              <TouchableOpacity
                style={styles.reportBtn}
                onPress={() => Linking.openURL('https://www.eddmaps.org')}
                activeOpacity={0.8}
              >
                <Text style={styles.reportBtnText}>📋  Report Sighting</Text>
              </TouchableOpacity>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#1B5E20',
  },

  // ── Header ───────────────────────────────────────────────────────────────
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  backBtn: { flexDirection: 'row', alignItems: 'center' },
  backArrow: {
    fontSize: 34,
    color: '#F9A825',
    fontWeight: '300',
    lineHeight: 38,
    marginRight: 2,
  },
  backLabel: {
    fontSize: 17,
    color: '#F9A825',
    fontWeight: '600',
  },

  // ── Scroll ───────────────────────────────────────────────────────────────
  scroll: { flex: 1, backgroundColor: '#152515' },
  content: { paddingBottom: 56 },

  // ── Hero ─────────────────────────────────────────────────────────────────
  heroWrap: {
    width: '100%',
    height: 220,
    backgroundColor: '#2E7D32',
    overflow: 'hidden',
  },
  heroPlaceholder: {
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#2E7D32',
  },
  heroPlaceholderLogo: { width: 100, height: 100, opacity: 0.35 },
  // Simulated dark gradient: semi-transparent overlay at the bottom
  heroOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.58)',
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: 14,
  },
  heroCommonName: {
    fontSize: 26,
    fontWeight: '800',
    color: '#FFFFFF',
    lineHeight: 32,
  },
  heroSciName: {
    fontSize: 14,
    fontStyle: 'italic',
    color: 'rgba(255,255,255,0.7)',
    marginTop: 3,
  },
  heroTaxonomy: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.45)',
    marginTop: 5,
    letterSpacing: 0.3,
  },
  metaLine: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.45)',
    fontStyle: 'italic',
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 2,
  },

  // ── Badges ───────────────────────────────────────────────────────────────
  badgeBlock: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 22,
    paddingTop: 16,
    paddingBottom: 8,
  },
  badge: { borderRadius: 6, paddingHorizontal: 10, paddingVertical: 5 },
  dangerBadge: { backgroundColor: '#C62828' },
  dangerBadgeText: { fontSize: 13, color: '#fff', fontWeight: '700' },
  invasiveBadge: { backgroundColor: '#E65100' },
  invasiveBadgeText: { fontSize: 13, color: '#fff', fontWeight: '700' },

  divider: {
    height: 1,
    backgroundColor: 'rgba(249,168,37,0.20)',
    marginHorizontal: 22,
    marginTop: 8,
    marginBottom: 4,
  },

  // ── Content ──────────────────────────────────────────────────────────────
  spinner: { marginTop: 56 },

  description: {
    fontSize: 15,
    lineHeight: 25,
    color: 'rgba(255,255,255,0.88)',
    paddingHorizontal: 22,
    paddingTop: 18,
  },

  rangeHeader: {
    fontSize: 13,
    fontWeight: '700',
    color: '#F9A825',
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  rangeMapContainer: {
    height: 200,
    marginHorizontal: 16,
    marginTop: 8,
    borderRadius: 10,
    overflow: 'hidden',
  },
  rangeMap: {
    flex: 1,
  },
  rangeMapLoading: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(21,37,21,0.75)',
  },
  rangeMapPlaceholder: {
    height: 200,
    marginHorizontal: 16,
    marginTop: 8,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.05)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  rangeMapUnavailable: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.35)',
    fontStyle: 'italic',
  },
  rangeAttribution: {
    fontSize: 10,
    color: 'rgba(255,255,255,0.25)',
    paddingHorizontal: 22,
    paddingTop: 6,
    paddingBottom: 2,
  },

  whatToDoBox: {
    margin: 20,
    marginTop: 24,
    padding: 18,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    borderLeftWidth: 4,
    borderLeftColor: '#F9A825',
  },
  whatToDoDanger: { borderLeftColor: '#FF5252' },
  whatToDoInvasive: { borderLeftColor: '#FF7043' },
  whatToDoLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#F9A825',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  whatToDoLabelDanger: { color: '#FF5252' },
  whatToDoLabelInvasive: { color: '#FF7043' },
  whatToDoText: { fontSize: 15, lineHeight: 24, color: 'rgba(255,255,255,0.9)' },

  reportBtn: {
    marginHorizontal: 20,
    marginTop: 8,
    backgroundColor: '#F9A825',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 6,
  },
  reportBtnText: { fontSize: 16, fontWeight: '700', color: '#1B5E20' },

  descriptionSource: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.38)',
    paddingHorizontal: 22,
    paddingTop: 8,
    fontStyle: 'italic',
  },
  descriptionEmpty: {
    fontSize: 15,
    lineHeight: 24,
    color: 'rgba(255,255,255,0.4)',
    paddingHorizontal: 22,
    paddingTop: 18,
    fontStyle: 'italic',
  },
});
