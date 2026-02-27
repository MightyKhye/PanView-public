import React from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useFonts, CinzelDecorative_900Black } from '@expo-google-fonts/cinzel-decorative';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// ── Tree silhouette primitive ──────────────────────────────────────────────────
function TreeSilhouette({ w, h, color }) {
  const trunkH = Math.max(4, Math.round(h * 0.2));
  const trunkW = Math.max(4, Math.round(w * 0.12));
  const canopyH = h - trunkH;
  const halfW = Math.round(w / 2);
  return (
    <View style={{ width: w, height: h, alignItems: 'center' }}>
      <View style={{
        width: 0, height: 0,
        borderStyle: 'solid', backgroundColor: 'transparent',
        borderLeftWidth: halfW, borderRightWidth: halfW, borderBottomWidth: canopyH,
        borderLeftColor: 'transparent', borderRightColor: 'transparent',
        borderBottomColor: color,
      }} />
      <View style={{ width: trunkW, height: trunkH, backgroundColor: color }} />
    </View>
  );
}

const BACK_TREES = [
  { w: 40, h: 105, color: '#0F2A0F' },
  { w: 48, h: 118, color: '#0C2408' },
  { w: 36, h: 92,  color: '#0F2A0F' },
  { w: 44, h: 110, color: '#0A200A' },
  { w: 38, h: 98,  color: '#0D2A0D' },
  { w: 42, h: 112, color: '#0A200A' },
];

const FRONT_TREES = [
  { w: 38, h: 82,  color: '#071407' },
  { w: 46, h: 96,  color: '#050F05' },
  { w: 33, h: 70,  color: '#071407' },
  { w: 43, h: 88,  color: '#061206' },
  { w: 50, h: 100, color: '#050F05' },
  { w: 36, h: 76,  color: '#071407' },
  { w: 40, h: 84,  color: '#060E06' },
];

const LOGO = require('../../assets/logo_icon_clean.png');

export default function LandingScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [fontsLoaded] = useFonts({ CinzelDecorative_900Black });

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom + 24 }]}>
      <StatusBar barStyle="light-content" backgroundColor="#0A2410" />

      {/* ── Full-screen gradient background ── */}
      <LinearGradient
        colors={['#0A2410', '#1B5E20', '#0D3512']}
        locations={[0, 0.42, 1]}
        style={StyleSheet.absoluteFill}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        pointerEvents="none"
      />
      {/* ── Horizontal edge darkening for atmospheric depth ── */}
      <LinearGradient
        colors={['rgba(10,36,16,0.55)', 'transparent', 'rgba(10,36,16,0.55)']}
        style={StyleSheet.absoluteFill}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        pointerEvents="none"
      />
      {/* ── Bottom wash to ground the buttons ── */}
      <LinearGradient
        colors={['transparent', 'rgba(5,18,7,0.5)']}
        style={styles.bottomAtmosphere}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        pointerEvents="none"
      />

      {/* ── Forest silhouette — back row ── */}
      <View pointerEvents="none" style={styles.treeRowBack}>
        {BACK_TREES.map((t, i) => <TreeSilhouette key={i} {...t} />)}
      </View>

      {/* ── Forest silhouette — front row ── */}
      <View pointerEvents="none" style={styles.treeRowFront}>
        {FRONT_TREES.map((t, i) => <TreeSilhouette key={i} {...t} />)}
      </View>

      {/* ── Ground fog ── */}
      <LinearGradient
        colors={['transparent', 'rgba(27,94,32,0.4)']}
        style={styles.groundFog}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        pointerEvents="none"
      />

      {/* ── Hero ── */}
      <View style={styles.hero}>
        <Image source={LOGO} style={styles.logo} resizeMode="contain" />
        <Text style={[styles.appName, fontsLoaded && styles.appNameLoaded]}>
          PANVIEW
        </Text>
        <View style={styles.titleDivider} />
        <Text style={styles.tagline}>Decoding the Wild</Text>
      </View>

      {/* ── Action buttons (3) ── */}
      <View style={styles.buttons}>
        <TouchableOpacity
          style={styles.btnPrimary}
          onPress={() => navigation.navigate('Home')}
          activeOpacity={0.85}
        >
          <Text style={styles.btnPrimaryText}>Open Map</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.btnSecondary}
          onPress={() => navigation.navigate('Nearby')}
          activeOpacity={0.85}
        >
          <Text style={styles.btnSecondaryText}>Nearby</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.btnSecondary}
          onPress={() => navigation.navigate('Home', { openCamera: true })}
          activeOpacity={0.85}
        >
          <Text style={styles.btnSecondaryText}>Identify</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A2410',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  bottomAtmosphere: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '45%',
  },
  treeRowBack: {
    position: 'absolute',
    bottom: 60,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
  },
  treeRowFront: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
  },
  groundFog: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 50,
  },

  // ── Hero ──────────────────────────────────────────────────────────────────
  hero: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  logo: {
    width: 180,
    height: 180,
    marginBottom: 24,
  },
  appName: {
    fontSize: 44,
    fontWeight: '900',
    color: '#F9A825',
    letterSpacing: 10,
    marginBottom: 12,
    textAlign: 'center',
    fontFamily: undefined,
  },
  appNameLoaded: {
    fontFamily: 'CinzelDecorative_900Black',
  },
  titleDivider: {
    width: '55%',
    height: 1,
    backgroundColor: 'rgba(249,168,37,0.15)',
    marginBottom: 14,
  },
  tagline: {
    fontSize: 16,
    color: 'rgba(255,255,255,0.8)',
    letterSpacing: 0.8,
    textAlign: 'center',
  },

  // ── Buttons ───────────────────────────────────────────────────────────────
  buttons: {
    width: '100%',
    paddingHorizontal: 28,
    gap: 12,
  },
  btnPrimary: {
    backgroundColor: '#F9A825',
    borderRadius: 14,
    paddingVertical: 17,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 8,
  },
  btnPrimaryText: {
    fontSize: 17,
    fontWeight: '800',
    color: '#1B5E20',
    letterSpacing: 0.5,
  },
  btnSecondary: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(249,168,37,0.45)',
  },
  btnSecondaryText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#F9A825',
    letterSpacing: 0.4,
  },
});
