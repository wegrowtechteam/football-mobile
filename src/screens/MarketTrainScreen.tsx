import React, { useEffect, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { mobileApi } from '../api';
import type { ClubState, Player } from '../types';

interface MarketTrainScreenProps {
  clubState: ClubState;
  onRefresh: () => Promise<void>;
}

const DRILLS = [
  { id: 'sprint', label: 'Speed Burst (+PAC)' },
  { id: 'finishing', label: 'Power Shot (+SHO)' },
  { id: 'playmaking', label: 'Precision Pass (+PAS)' },
  { id: 'defending', label: 'Defensive Wall (+DEF)' },
];

export const MarketTrainScreen: React.FC<MarketTrainScreenProps> = ({
  clubState,
  onRefresh,
}) => {
  const [subTab, setSubTab] = useState<'train' | 'market'>('train');
  const [market, setMarket] = useState<Player[]>([]);
  const [selectedId, setSelectedId] = useState<number>(clubState.starters[0]?.id ?? 0);
  const [busy, setBusy] = useState(false);

  const owned = [...clubState.starters, ...clubState.subs, ...clubState.reserves];
  const selectedPlayer = owned.find((p) => p.id === selectedId) || owned[0];

  const loadMarket = async () => {
    try {
      const res = await mobileApi.getMarket();
      setMarket(res.players);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadMarket();
  }, []);

  const handleTrain = async (drill: string) => {
    if (!selectedPlayer) return;
    setBusy(true);
    try {
      const res = await mobileApi.trainPlayer(selectedPlayer.id, drill);
      await onRefresh();
      Alert.alert('Training Complete', `${res.player.name} gained +${res.xp_gained} Evo XP!`);
    } catch (e: unknown) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Training failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRecruit = async (player: Player, currency: 'coins' | 'gems') => {
    setBusy(true);
    try {
      const res = await mobileApi.recruitPlayer(player.id, currency);
      await Promise.all([loadMarket(), onRefresh()]);
      Alert.alert('Signed!', res.message);
    } catch (e: unknown) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Recruit failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[styles.tabBtn, subTab === 'train' && styles.tabBtnActive]}
          onPress={() => setSubTab('train')}
        >
          <Text style={[styles.tabText, subTab === 'train' && styles.tabTextActive]}>
            Player Evolution
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, subTab === 'market' && styles.tabBtnActive]}
          onPress={() => setSubTab('market')}
        >
          <Text style={[styles.tabText, subTab === 'market' && styles.tabTextActive]}>
            Player Market
          </Text>
        </TouchableOpacity>
      </View>

      {subTab === 'train' ? (
        <View style={{ gap: 12 }}>
          {selectedPlayer && (
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.playerName}>{selectedPlayer.name}</Text>
                <Text style={styles.ovr}>{selectedPlayer.ovr} OVR</Text>
              </View>
              <Text style={styles.meta}>
                {selectedPlayer.position} · Evo Lv.{selectedPlayer.evolution_level} (
                {selectedPlayer.evolution_xp}%)
              </Text>
              <Text style={styles.statsLine}>
                PAC {selectedPlayer.pac} · SHO {selectedPlayer.sho} · PAS {selectedPlayer.pas} · DRI{' '}
                {selectedPlayer.dri} · DEF {selectedPlayer.def}
              </Text>
            </View>
          )}

          <Text style={styles.sectionTitle}>Run Training Drill (400 Coins)</Text>
          <View style={styles.drillGrid}>
            {DRILLS.map((d) => (
              <TouchableOpacity
                key={d.id}
                disabled={busy}
                onPress={() => handleTrain(d.id)}
                style={styles.drillBtn}
              >
                <Text style={styles.drillText}>{d.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.sectionTitle}>Select Squad Player</Text>
          {owned.map((p) => (
            <TouchableOpacity
              key={p.id}
              onPress={() => setSelectedId(p.id)}
              style={[styles.playerRow, p.id === selectedPlayer?.id && styles.playerRowActive]}
            >
              <Text style={styles.playerRowName}>{p.name}</Text>
              <Text style={styles.playerRowOvr}>
                {p.position} · {p.ovr}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {market.map((p) => (
            <View key={p.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <View>
                  <Text style={styles.playerName}>{p.name}</Text>
                  <Text style={styles.meta}>
                    {p.position} · {p.rarity} · {p.nationality}
                  </Text>
                </View>
                <Text style={styles.ovr}>{p.ovr}</Text>
              </View>
              <View style={styles.buyRow}>
                <TouchableOpacity
                  disabled={busy}
                  onPress={() => handleRecruit(p, 'coins')}
                  style={styles.coinBtn}
                >
                  <Text style={styles.coinBtnText}>{p.price_coins.toLocaleString()} Coins</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  disabled={busy}
                  onPress={() => handleRecruit(p, 'gems')}
                  style={styles.gemBtn}
                >
                  <Text style={styles.gemBtnText}>{p.price_gems} Gems</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: 16, paddingBottom: 32 },
  tabRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
  },
  tabBtnActive: { backgroundColor: '#f26419', borderColor: '#f26419' },
  tabText: { color: '#cbd5e1', fontWeight: '800', fontSize: 12 },
  tabTextActive: { color: '#06152b' },
  card: {
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 14,
    padding: 14,
    gap: 6,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  playerName: { color: '#fff', fontWeight: '900', fontSize: 15 },
  ovr: { color: '#f26419', fontWeight: '900', fontSize: 20 },
  meta: { color: '#94a3b8', fontSize: 12 },
  statsLine: { color: '#cbd5e1', fontSize: 11, fontWeight: '700', marginTop: 4 },
  sectionTitle: { color: '#e2e8f0', fontWeight: '800', fontSize: 13, marginTop: 6 },
  drillGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  drillBtn: {
    width: '48%',
    backgroundColor: '#0b2447',
    borderWidth: 1,
    borderColor: '#f26419',
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
  },
  drillText: { color: '#fff', fontWeight: '800', fontSize: 12 },
  playerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 10,
    padding: 10,
  },
  playerRowActive: { borderColor: '#f26419', backgroundColor: '#1e293b' },
  playerRowName: { color: '#fff', fontWeight: '700', fontSize: 13 },
  playerRowOvr: { color: '#fb923c', fontWeight: '800', fontSize: 12 },
  buyRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  coinBtn: {
    flex: 1,
    backgroundColor: 'rgba(245,158,11,0.2)',
    borderWidth: 1,
    borderColor: '#f59e0b',
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
  },
  coinBtnText: { color: '#fcd34d', fontWeight: '800', fontSize: 12 },
  gemBtn: {
    flex: 1,
    backgroundColor: 'rgba(6,182,212,0.2)',
    borderWidth: 1,
    borderColor: '#06b6d4',
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
  },
  gemBtnText: { color: '#67e8f9', fontWeight: '800', fontSize: 12 },
});
