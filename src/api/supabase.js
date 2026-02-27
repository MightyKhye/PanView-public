/**
 * Supabase client scaffold.
 *
 * Setup steps:
 *  1. Create a free project at https://supabase.com
 *  2. Copy the project URL and anon key from Project Settings → API
 *  3. Paste them into app.json under expo.extra.supabaseUrl / supabaseAnonKey
 *  4. Run the SQL in supabase-schema.sql (or the Supabase dashboard) to create tables
 *
 * The client is null until credentials are provided — all helper functions
 * gracefully return null so the rest of the app works without Supabase.
 */

import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import Constants from 'expo-constants';

const supabaseUrl = Constants.expoConfig?.extra?.supabaseUrl ?? '';
const supabaseAnonKey = Constants.expoConfig?.extra?.supabaseAnonKey ?? '';

export const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          storage: AsyncStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      })
    : null;

// ── Content helpers ───────────────────────────────────────────────────────────
// These query the `species_content` table (created via supabase-schema.sql).
// They return null when Supabase is not yet configured.

/**
 * Fetch custom species content by scientific name (iNaturalist taxon.name).
 * @param {string} scientificName  e.g. "Crotalus atrox"
 * @returns {Promise<object|null>}
 */
export async function fetchSpeciesContent(scientificName) {
  if (!supabase || !scientificName) return null;
  const { data, error } = await supabase
    .from('species_content')
    .select('*')
    .eq('scientific_name', scientificName)
    .maybeSingle();
  if (error) return null;
  return data;
}

/**
 * Batch-fetch content for multiple species in a single round-trip.
 * Returns a Map keyed by scientific_name for O(1) lookup.
 * @param {string[]} scientificNames
 * @returns {Promise<Map<string, object>>}
 */
export async function fetchSpeciesContentBatch(scientificNames) {
  if (!supabase || !scientificNames?.length) return new Map();
  const { data, error } = await supabase
    .from('species_content')
    .select('*')
    .in('scientific_name', scientificNames);
  if (error || !data) return new Map();
  return new Map(data.map((row) => [row.scientific_name, row]));
}
