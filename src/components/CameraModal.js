import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  ScrollView,
  ActivityIndicator,
  Alert,
  SafeAreaView,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import Constants from 'expo-constants';

import { identifyImage, checkLocalObservation, fetchTaxonInfo } from '../api/inaturalist';
import { getDangerInfo } from '../constants/dangerList';

export default function CameraModal({ visible, onClose, userLocation }) {
  const [loading, setLoading] = useState(false);
  const [capturedUri, setCapturedUri] = useState(null);
  const [result, setResult] = useState(null);

  const apiToken = Constants.expoConfig?.extra?.iNaturalistApiToken ?? '';

  // ── Capture & identify ────────────────────────────────────────────────────

  async function handleTakePhoto() {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Required', 'Please allow camera access in Settings.');
      return;
    }

    const picked = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });

    if (picked.canceled) return;

    const uri = picked.assets[0].uri;
    setCapturedUri(uri);
    setResult(null);
    await runIdentification(uri);
  }

  async function handleRetake() {
    setCapturedUri(null);
    setResult(null);
    await handleTakePhoto();
  }

  async function runIdentification(uri) {
    setLoading(true);
    try {
      const suggestions = await identifyImage(uri, apiToken);

      if (!suggestions.length) {
        setResult({ error: 'Could not identify the species. Try a clearer, closer photo.' });
        return;
      }

      const top = suggestions[0];
      const taxon = top.taxon;
      const taxonId = taxon?.id;

      // Parallel: fetch taxon details + check local observations
      const [taxonDetail, foundLocally] = await Promise.all([
        taxonId ? fetchTaxonInfo(taxonId) : Promise.resolve(null),
        taxonId && userLocation
          ? checkLocalObservation(taxonId, userLocation.latitude, userLocation.longitude)
          : Promise.resolve(false),
      ]);

      const confidence = Math.round(
        ((top.combined_score ?? top.vision_score ?? 0) * 100)
      );

      setResult({
        commonName: taxon?.preferred_common_name ?? taxon?.name ?? 'Unknown',
        scientificName: taxon?.name ?? '',
        confidence,
        photoUrl: taxon?.default_photo?.medium_url,
        description: taxonDetail?.wikipedia_summary ?? null,
        foundLocally,
        dangerInfo: getDangerInfo(taxon?.name),
      });
    } catch (err) {
      const msg = err.message ?? '';
      if (msg.includes('401') || msg.includes('403')) {
        setResult({
          error:
            'Species ID requires an iNaturalist API token.\n\n' +
            'Get yours at inaturalist.org/users/api_token, then add it to app.json → expo.extra.iNaturalistApiToken.',
        });
      } else {
        setResult({ error: `Identification failed: ${msg}` });
      }
    } finally {
      setLoading(false);
    }
  }

  // ── Close & reset ──────────────────────────────────────────────────────────

  function handleClose() {
    setCapturedUri(null);
    setResult(null);
    setLoading(false);
    onClose();
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={handleClose}>
      <SafeAreaView style={styles.safe}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>Identify Species</Text>
          <TouchableOpacity onPress={handleClose} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
            <Text style={styles.closeText}>✕</Text>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {/* Pre-capture prompt */}
          {!capturedUri && !loading && (
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>🔍</Text>
              <Text style={styles.emptyText}>
                Point your camera at a plant, animal, insect, or fungi. PanView will identify it using iNaturalist's computer vision.
              </Text>
            </View>
          )}

          {/* Preview of captured photo */}
          {capturedUri ? (
            <Image source={{ uri: capturedUri }} style={styles.preview} resizeMode="cover" />
          ) : null}

          {/* Loading */}
          {loading ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="large" color="#2E7D32" />
              <Text style={styles.loadingText}>Identifying species…</Text>
            </View>
          ) : null}

          {/* Error */}
          {result?.error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{result.error}</Text>
            </View>
          ) : null}

          {/* Result */}
          {result && !result.error ? (
            <View style={styles.resultCard}>
              {result.dangerInfo ? (
                <View style={styles.dangerBanner}>
                  <Text style={styles.dangerBannerText}>⚠  {result.dangerInfo}</Text>
                </View>
              ) : null}

              <Text style={styles.resultCommon}>{result.commonName}</Text>
              <Text style={styles.resultSci}>{result.scientificName}</Text>

              {result.confidence > 0 ? (
                <Text style={styles.confidence}>Confidence: {result.confidence}%</Text>
              ) : null}

              <View style={[styles.localBadge, result.foundLocally ? styles.localYes : styles.localNo]}>
                <Text style={styles.localText}>
                  {result.foundLocally
                    ? '📍  Observed near your location'
                    : '📍  No local observations on record'}
                </Text>
              </View>

              {result.photoUrl ? (
                <Image
                  source={{ uri: result.photoUrl }}
                  style={styles.taxonPhoto}
                  resizeMode="cover"
                />
              ) : null}

              {result.description ? (
                <Text style={styles.description} numberOfLines={8}>
                  {result.description}
                </Text>
              ) : null}
            </View>
          ) : null}
        </ScrollView>

        {/* Footer action button */}
        <View style={styles.footer}>
          {capturedUri ? (
            <TouchableOpacity style={styles.btn} onPress={handleRetake} disabled={loading}>
              <Text style={styles.btnText}>Retake Photo</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.btn} onPress={handleTakePhoto} disabled={loading}>
              <Text style={styles.btnText}>📷  Take Photo</Text>
            </TouchableOpacity>
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F7F7F7' },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#E8E8E8',
  },
  title: { fontSize: 17, fontWeight: '700', color: '#1A1A1A' },
  closeText: { fontSize: 18, color: '#888' },

  body: { padding: 18, flexGrow: 1 },

  emptyState: { alignItems: 'center', paddingVertical: 60, paddingHorizontal: 24 },
  emptyIcon: { fontSize: 56, marginBottom: 18 },
  emptyText: { fontSize: 15, color: '#666', textAlign: 'center', lineHeight: 24 },

  preview: {
    width: '100%',
    height: 260,
    borderRadius: 12,
    marginBottom: 18,
  },

  loadingBox: { alignItems: 'center', paddingVertical: 36 },
  loadingText: { marginTop: 12, fontSize: 14, color: '#666' },

  errorBox: {
    backgroundColor: '#FFEBEE',
    borderRadius: 10,
    padding: 16,
    marginTop: 4,
  },
  errorText: { fontSize: 14, color: '#B71C1C', lineHeight: 22 },

  resultCard: { marginTop: 6 },

  dangerBanner: {
    backgroundColor: '#C62828',
    borderRadius: 8,
    padding: 10,
    marginBottom: 14,
  },
  dangerBannerText: { color: '#fff', fontWeight: '700', fontSize: 14 },

  resultCommon: { fontSize: 22, fontWeight: '800', color: '#111' },
  resultSci: { fontSize: 14, fontStyle: 'italic', color: '#666', marginTop: 4 },
  confidence: { fontSize: 12, color: '#999', marginTop: 6 },

  localBadge: {
    marginTop: 12,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    alignSelf: 'flex-start',
  },
  localYes: { backgroundColor: '#E8F5E9' },
  localNo: { backgroundColor: '#EEEEEE' },
  localText: { fontSize: 13, fontWeight: '500', color: '#333' },

  taxonPhoto: {
    width: '100%',
    height: 200,
    borderRadius: 10,
    marginTop: 16,
  },
  description: {
    marginTop: 14,
    fontSize: 14,
    color: '#444',
    lineHeight: 22,
  },

  footer: {
    padding: 18,
    paddingBottom: 24,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#E8E8E8',
  },
  btn: {
    backgroundColor: '#2E7D32',
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
  },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
