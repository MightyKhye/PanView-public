import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  Modal,
  ActivityIndicator,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import * as Location from 'expo-location';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fetchNearbySpecies } from '../api/inaturalist';
import { getDangerInfo } from '../constants/dangerList';
import { getInvasiveInfo } from '../constants/invasiveList';
import SpeciesCard from '../components/SpeciesCard';

const INAT_BASE = 'https://api.inaturalist.org/v1';

export default function NearbyScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [coords, setCoords] = useState(null);
  const [locationLabel, setLocationLabel] = useState('Locating…');
  const [recentObs, setRecentObs] = useState([]);
  const [commonItems, setCommonItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('recent');
  const [modalVisible, setModalVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const searchTimerRef = useRef(null);

  useEffect(() => {
    initLocation();
  }, []);

  async function initLocation() {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setLocationLabel('Permission denied');
        setLoading(false);
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const { latitude, longitude } = pos.coords;
      setCoords({ latitude, longitude });
      const [place] = await Location.reverseGeocodeAsync({ latitude, longitude });
      setLocationLabel(place?.city || place?.subregion || place?.region || 'Nearby');
      await loadSpecies(latitude, longitude);
    } catch {
      setLocationLabel('Location unavailable');
      setLoading(false);
    }
  }

  async function loadSpecies(lat, lng) {
    setLoading(true);
    try {
      const [recent, common] = await Promise.all([
        fetchNearbySpecies(lat, lng),
        fetchCommonSpecies(lat, lng),
      ]);
      setRecentObs(recent);
      setCommonItems(common);
    } catch {
      // empty state handles it
    } finally {
      setLoading(false);
    }
  }

  async function fetchCommonSpecies(lat, lng) {
    const qs = [
      `lat=${lat}`, `lng=${lng}`, `radius=25`,
      `quality_grade=research`, `has[]=photos`, `per_page=50`,
    ].join('&');
    try {
      const res = await fetch(`${INAT_BASE}/observations/species_counts?${qs}`);
      if (!res.ok) return [];
      const data = await res.json();
      return (data.results ?? []).map(r => ({
        id: r.taxon.id,
        taxon: r.taxon,
        _count: r.count,
        _isKnownPresence: false,
      }));
    } catch {
      return [];
    }
  }

  // Debounced Nominatim search
  useEffect(() => {
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    searchTimerRef.current = setTimeout(() => runNominatimSearch(searchQuery.trim()), 500);
    return () => clearTimeout(searchTimerRef.current);
  }, [searchQuery]);

  async function runNominatimSearch(q) {
    setSearching(true);
    try {
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=5&countrycodes=us`;
      const res = await fetch(url, { headers: { 'Accept-Language': 'en' } });
      setSearchResults(await res.json());
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  }

  function pickResult(result) {
    const lat = parseFloat(result.lat);
    const lng = parseFloat(result.lon);
    const label = result.display_name.split(',')[0];
    setCoords({ latitude: lat, longitude: lng });
    setLocationLabel(label);
    closeModal();
    loadSpecies(lat, lng);
  }

  async function pickMyLocation() {
    closeModal();
    setLocationLabel('Locating…');
    try {
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { latitude, longitude } = pos.coords;
      setCoords({ latitude, longitude });
      const [place] = await Location.reverseGeocodeAsync({ latitude, longitude });
      setLocationLabel(place?.city || place?.subregion || place?.region || 'Nearby');
      await loadSpecies(latitude, longitude);
    } catch {
      setLocationLabel('Location unavailable');
    }
  }

  function closeModal() {
    setModalVisible(false);
    setSearchQuery('');
    setSearchResults([]);
  }

  const displayItems = tab === 'recent' ? recentObs : commonItems;

  function renderItem({ item }) {
    const sciName = item.taxon?.name ?? '';
    const dangerInfo = getDangerInfo(sciName);
    const invasiveInfo = getInvasiveInfo(sciName);
    return (
      <SpeciesCard
        observation={item}
        dangerInfo={dangerInfo}
        invasiveInfo={invasiveInfo}
        onPress={() => navigation.navigate('SpeciesDetail', { observation: item })}
      />
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="light-content" backgroundColor="#0A2410" />

      {/* ── Header ── */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Text style={styles.backIcon}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Nearby</Text>
        <TouchableOpacity
          style={styles.locationPill}
          onPress={() => setModalVisible(true)}
          activeOpacity={0.75}
        >
          <Text style={styles.locationPillText} numberOfLines={1}>📍 {locationLabel}</Text>
        </TouchableOpacity>
      </View>

      {/* ── Tabs ── */}
      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[styles.tab, tab === 'recent' && styles.tabActive]}
          onPress={() => setTab('recent')}
        >
          <Text style={[styles.tabText, tab === 'recent' && styles.tabTextActive]}>RECENT</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, tab === 'common' && styles.tabActive]}
          onPress={() => setTab('common')}
        >
          <Text style={[styles.tabText, tab === 'common' && styles.tabTextActive]}>MOST COMMON</Text>
        </TouchableOpacity>
      </View>

      {/* ── Count indicator ── */}
      {!loading && displayItems.length > 0 && (
        <Text style={styles.countLabel}>
          <Text style={styles.countNumber}>{displayItems.length}</Text>
          {' species found'}
        </Text>
      )}

      {/* ── List ── */}
      {loading ? (
        <ActivityIndicator style={styles.spinner} color="#F9A825" size="large" />
      ) : (
        <FlatList
          data={displayItems}
          keyExtractor={(item, i) => String(item.id ?? item.taxon?.id ?? i)}
          renderItem={renderItem}
          contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + 16 }]}
          ListEmptyComponent={
            <Text style={styles.emptyText}>No species found in this area.</Text>
          }
        />
      )}

      {/* ── Location modal ── */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={closeModal}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <View style={[styles.modalSheet, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Choose Location</Text>
              <TouchableOpacity onPress={closeModal} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Text style={styles.modalCloseText}>✕</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={styles.myLocBtn} onPress={pickMyLocation} activeOpacity={0.8}>
              <Text style={styles.myLocBtnText}>⊕  Use My Location</Text>
            </TouchableOpacity>

            <View style={styles.searchRow}>
              <TextInput
                style={styles.searchInput}
                placeholder="Search city or place…"
                placeholderTextColor="#5A7A5A"
                value={searchQuery}
                onChangeText={setSearchQuery}
                autoFocus
                returnKeyType="search"
              />
              {searching && (
                <ActivityIndicator style={{ marginLeft: 8 }} color="#F9A825" size="small" />
              )}
            </View>

            {searchResults.length > 0 && (
              <View style={styles.resultsList}>
                {searchResults.map((r, i) => (
                  <TouchableOpacity
                    key={String(r.place_id ?? i)}
                    style={[styles.resultItem, i > 0 && styles.resultItemBorder]}
                    onPress={() => pickResult(r)}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.resultText} numberOfLines={2}>{r.display_name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A2410',
  },

  // ── Header ────────────────────────────────────────────────────────────────
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1F3D1F',
  },
  backBtn: {
    width: 36,
    alignItems: 'flex-start',
  },
  backIcon: {
    fontSize: 30,
    color: '#F9A825',
    lineHeight: 34,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  locationPill: {
    maxWidth: 130,
    backgroundColor: 'rgba(249,168,37,0.12)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(249,168,37,0.4)',
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  locationPillText: {
    fontSize: 12,
    color: '#F9A825',
    fontWeight: '600',
  },

  // ── Tabs ──────────────────────────────────────────────────────────────────
  tabRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#1F3D1F',
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
  },
  tabActive: {
    borderBottomWidth: 2,
    borderBottomColor: '#F9A825',
  },
  tabText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#6A9A6A',
    letterSpacing: 0.8,
  },
  tabTextActive: {
    color: '#F9A825',
  },

  // ── Count ─────────────────────────────────────────────────────────────────
  countLabel: {
    fontSize: 13,
    color: '#8AB88A',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 2,
  },
  countNumber: {
    color: '#F9A825',
    fontWeight: '700',
  },

  // ── List ──────────────────────────────────────────────────────────────────
  spinner: {
    marginTop: 60,
  },
  listContent: {
    paddingTop: 8,
  },
  emptyText: {
    textAlign: 'center',
    marginTop: 60,
    color: '#6A8F6A',
    fontSize: 15,
  },

  // ── Modal ─────────────────────────────────────────────────────────────────
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  modalSheet: {
    backgroundColor: '#0F2A0F',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 20,
    paddingHorizontal: 16,
    maxHeight: '75%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  modalCloseText: {
    fontSize: 16,
    color: '#8AB88A',
  },
  myLocBtn: {
    backgroundColor: 'rgba(249,168,37,0.12)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(249,168,37,0.35)',
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 14,
  },
  myLocBtnText: {
    color: '#F9A825',
    fontSize: 15,
    fontWeight: '600',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1C3A1C',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#2E4E2E',
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 11,
    fontSize: 15,
    color: '#FFFFFF',
  },
  resultsList: {
    backgroundColor: '#1C3A1C',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#2E4E2E',
    overflow: 'hidden',
  },
  resultItem: {
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  resultItemBorder: {
    borderTopWidth: 1,
    borderTopColor: '#2E4E2E',
  },
  resultText: {
    fontSize: 14,
    color: '#DDEEDD',
  },
});
