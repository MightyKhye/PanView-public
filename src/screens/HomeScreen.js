import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  StatusBar,
  Dimensions,
} from 'react-native';
// GH TouchableOpacity used only for section headers to avoid BottomSheet gesture conflict
import { TouchableOpacity as GHTouchableOpacity } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import Constants from 'expo-constants';
import MapboxGL from '@rnmapbox/maps';
import BottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet';

import { fetchNearbySpecies, fetchHistoricalSpecies } from '../api/inaturalist';
import { getDangerInfo } from '../constants/dangerList';
import { getInvasiveInfo } from '../constants/invasiveList';
import { getKnownPresenceSpecies } from '../constants/knownPresence';
import SpeciesCard from '../components/SpeciesCard';
import CameraModal from '../components/CameraModal';

// Set Mapbox public token (add mapboxPublicToken to app.json → expo.extra)
MapboxGL.setAccessToken(Constants.expoConfig?.extra?.mapboxPublicToken ?? '');

// ── Sort / build helpers ──────────────────────────────────────────────────────

// Sort observations newest-first by observed_on date string (YYYY-MM-DD)
function sortByRecency(observations) {
  return [...observations].sort((a, b) =>
    (b.observed_on ?? '').localeCompare(a.observed_on ?? '')
  );
}

// Sort alphabetically by preferred common name (scientific name as fallback)
function sortAlpha(observations) {
  return [...observations].sort((a, b) => {
    const nameA = (a.taxon?.preferred_common_name || a.taxon?.name || '').toLowerCase();
    const nameB = (b.taxon?.preferred_common_name || b.taxon?.name || '').toLowerCase();
    return nameA.localeCompare(nameB);
  });
}

// Flat alpha-sorted list — used for danger and invasive sections
function buildFlatItems(observations) {
  return sortAlpha(observations).map(obs => ({ type: 'obs', obs }));
}

// Alpha-sorted list with single-letter dividers for the general section.
// A letter divider is only shown if 3+ species share that first letter.
function buildAlphaItems(observations) {
  const sorted = sortAlpha(observations);
  const letterCounts = {};
  for (const obs of sorted) {
    const name = obs.taxon?.preferred_common_name || obs.taxon?.name || '';
    const letter = name[0]?.toUpperCase() || '#';
    letterCounts[letter] = (letterCounts[letter] || 0) + 1;
  }
  const items = [];
  let lastLetter = null;
  for (const obs of sorted) {
    const name = obs.taxon?.preferred_common_name || obs.taxon?.name || '';
    const letter = name[0]?.toUpperCase() || '#';
    if (letter !== lastLetter) {
      if ((letterCounts[letter] ?? 0) >= 3) {
        items.push({ type: 'divider', letter });
      }
      lastLetter = letter;
    }
    items.push({ type: 'obs', obs });
  }
  return items;
}

// ── Preview chip component (needs per-chip state for photo error) ─────────────

function PreviewChip({ obs, dotColor, onPress }) {
  const [photoError, setPhotoError] = useState(false);
  const url = obs.taxon?.default_photo?.square_url ?? null;
  const name = obs.taxon?.preferred_common_name || obs.taxon?.name || 'Unknown';
  return (
    <TouchableOpacity style={styles.previewChip} onPress={onPress} activeOpacity={0.8}>
      <View style={styles.previewChipThumbWrap}>
        {url && !photoError ? (
          <Image
            source={{ uri: url }}
            style={styles.previewChipPhoto}
            onError={() => setPhotoError(true)}
          />
        ) : (
          <View style={[styles.previewChipPhoto, { backgroundColor: '#1E2E1E' }]} />
        )}
        <View style={[styles.previewChipDot, { backgroundColor: dotColor }]} />
      </View>
      <Text style={styles.previewChipName} numberOfLines={2}>{name}</Text>
    </TouchableOpacity>
  );
}

// ── Filter options ────────────────────────────────────────────────────────────

const FILTERS = [
  { key: 'ALL',           label: 'ALL' },
  { key: 'RECENT',        label: 'RECENT' },
  { key: 'VENOMOUS',      label: 'VENOMOUS' },
  { key: 'INVASIVE',      label: 'INVASIVE' },
  { key: 'MOST_REPORTED', label: 'MOST REPORTED' },
];

// ─────────────────────────────────────────────────────────────────────────────

export default function HomeScreen({ route, navigation }) {
  // ── State ──────────────────────────────────────────────────────────────────

  const [coords, setCoords] = useState(null);
  const [locationError, setLocationError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dangerObs, setDangerObs] = useState([]);
  const [invasiveObs, setInvasiveObs] = useState([]);
  const [generalObs, setGeneralObs] = useState([]);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState('ALL');
  // Track which sections are manually toggled; danger/invasive default to collapsed
  const [collapsedSections, setCollapsedSections] = useState({});
  // Map marker callout
  const [selectedMarker, setSelectedMarker] = useState(null);
  // Track bottom sheet snap position for camera offset
  const [sheetIndex, setSheetIndex] = useState(0);

  // Map-specific state
  const [showSearchBtn, setShowSearchBtn] = useState(false);
  const [userHasPanned, setUserHasPanned] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [initialCenterSet, setInitialCenterSet] = useState(false);

  // ── Refs ───────────────────────────────────────────────────────────────────

  const mapRef = useRef(null);
  const cameraRef = useRef(null);
  const bottomSheetRef = useRef(null);

  // ── Bottom sheet ───────────────────────────────────────────────────────────

  const snapPoints = useMemo(() => ['12%', '50%', '100%'], []);
  const totalCount = dangerObs.length + invasiveObs.length + generalObs.length;
  const insets = useSafeAreaInsets();

  // ── Location ───────────────────────────────────────────────────────────────

  async function requestLocation() {
    setLocationError(null);
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      setLocationError(
        'Location permission denied. Enable it in Settings to see nearby species.'
      );
      return null;
    }
    try {
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      return pos.coords;
    } catch {
      setLocationError('Could not determine location. Check GPS settings.');
      return null;
    }
  }

  // ── Species fetch ──────────────────────────────────────────────────────────

  async function loadSpecies(currentCoords) {
    try {
      const { latitude, longitude } = currentCoords;

      const [recentResult, historicalResult] = await Promise.allSettled([
        fetchNearbySpecies(latitude, longitude),
        fetchHistoricalSpecies(latitude, longitude),
      ]);

      const recentObs = recentResult.status === 'fulfilled' ? recentResult.value : [];
      const allHistorical = historicalResult.status === 'fulfilled' ? historicalResult.value : [];

      // Tag historical-only obs; exclude taxa already in recent
      const recentTaxonIds = new Set(
        recentObs.map(obs => obs.taxon?.id).filter(Boolean)
      );
      const historicalObs = allHistorical
        .filter(obs => obs.taxon && !recentTaxonIds.has(obs.taxon.id))
        .map(obs => ({ ...obs, _isHistorical: true }));

      // Merge and sort newest-first
      const allObs = sortByRecency([...recentObs, ...historicalObs]);

      // Split by priority: danger → invasive → general
      const danger = [];
      const invasive = [];
      const general = [];
      for (const obs of allObs) {
        const dangerInfo = getDangerInfo(obs.taxon?.name);
        if (dangerInfo) {
          danger.push({ ...obs, _dangerInfo: dangerInfo });
          continue;
        }
        const invasiveInfo = getInvasiveInfo(obs.taxon?.name);
        if (invasiveInfo) {
          invasive.push({ ...obs, _invasiveInfo: invasiveInfo });
        } else {
          general.push(obs);
        }
      }

      // Inject known-presence species not already in any bucket (dedup by taxon name)
      const seenTaxonNames = new Set([
        ...danger.map(o => o.taxon?.name),
        ...invasive.map(o => o.taxon?.name),
        ...general.map(o => o.taxon?.name),
      ].filter(Boolean));

      for (const obs of getKnownPresenceSpecies(latitude, longitude)) {
        if (seenTaxonNames.has(obs.taxon?.name)) continue;
        if (obs._dangerInfo) {
          danger.push(obs);
        } else if (obs._invasiveInfo) {
          invasive.push(obs);
        } else {
          general.push(obs);
        }
      }

      setDangerObs(danger);
      setInvasiveObs(invasive);
      setGeneralObs(general);
    } catch (err) {
      console.warn('PanView: species fetch failed', err.message);
    }
  }

  // ── Init ───────────────────────────────────────────────────────────────────

  const initialize = useCallback(async () => {
    setLoading(true);
    const loc = await requestLocation();
    if (loc) {
      setCoords(loc);
      await loadSpecies(loc);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    initialize();
  }, []);

  // ── Route param: open camera immediately ───────────────────────────────────
  useEffect(() => {
    if (route?.params?.openCamera) {
      setCameraOpen(true);
    }
  }, []);

  // ── Route param: expand sheet to focused section after load ────────────────
  useEffect(() => {
    if (!loading) {
      const section = route?.params?.focusSection;
      if (section === 'danger') {
        bottomSheetRef.current?.snapToIndex(2);
      } else if (section === 'general') {
        bottomSheetRef.current?.snapToIndex(1);
      }
    }
  }, [loading]);

  // ── Center map when GPS first arrives ──────────────────────────────────────

  useEffect(() => {
    if (coords && !initialCenterSet) {
      cameraRef.current?.setCamera({
        centerCoordinate: [coords.longitude, coords.latitude],
        zoomLevel: 12,
        animationDuration: 800,
      });
      setInitialCenterSet(true);
    }
  }, [coords, initialCenterSet]);

  // ── Pull-to-refresh ────────────────────────────────────────────────────────

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    if (coords) {
      await loadSpecies(coords);
    } else {
      await initialize();
    }
    setRefreshing(false);
  }, [coords]);

  // ── Re-center map to GPS location ──────────────────────────────────────────

  function handleRecenter() {
    if (!coords) return;
    setUserHasPanned(false); // re-enable auto-adjust on next sheet snap
    const screenHeight = Dimensions.get('window').height;
    // If sheet is fully open the map is hidden — collapse to half first
    if (sheetIndex === 2) {
      bottomSheetRef.current?.snapToIndex(1);
      return;
    }
    const snapHeights = [screenHeight * 0.12, screenHeight * 0.50, screenHeight];
    const sheetHeight = snapHeights[sheetIndex] ?? snapHeights[0];
    cameraRef.current?.setCamera({
      centerCoordinate: [coords.longitude, coords.latitude],
      zoomLevel: 12,
      padding: { paddingBottom: sheetHeight * 0.5 },
      animationDuration: 600,
    });
  }

  // ── Search this area ───────────────────────────────────────────────────────

  async function handleSearchArea() {
    if (!mapRef.current) return;
    // getCenter() returns [longitude, latitude]
    const center = await mapRef.current.getCenter();
    setShowSearchBtn(false);
    setSearchLoading(true);
    await loadSpecies({ latitude: center[1], longitude: center[0] });
    setSearchLoading(false);
  }

  // ── Section data ───────────────────────────────────────────────────────────

  const filteredSections = useMemo(() => {
    if (activeFilter === 'VENOMOUS') {
      if (dangerObs.length === 0) return [];
      return [{ key: 'danger', title: `⚠️  Caution — ${dangerObs.length} Dangerous Species`, data: buildFlatItems(dangerObs), isDanger: true, isInvasive: false }];
    }

    if (activeFilter === 'INVASIVE') {
      if (invasiveObs.length === 0) return [];
      return [{ key: 'invasive', title: `🚨  Invasive Species Nearby (${invasiveObs.length})`, data: buildFlatItems(invasiveObs), isDanger: false, isInvasive: true }];
    }

    if (activeFilter === 'RECENT') {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - 30);
      const cutoffStr = cutoff.toISOString().slice(0, 10);
      const isRecent = obs => obs.observed_on && obs.observed_on >= cutoffStr && !obs._isHistorical && !obs._isKnownPresence;
      const rDanger   = dangerObs.filter(isRecent);
      const rInvasive = invasiveObs.filter(isRecent);
      const rGeneral  = generalObs.filter(isRecent);
      const secs = [];
      if (rDanger.length > 0)   secs.push({ key: 'danger',   title: `⚠️  Caution — ${rDanger.length} Dangerous Species`,   data: buildFlatItems(rDanger),    isDanger: true,  isInvasive: false });
      if (rInvasive.length > 0) secs.push({ key: 'invasive', title: `🚨  Invasive Species Nearby (${rInvasive.length})`,   data: buildFlatItems(rInvasive), isDanger: false, isInvasive: true  });
      if (rGeneral.length > 0)  secs.push({ key: 'general',  title: `  Nearby Species (${rGeneral.length})`, useLogoIcon: true, data: buildAlphaItems(rGeneral), isDanger: false, isInvasive: false });
      return secs;
    }

    if (activeFilter === 'MOST_REPORTED') {
      const all = [...dangerObs, ...invasiveObs, ...generalObs]
        .sort((a, b) => (b.taxon?.observations_count ?? 0) - (a.taxon?.observations_count ?? 0));
      if (all.length === 0) return [];
      return [{ key: 'most_reported', title: `Most Reported (${all.length})`, data: all.map(obs => ({ type: 'obs', obs })), isDanger: false, isInvasive: false }];
    }

    // ALL
    return [
      ...(dangerObs.length > 0   ? [{ key: 'danger',   title: `⚠️  Caution — ${dangerObs.length} Dangerous Species`,  data: buildFlatItems(dangerObs),   isDanger: true,  isInvasive: false }] : []),
      ...(invasiveObs.length > 0 ? [{ key: 'invasive', title: `🚨  Invasive Species Nearby (${invasiveObs.length})`, data: buildFlatItems(invasiveObs), isDanger: false, isInvasive: true  }] : []),
      { key: 'general', title: `  Nearby Species (${generalObs.length})`, useLogoIcon: true, data: buildAlphaItems(generalObs), isDanger: false, isInvasive: false },
    ];
  }, [activeFilter, dangerObs, invasiveObs, generalObs]);

  // ── Observation map markers ─────────────────────────────────────────────────
  // Build a GeoJSON FeatureCollection for the 100 most-recent iNat observations
  // that have precise (non-obscured) coordinates. Known-presence species skipped.

  const markerGeoJSON = useMemo(() => {
    const features = [];
    const candidates = [...dangerObs, ...invasiveObs, ...generalObs].filter(obs => {
      if (obs._isKnownPresence) return false;
      if (obs.obscured) return false;
      const hasCoords =
        (obs.geojson?.coordinates?.length >= 2) ||
        (obs.latitude != null && obs.longitude != null);
      return hasCoords;
    }).slice(0, 100);

    for (const obs of candidates) {
      let lng, lat;
      if (obs.geojson?.coordinates?.length >= 2) {
        [lng, lat] = obs.geojson.coordinates;
      } else {
        lat = parseFloat(obs.latitude);
        lng = parseFloat(obs.longitude);
      }
      if (!lng || !lat) continue;

      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [lng, lat] },
        properties: {
          id: String(obs.id),
          name: obs.taxon?.preferred_common_name || obs.taxon?.name || 'Unknown',
          date: obs.observed_on || '',
          color: obs._dangerInfo ? '#C62828' : obs._invasiveInfo ? '#E65100' : '#2E7D32',
        },
      });
    }
    return { type: 'FeatureCollection', features };
  }, [dangerObs, invasiveObs, generalObs]);

  // ── Section collapse helpers ────────────────────────────────────────────────

  function isSectionCollapsed(key, isDanger, isInvasive) {
    if (key in collapsedSections) return collapsedSections[key];
    // Danger and invasive start collapsed by default
    return isDanger || isInvasive;
  }

  function toggleSection(key) {
    setCollapsedSections(prev => ({ ...prev, [key]: !prev[key] }));
  }

  // ── Render helpers ─────────────────────────────────────────────────────────

  function renderSectionItems(section) {
    return section.data.map((item, idx) => {
      if (item.type === 'divider') {
        return (
          <View key={`divider-${item.letter}-${idx}`} style={styles.alphaDivider}>
            <Text style={styles.alphaDividerText}>{item.letter}</Text>
          </View>
        );
      }
      const obs = item.obs;
      return (
        <SpeciesCard
          key={String(obs.id ?? obs.taxon?.id ?? idx)}
          observation={obs}
          dangerInfo={obs._dangerInfo ?? null}
          invasiveInfo={obs._invasiveInfo ?? null}
        />
      );
    });
  }

  // ── Collapsed section preview strip ───────────────────────────────────────

  function renderPreviewStrip(section) {
    const obsItems = section.data.filter(item => item.type === 'obs');
    const dotColor = section.isDanger ? '#C62828' : '#E65100';

    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.previewChipRow}
      >
        {obsItems.map((item, i) => {
          const obs = item.obs;
          return (
            <PreviewChip
              key={String(obs.id ?? obs.taxon?.id ?? i)}
              obs={obs}
              dotColor={dotColor}
              onPress={() => navigation.navigate('SpeciesDetail', { observation: obs })}
            />
          );
        })}
      </ScrollView>
    );
  }

  // ── Bottom sheet handle ────────────────────────────────────────────────────

  function SheetHandle() {
    return (
      <View style={styles.sheetHandle}>
        <View style={styles.handleBar} />
        <View style={styles.handleRow}>
          <View style={styles.handleTitleRow}>
            <Image source={require('../../assets/logo_icon_clean.png')} style={styles.handleLogoIcon} resizeMode="contain" />
            <Text style={styles.handleTitle}>  Nearby Species</Text>
          </View>
          {loading ? (
            <ActivityIndicator size="small" color="#2E7D32" />
          ) : (
            <Text style={styles.handleCount}>{totalCount} found</Text>
          )}
        </View>
      </View>
    );
  }

  // ── JSX ────────────────────────────────────────────────────────────────────

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" translucent backgroundColor="transparent" />

      {/* ── Map (fills entire screen behind the sheet) ── */}
      <MapboxGL.MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        styleURL="mapbox://styles/mapbox/outdoors-v12"
        onPress={() => setSelectedMarker(null)}
        onCameraChanged={(state) => {
          if (state.gestures?.isGestureActive) {
            setShowSearchBtn(true);
            setUserHasPanned(true);
          }
        }}
        attributionEnabled={false}
        logoEnabled={false}
      >
        {/* Default US center; animates to GPS when available */}
        <MapboxGL.Camera
          ref={cameraRef}
          defaultSettings={{ centerCoordinate: [-98.5, 39.5], zoomLevel: 4 }}
        />
        {/* Pulsing GPS marker */}
        <MapboxGL.UserLocation visible animated />

        {/* ── Observation markers ── */}
        <MapboxGL.ShapeSource
          id="observations"
          shape={markerGeoJSON}
          onPress={e => {
            const f = e.features?.[0];
            if (f) {
              setSelectedMarker({
                coordinates: f.geometry.coordinates,
                name: f.properties.name,
                date: f.properties.date,
              });
            }
          }}
        >
          <MapboxGL.CircleLayer
            id="obs-circles"
            style={{
              circleRadius: 5,
              circleColor: ['get', 'color'],
              circleStrokeWidth: 1.5,
              circleStrokeColor: '#FFFFFF',
              circleOpacity: 0.9,
            }}
          />
        </MapboxGL.ShapeSource>

        {/* ── Tap callout ── */}
        {selectedMarker && (
          <MapboxGL.MarkerView coordinate={selectedMarker.coordinates}>
            <TouchableOpacity
              style={styles.markerCallout}
              onPress={() => setSelectedMarker(null)}
              activeOpacity={0.9}
            >
              <Text style={styles.markerCalloutName} numberOfLines={2}>
                {selectedMarker.name}
              </Text>
              {selectedMarker.date ? (
                <Text style={styles.markerCalloutDate}>{selectedMarker.date}</Text>
              ) : null}
              <Text style={styles.markerCalloutDismiss}>tap to close</Text>
            </TouchableOpacity>
          </MapboxGL.MarkerView>
        )}
      </MapboxGL.MapView>

      {/* ── Back to Landing button (top-left) ── */}
      <View style={[styles.backHomeBtnWrap, { top: insets.top + 12 }]} pointerEvents="box-none">
        <TouchableOpacity
          style={styles.mapBtn}
          onPress={() => navigation.navigate('Landing')}
          activeOpacity={0.85}
        >
          <Text style={styles.mapBtnText}>‹  Home</Text>
        </TouchableOpacity>
      </View>

      {/* ── Re-center button (bottom-right, above camera FAB) ── */}
      <View style={styles.recenterWrap} pointerEvents="box-none">
        <TouchableOpacity
          style={[styles.mapIconBtn, !coords && styles.mapIconBtnDisabled]}
          onPress={handleRecenter}
          activeOpacity={0.85}
          disabled={!coords}
        >
          <View style={styles.crosshair}>
            <View style={styles.crosshairRing} />
            <View style={styles.crosshairH} />
            <View style={styles.crosshairV} />
          </View>
        </TouchableOpacity>
      </View>

      {/* ── Search this area button ── */}
      {showSearchBtn && (
        <View style={styles.searchBtnWrap} pointerEvents="box-none">
          <TouchableOpacity
            style={styles.searchBtn}
            onPress={handleSearchArea}
            activeOpacity={0.85}
          >
            {searchLoading ? (
              <ActivityIndicator size="small" color="#2E7D32" />
            ) : (
              <Text style={styles.searchBtnText}>🔍  Search this area</Text>
            )}
          </TouchableOpacity>
        </View>
      )}

      {/* ── Camera FAB (sits above the peeked sheet) ── */}
      <View style={styles.fabWrap} pointerEvents="box-none">
        <TouchableOpacity
          style={styles.fab}
          onPress={() => setCameraOpen(true)}
          activeOpacity={0.85}
        >
          <Text style={styles.fabLabel}>📷</Text>
        </TouchableOpacity>
      </View>

      {/* ── Species list bottom sheet ── */}
      <BottomSheet
        ref={bottomSheetRef}
        index={0}
        snapPoints={snapPoints}
        handleComponent={SheetHandle}
        enablePanDownToClose={false}
        backgroundStyle={styles.sheetBg}
        onChange={(index) => {
          setSheetIndex(index);
          if (!coords || userHasPanned || index === 2) return;
          const screenHeight = Dimensions.get('window').height;
          const snapHeights = [screenHeight * 0.12, screenHeight * 0.50, screenHeight];
          const sheetHeight = snapHeights[index] ?? snapHeights[0];
          cameraRef.current?.setCamera({
            centerCoordinate: [coords.longitude, coords.latitude],
            padding: { paddingBottom: sheetHeight * 0.5 },
            animationDuration: 400,
          });
        }}
      >
        {/* ── Filter bar ── */}
        <View style={styles.filterBar}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterBarContent}
          >
            {FILTERS.map(f => (
              <TouchableOpacity
                key={f.key}
                style={[styles.filterPill, activeFilter === f.key && styles.filterPillActive]}
                onPress={() => setActiveFilter(f.key)}
                activeOpacity={0.75}
              >
                <Text style={[styles.filterPillText, activeFilter === f.key && styles.filterPillTextActive]}>
                  {f.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        <BottomSheetScrollView
          contentContainerStyle={styles.sheetContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor="#2E7D32"
            />
          }
        >
          {/* Location error */}
          {locationError ? (
            <View style={styles.locationErrBox}>
              <Text style={styles.locationErrText}>⚠  {locationError}</Text>
            </View>
          ) : null}

          {/* Loading indicator (first load only) */}
          {loading ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="large" color="#2E7D32" />
              <Text style={styles.loadingText}>Finding species near you…</Text>
            </View>
          ) : (
            <>
              {filteredSections.map(section => {
                const collapsed = isSectionCollapsed(section.key, section.isDanger, section.isInvasive);
                return (
                  <View key={section.key}>
                    <GHTouchableOpacity
                      style={[
                        styles.sectionHeader,
                        section.isDanger && styles.dangerSection,
                        section.isInvasive && styles.invasiveSection,
                      ]}
                      onPress={() => toggleSection(section.key)}
                      activeOpacity={0.7}
                    >
                      <Text style={[
                        styles.sectionChevron,
                        section.isDanger && styles.dangerSectionTitle,
                        section.isInvasive && styles.invasiveSectionTitle,
                      ]}>
                        {collapsed ? '▶' : '▼'}
                      </Text>
                      {section.useLogoIcon ? (
                        <View style={styles.sectionTitleRow}>
                          <Image source={require('../../assets/logo_icon_clean.png')} style={styles.sectionLogoIcon} resizeMode="contain" />
                          <Text style={styles.sectionTitle}>{section.title}</Text>
                        </View>
                      ) : (
                        <Text style={[
                          styles.sectionTitle,
                          section.isDanger && styles.dangerSectionTitle,
                          section.isInvasive && styles.invasiveSectionTitle,
                        ]}>
                          {section.title}
                        </Text>
                      )}
                    </GHTouchableOpacity>
                    {collapsed && (section.isDanger || section.isInvasive) && renderPreviewStrip(section)}
                    {!collapsed && renderSectionItems(section)}
                  </View>
                );
              })}

              {(activeFilter === 'ALL' ? totalCount === 0 : filteredSections.length === 0) && !locationError && (
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyText}>
                    {activeFilter === 'ALL' ? 'No species found nearby.' : `No ${FILTERS.find(f => f.key === activeFilter)?.label.toLowerCase()} species found.`}
                  </Text>
                  <Text style={styles.emptyHint}>
                    {activeFilter === 'ALL'
                      ? 'Pan the map, then tap "Search this area".'
                      : 'None found in the current area.'}
                  </Text>
                </View>
              )}
            </>
          )}
        </BottomSheetScrollView>
      </BottomSheet>

      <CameraModal
        visible={cameraOpen}
        onClose={() => setCameraOpen(false)}
        userLocation={coords}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  // ── Map overlay buttons ───────────────────────────────────────────────────
  backHomeBtnWrap: {
    position: 'absolute',
    left: 16,
    zIndex: 20,
  },
  mapBtn: {
    backgroundColor: '#1B5E20',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 6,
  },
  mapBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#F9A825',
    letterSpacing: 0.2,
  },
  recenterWrap: {
    position: 'absolute',
    bottom: 188, // above camera FAB: 120 bottom + 56 height + 12 gap
    right: 22,
    zIndex: 20,
  },
  mapIconBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#1B5E20',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 6,
  },
  mapIconBtnDisabled: { opacity: 0.45 },
  crosshair: { width: 22, height: 22, justifyContent: 'center', alignItems: 'center' },
  crosshairRing: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: '#F9A825',
  },
  crosshairH: {
    position: 'absolute',
    width: 22,
    height: 2,
    backgroundColor: '#F9A825',
    borderRadius: 1,
  },
  crosshairV: {
    position: 'absolute',
    width: 2,
    height: 22,
    backgroundColor: '#F9A825',
    borderRadius: 1,
  },

  // ── Search this area button ───────────────────────────────────────────────
  searchBtnWrap: {
    position: 'absolute',
    top: 56,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 20,
  },
  searchBtn: {
    backgroundColor: '#fff',
    borderRadius: 22,
    paddingHorizontal: 20,
    paddingVertical: 10,
    minWidth: 56,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 6,
    elevation: 6,
  },
  searchBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2E7D32',
    letterSpacing: 0.2,
  },

  // ── Camera FAB ────────────────────────────────────────────────────────────
  fabWrap: {
    position: 'absolute',
    bottom: 120, // sits above the peeked bottom sheet
    right: 22,
    zIndex: 20,
  },
  fab: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#2E7D32',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 8,
  },
  fabLabel: { fontSize: 24 },

  // ── Bottom sheet ──────────────────────────────────────────────────────────
  sheetBg: {
    backgroundColor: '#111A11',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 12,
  },
  sheetHandle: {
    paddingTop: 10,
    paddingBottom: 6,
    backgroundColor: '#111A11',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
  },
  handleBar: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignSelf: 'center',
    marginBottom: 8,
  },
  handleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 4,
  },
  handleTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1B5E20',
  },
  handleCount: {
    fontSize: 13,
    color: '#777',
  },
  sheetContent: { paddingBottom: 40 },

  // ── Sheet content ─────────────────────────────────────────────────────────
  locationErrBox: {
    margin: 16,
    padding: 14,
    backgroundColor: '#FFF3CD',
    borderRadius: 10,
  },
  locationErrText: {
    fontSize: 13,
    color: '#7D6608',
    lineHeight: 20,
  },
  loadingBox: { paddingTop: 40, alignItems: 'center' },
  loadingText: { marginTop: 14, fontSize: 15, color: '#666' },

  sectionHeader: {
    backgroundColor: '#162616',
    paddingHorizontal: 16,
    paddingVertical: 9,
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  sectionChevron: {
    fontSize: 9,
    color: '#555',
    marginRight: 8,
    width: 10,
  },
  dangerSection: { backgroundColor: '#162616' },
  invasiveSection: { backgroundColor: '#162616' },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#555',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  dangerSectionTitle: { color: '#C62828' },
  invasiveSectionTitle: { color: '#E65100' },

  emptyBox: { paddingTop: 40, alignItems: 'center', paddingHorizontal: 32 },
  emptyText: { fontSize: 16, color: '#666', fontWeight: '500', textAlign: 'center' },
  emptyHint: { fontSize: 13, color: '#ABABAB', marginTop: 6, textAlign: 'center' },

  // ── Logo icon — handle bar & section headers ───────────────────────────────
  handleTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  handleLogoIcon: {
    width: 18,
    height: 18,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sectionLogoIcon: {
    width: 14,
    height: 14,
    marginRight: 4,
  },

  // ── Collapsed section preview chips ──────────────────────────────────────
  previewChipRow: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 8,
  },
  previewChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    height: 52,
    minWidth: 100,
    overflow: 'hidden',
  },
  previewChipThumbWrap: {
    width: 52,
    height: 52,
    position: 'relative',
  },
  previewChipPhoto: {
    width: 52,
    height: 52,
  },
  previewChipDot: {
    position: 'absolute',
    top: 5,
    left: 5,
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  previewChipName: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
    paddingLeft: 8,
    paddingRight: 10,
    flex: 1,
  },

  // ── Alpha dividers (Nearby section) ──────────────────────────────────────
  alphaDivider: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 2,
  },
  alphaDividerText: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(249,168,37,0.65)',
    letterSpacing: 0.5,
  },

  // ── Filter bar ────────────────────────────────────────────────────────────
  filterBar: {
    backgroundColor: '#1B5E20',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.07)',
  },
  filterBarContent: {
    paddingHorizontal: 14,
    gap: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  filterPill: {
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderWidth: 1.5,
    borderColor: '#F9A825',
    backgroundColor: 'transparent',
  },
  filterPillActive: {
    backgroundColor: '#F9A825',
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#F9A825',
    letterSpacing: 0.4,
  },
  filterPillTextActive: {
    color: '#1B5E20',
  },

  // ── Map marker callout ────────────────────────────────────────────────────
  markerCallout: {
    backgroundColor: '#1B5E20',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    maxWidth: 180,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 8,
    borderWidth: 1,
    borderColor: 'rgba(249,168,37,0.4)',
    marginBottom: 4,
  },
  markerCalloutName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
    lineHeight: 18,
  },
  markerCalloutDate: {
    fontSize: 11,
    color: '#A8C5A0',
    marginTop: 2,
  },
  markerCalloutDismiss: {
    fontSize: 10,
    color: 'rgba(249,168,37,0.6)',
    marginTop: 4,
    textAlign: 'right',
  },
});
