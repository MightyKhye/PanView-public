import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import SpeciesCard from './SpeciesCard';

/**
 * Collapsible taxonomy group header + species cards.
 *
 * Props:
 *   groupName       – display label (e.g. "Reptiles")
 *   species         – array of observation objects
 *   defaultExpanded – initial open/closed state
 *   isDanger        – apply danger (red) colour variant
 *   isInvasive      – apply invasive (orange) colour variant
 */
export default function TaxonomyGroup({
  groupName,
  species,
  defaultExpanded = false,
  isDanger = false,
  isInvasive = false,
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  return (
    <View style={styles.container}>
      {/* ── Group header row ── */}
      <TouchableOpacity
        style={[
          styles.header,
          isDanger && styles.dangerHeader,
          isInvasive && !isDanger && styles.invasiveHeader,
        ]}
        onPress={() => setExpanded(prev => !prev)}
        activeOpacity={0.75}
      >
        <Text style={styles.chevron}>{expanded ? '▾' : '▸'}</Text>
        <Text
          style={[
            styles.label,
            isDanger && styles.dangerLabel,
            isInvasive && !isDanger && styles.invasiveLabel,
          ]}
          numberOfLines={1}
        >
          {groupName}
        </Text>
        <Text style={[
          styles.count,
          isDanger && styles.dangerCount,
          isInvasive && !isDanger && styles.invasiveCount,
        ]}>
          {species.length} species
        </Text>
      </TouchableOpacity>

      {/* ── Expanded species cards ── */}
      {expanded &&
        species.map((obs, idx) => (
          <SpeciesCard
            key={String(obs.id ?? obs.taxon?.id ?? idx)}
            observation={obs}
            dangerInfo={obs._dangerInfo ?? null}
            invasiveInfo={obs._invasiveInfo ?? null}
            isHistorical={obs._isHistorical ?? false}
          />
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 6,
    marginBottom: 2,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1A2A1A',
    borderRadius: 8,
    marginHorizontal: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginBottom: 2,
  },
  dangerHeader: {
    backgroundColor: '#1A2A1A',
  },
  invasiveHeader: {
    backgroundColor: '#1A2A1A',
  },

  chevron: {
    fontSize: 15,
    color: '#555',
    marginRight: 8,
    width: 16,
  },

  label: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#2E7D32',
    letterSpacing: 0.3,
  },
  dangerLabel: {
    color: '#C62828',
  },
  invasiveLabel: {
    color: '#E65100',
  },

  count: {
    fontSize: 12,
    color: '#777',
  },
  dangerCount: {
    color: '#C62828',
    opacity: 0.7,
  },
  invasiveCount: {
    color: '#E65100',
    opacity: 0.7,
  },
});
