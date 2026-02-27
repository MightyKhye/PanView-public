import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Dimensions,
  StatusBar,
  SafeAreaView,
} from 'react-native';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';

const { width } = Dimensions.get('window');

const SLIDES = [
  {
    key: '1',
    headline: "Know What's Around You",
    body: "PanView shows you what's actually been spotted near you — what's venomous, what's invasive, and what's worth stopping to look at.",
    button: 'Get Started',
  },
  {
    key: '2',
    headline: 'Real Sightings. Real Places.',
    body: "Every species you see comes from iNaturalist's database of real observations made by real people near your location. Not guesses. Not range maps.",
    button: 'Next',
  },
  {
    key: '3',
    headline: "One Permission. That's It.",
    body: "PanView needs your location to show nearby species. We don't store it, track it, or share it.",
    button: 'Enable Location',
  },
  {
    key: '4',
    headline: "You're Ready.",
    body: 'Danger species are highlighted in red. Invasive species in orange. Tap anything to learn more.',
    button: 'Open PanView',
  },
];

export default function OnboardingScreen({ navigation }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const flatListRef = useRef(null);

  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 50 });
  const onViewableItemsChanged = useRef(({ viewableItems }) => {
    if (viewableItems.length > 0) {
      setCurrentIndex(viewableItems[0].index);
    }
  });

  async function handleButton() {
    if (currentIndex === 2) {
      await Location.requestForegroundPermissionsAsync();
      flatListRef.current?.scrollToIndex({ index: 3, animated: true });
    } else if (currentIndex === 3) {
      await AsyncStorage.setItem('@panview/onboarding_complete', 'true');
      navigation.replace('Home');
    } else {
      flatListRef.current?.scrollToIndex({ index: currentIndex + 1, animated: true });
    }
  }

  function renderSlide({ item }) {
    return (
      <View style={styles.slide}>
        <Text style={styles.headline}>{item.headline}</Text>
        <Text style={styles.body}>{item.body}</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1B5E20" />

      <SafeAreaView style={styles.inner}>
        {/* Wordmark */}
        <View style={styles.wordmarkRow}>
          <Text style={styles.wordmark}>PanView</Text>
        </View>

        {/* Slides */}
        <FlatList
          ref={flatListRef}
          data={SLIDES}
          renderItem={renderSlide}
          keyExtractor={item => item.key}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onViewableItemsChanged={onViewableItemsChanged.current}
          viewabilityConfig={viewabilityConfig.current}
          style={styles.flatList}
        />

        {/* Bottom controls */}
        <View style={styles.controls}>
          {/* Dot indicators */}
          <View style={styles.dots}>
            {SLIDES.map((_, i) => (
              <View
                key={i}
                style={[styles.dot, i === currentIndex && styles.dotActive]}
              />
            ))}
          </View>

          {/* CTA button */}
          <TouchableOpacity
            style={styles.button}
            onPress={handleButton}
            activeOpacity={0.85}
          >
            <Text style={styles.buttonText}>{SLIDES[currentIndex].button}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1B5E20',
  },
  inner: {
    flex: 1,
  },

  // ── Wordmark ────────────────────────────────────────────────────────────────
  wordmarkRow: {
    alignItems: 'center',
    paddingTop: 32,
    paddingBottom: 8,
  },
  wordmark: {
    fontSize: 22,
    fontWeight: '800',
    color: '#F9A825',
    letterSpacing: 1.2,
  },

  // ── Slides ──────────────────────────────────────────────────────────────────
  flatList: {
    flex: 1,
  },
  slide: {
    width,
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 36,
    paddingBottom: 20,
  },
  headline: {
    fontSize: 30,
    fontWeight: '800',
    color: '#F9A825',
    lineHeight: 38,
    marginBottom: 20,
  },
  body: {
    fontSize: 17,
    color: 'rgba(255,255,255,0.85)',
    lineHeight: 26,
  },

  // ── Bottom controls ──────────────────────────────────────────────────────────
  controls: {
    paddingHorizontal: 36,
    paddingBottom: 44,
    alignItems: 'center',
    gap: 24,
  },
  dots: {
    flexDirection: 'row',
    gap: 8,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.28)',
  },
  dotActive: {
    backgroundColor: '#F9A825',
    width: 22,
  },
  button: {
    width: '100%',
    backgroundColor: '#F9A825',
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1B5E20',
    letterSpacing: 0.3,
  },
});
