import React, { useState, useEffect } from 'react';
import { View, Text, Image, StyleSheet, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { fetchTaxonByName } from '../api/inaturalist';

/**
 * A single row card for a species observation.
 * Pass dangerInfo (string) to render it in danger style.
 * Pass invasiveInfo ({ label, action, reportable }) to render in invasive style.
 */
export default function SpeciesCard({ observation, dangerInfo, invasiveInfo, isHistorical = false, onPress }) {
  const navigation = useNavigation();
  const taxon = observation.taxon;
  const commonName = taxon?.preferred_common_name || taxon?.name || 'Unknown Species';
  const sciName = taxon?.name ?? '';

  // Initial photo URL from iNaturalist data (present for real obs, null for known-presence)
  const initialPhotoUrl =
    taxon?.default_photo?.medium_url ??
    observation.photos?.[0]?.url?.replace('square', 'medium') ??
    null;

  const [resolvedPhotoUrl, setResolvedPhotoUrl] = useState(initialPhotoUrl);
  const [photoError, setPhotoError] = useState(false);

  // For known-presence species, fetch the photo by scientific name (cached)
  const obsKey = String(observation.id ?? taxon?.name ?? '');
  useEffect(() => {
    setPhotoError(false);
    setResolvedPhotoUrl(initialPhotoUrl);

    if (!initialPhotoUrl && observation._isKnownPresence && taxon?.name) {
      let active = true;
      fetchTaxonByName(taxon.name).then(result => {
        if (!active) return;
        const url =
          result?.default_photo?.medium_url ??
          result?.default_photo?.square_url ??
          null;
        if (url) setResolvedPhotoUrl(url);
      });
      return () => { active = false; };
    }
  }, [obsKey]);

  const displayPhotoUrl = photoError ? null : resolvedPhotoUrl;

  const lastSeen = observation.observed_on ?? null;
  const placeGuess = observation.place_guess ?? null;
  // Fix 5: isHistorical is no longer used for visual muting — kept for meta label only
  const isKnownPresence = observation._isKnownPresence ?? false;
  const metaParts = isKnownPresence
    ? [`Known range — ${observation._knownRegion ?? 'this region'}`]
    : [
        lastSeen ? `Last seen: ${lastSeen}` : null,
        placeGuess,
        'iNaturalist',
      ].filter(Boolean);

  // Placeholder background colour matching the card's accent
  const placeholderBg = dangerInfo
    ? '#FFEBEE'
    : invasiveInfo
    ? '#FBE9E7'
    : isHistorical
    ? '#EBEBEB'
    : '#F0F0F0';

  return (
    <TouchableOpacity
      style={[
        styles.card,
        dangerInfo ? styles.dangerCard : null,
        invasiveInfo && !dangerInfo ? styles.invasiveCard : null,
        isHistorical ? styles.historicalCard : null,
      ]}
      onPress={onPress ?? (() => navigation.navigate('SpeciesDetail', { observation }))}
      activeOpacity={0.8}
    >
      {/* ── Thumbnail ── */}
      <View style={[styles.photoWrap, { backgroundColor: placeholderBg }]}>
        {displayPhotoUrl ? (
          <Image
            source={{ uri: displayPhotoUrl }}
            style={styles.photo}
            onError={() => setPhotoError(true)}
          />
        ) : (
          <Text style={styles.noPhotoText}>—</Text>
        )}
      </View>

      {/* ── Info ── */}
      <View style={styles.info}>
        <Text style={styles.common} numberOfLines={1}>
          {commonName}
        </Text>
        <Text style={styles.sci} numberOfLines={1}>
          {sciName}
        </Text>
        <Text style={styles.meta} numberOfLines={2}>
          {metaParts.join('  ·  ')}
        </Text>

        {invasiveInfo ? (
          <Text style={styles.action} numberOfLines={2}>
            {invasiveInfo.action}
          </Text>
        ) : null}

        <View style={styles.badgeRow}>
          {dangerInfo ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>⚠  {dangerInfo}</Text>
            </View>
          ) : null}
          {invasiveInfo ? (
            <View style={styles.invasiveBadge}>
              <Text style={styles.invasiveBadgeText}>🚨  {invasiveInfo.label}</Text>
            </View>
          ) : null}
          {invasiveInfo?.reportable ? (
            <View style={styles.reportBadge}>
              <Text style={styles.reportBadgeText}>📋  Report Sighting</Text>
            </View>
          ) : null}
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    backgroundColor: '#1C2E1C',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#2A422A',
    marginHorizontal: 14,
    marginVertical: 5,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.07,
    shadowRadius: 4,
    elevation: 2,
  },
  dangerCard: {
    borderLeftWidth: 4,
    borderLeftColor: '#C62828',
    backgroundColor: '#1C2E1C',
  },
  invasiveCard: {
    borderLeftWidth: 4,
    borderLeftColor: '#E65100',
    backgroundColor: '#1C2E1C',
  },
  historicalCard: {
    backgroundColor: '#1C2E1C',
  },

  // ── Thumbnail ──────────────────────────────────────────────────────────────
  photoWrap: {
    width: 48,
    height: 48,
    borderRadius: 4,
    overflow: 'hidden',
    margin: 12,
    alignSelf: 'center',
    justifyContent: 'center',
    alignItems: 'center',
  },
  photo: {
    width: 48,
    height: 48,
  },
  noPhotoText: {
    fontSize: 16,
    color: '#BDBDBD',
  },

  // ── Info ───────────────────────────────────────────────────────────────────
  info: {
    flex: 1,
    paddingVertical: 10,
    paddingRight: 10,
    justifyContent: 'center',
  },
  common: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  sci: {
    fontSize: 12,
    color: '#A8C5A0',
    fontStyle: 'italic',
    marginTop: 2,
  },
  action: {
    fontSize: 11,
    color: '#E65100',
    marginTop: 4,
    fontStyle: 'italic',
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 5,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFEBEE',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: {
    fontSize: 11,
    color: '#C62828',
    fontWeight: '600',
  },
  invasiveBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#FBE9E7',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  invasiveBadgeText: {
    fontSize: 11,
    color: '#E65100',
    fontWeight: '600',
  },
  reportBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFF3E0',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  reportBadgeText: {
    fontSize: 11,
    color: '#F57C00',
    fontWeight: '600',
  },
  meta: {
    fontSize: 11,
    color: '#7A9E7A',
    marginTop: 3,
  },
});
