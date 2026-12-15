import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { getApiBaseUrl, mobileApi, setApiBaseUrl } from './src/api';
import { createDefaultOfflineClubState } from './src/realPlayers';
import { MarketTrainScreen } from './src/screens/MarketTrainScreen';
import { Match3DScreen } from './src/screens/Match3DScreen';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import { SquadScreen } from './src/screens/SquadScreen';
import type { ClubState } from './src/types';

export default function App() {
  const [clubState, setClubState] = useState<ClubState | null>(null);
  const [loading, setLoading] = useState(true);
  const [offlineMode, setOfflineMode] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(true);
  const [tab, setTab] = useState<'squad' | 'market'>('squad');
  const [inMatch, setInMatch] = useState(false);
  const [showServerInput, setShowServerInput] = useState(false);
  const [serverUrl, setServerUrl] = useState(getApiBaseUrl());

  const loadClub = useCallback(async () => {
    try {
      const data = await mobileApi.getClub();
      setClubState(data);
      setOfflineMode(false);
    } catch {
      setClubState((prev) => prev ?? createDefaultOfflineClubState());
      setOfflineMode(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadClub();
  }, [loadClub]);

  const handleSaveServerUrl = () => {
    setApiBaseUrl(serverUrl);
    setShowServerInput(false);
    setLoading(true);
    loadClub();
  };

  if (inMatch && clubState) {
    return (
      <SafeAreaProvider>
        <StatusBar style="light" />
        <Match3DScreen
          clubState={clubState}
          mode="Quick Match"
          opponentName="Global Stars FC"
          onExit={() => setInMatch(false)}
          onMatchRecorded={loadClub}
        />
      </SafeAreaProvider>
    );
  }

  if (showOnboarding && clubState && !loading) {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={styles.root}>
          <StatusBar style="light" />
          <OnboardingScreen
            clubState={clubState}
            onComplete={async (updatedState, startMatchImmediately) => {
              setClubState(updatedState);
              setShowOnboarding(false);
              if (startMatchImmediately) {
                setInMatch(true);
              }
            }}
            onSkipToHub={() => setShowOnboarding(false)}
            onQuickPlay={() => {
              setShowOnboarding(false);
              setInMatch(true);
            }}
          />
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root}>
        <StatusBar style="light" />

        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>FOOTBALLVERSE</Text>
            <Text style={styles.subBrand}>MOBILE · EXPO GL + THREE.JS</Text>
          </View>
          <View style={styles.headerRight}>
            {clubState && (
              <>
                <View style={styles.statPill}>
                  <Text style={styles.coinText}>{clubState.club.coins.toLocaleString()} C</Text>
                </View>
                <View style={styles.statPill}>
                  <Text style={styles.gemText}>{clubState.club.gems} G</Text>
                </View>
              </>
            )}
            <TouchableOpacity
              onPress={() => setShowOnboarding(true)}
              style={styles.cfgBtn}
            >
              <Text style={styles.cfgBtnText}>Kit</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setShowServerInput((v) => !v)}
              style={styles.cfgBtn}
            >
              <Text style={styles.cfgBtnText}>API</Text>
            </TouchableOpacity>
          </View>
        </View>

        {showServerInput && (
          <View style={styles.serverBox}>
            <Text style={styles.serverLabel}>Shared FastAPI Backend URL:</Text>
            <View style={styles.serverRow}>
              <TextInput
                value={serverUrl}
                onChangeText={setServerUrl}
                style={styles.serverInput}
                autoCapitalize="none"
                placeholder="https://football-backend-d5v2.onrender.com/api"
                placeholderTextColor="#64748b"
              />
              <TouchableOpacity onPress={handleSaveServerUrl} style={styles.serverSave}>
                <Text style={styles.serverSaveText}>Connect</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Body */}
        {loading || !clubState ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color="#f26419" />
            <Text style={styles.loadingText}>Loading FOOTBALLVERSE...</Text>
          </View>
        ) : (
          <View style={{ flex: 1 }}>
            {offlineMode && (
              <View style={{ backgroundColor: '#1e293b', paddingHorizontal: 14, paddingVertical: 5 }}>
                <Text style={{ color: '#94a3b8', fontSize: 10, fontWeight: '700' }}>
                  Local Real-Player Mode · Tap &quot;API&quot; to sync with FastAPI server
                </Text>
              </View>
            )}
            {tab === 'squad' ? (
              <SquadScreen
                clubState={clubState}
                onRefresh={loadClub}
                onStartMatch={() => setInMatch(true)}
              />
            ) : (
              <MarketTrainScreen clubState={clubState} onRefresh={loadClub} />
            )}
          </View>
        )}

        {/* Bottom Navigation */}
        {clubState && (
          <View style={styles.bottomBar}>
            <TouchableOpacity
              style={[styles.navItem, tab === 'squad' && styles.navItemActive]}
              onPress={() => setTab('squad')}
            >
              <Text style={[styles.navText, tab === 'squad' && styles.navTextActive]}>
                Club & Squad
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.navItem, tab === 'market' && styles.navItemActive]}
              onPress={() => setTab('market')}
            >
              <Text style={[styles.navText, tab === 'market' && styles.navTextActive]}>
                Train & Market
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.playTab} onPress={() => setInMatch(true)}>
              <Text style={styles.playTabText}>PLAY 3D</Text>
            </TouchableOpacity>
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#06152b' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#0b2447',
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  brand: { color: '#fff', fontWeight: '900', fontSize: 16 },
  subBrand: { color: '#f26419', fontWeight: '700', fontSize: 10, letterSpacing: 0.8 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statPill: {
    backgroundColor: '#06152b',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  coinText: { color: '#fcd34d', fontWeight: '800', fontSize: 11 },
  gemText: { color: '#67e8f9', fontWeight: '800', fontSize: 11 },
  cfgBtn: {
    backgroundColor: '#1e293b',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  cfgBtnText: { color: '#cbd5e1', fontWeight: '800', fontSize: 11 },
  serverBox: {
    backgroundColor: '#0f172a',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
    gap: 6,
  },
  serverLabel: { color: '#94a3b8', fontSize: 11, fontWeight: '700' },
  serverRow: { flexDirection: 'row', gap: 8 },
  serverInput: {
    flex: 1,
    backgroundColor: '#06152b',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 8,
    color: '#fff',
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 12,
  },
  serverSave: {
    backgroundColor: '#f26419',
    borderRadius: 8,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  serverSaveText: { color: '#06152b', fontWeight: '900', fontSize: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 },
  loadingText: { color: '#cbd5e1', fontWeight: '700', fontSize: 13 },
  errorTitle: { color: '#f87171', fontWeight: '900', fontSize: 18 },
  errorDesc: { color: '#cbd5e1', fontSize: 12, textAlign: 'center' },
  errorHint: { color: '#94a3b8', fontSize: 11, textAlign: 'center' },
  retryBtn: {
    marginTop: 8,
    backgroundColor: '#f26419',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
  },
  retryText: { color: '#06152b', fontWeight: '900', fontSize: 13 },
  bottomBar: {
    flexDirection: 'row',
    backgroundColor: '#0b2447',
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    padding: 8,
    gap: 8,
  },
  navItem: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: '#06152b',
  },
  navItemActive: { borderWidth: 1, borderColor: '#f26419' },
  navText: { color: '#94a3b8', fontWeight: '800', fontSize: 12 },
  navTextActive: { color: '#f26419' },
  playTab: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#f26419',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playTabText: { color: '#06152b', fontWeight: '900', fontSize: 12 },
});
