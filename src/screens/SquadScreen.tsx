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
import { FORMATIONS } from '../formations';
import type { ClubState, FormationName, Player, TacticName } from '../types';

interface SquadScreenProps {
  clubState: ClubState;
  onRefresh: () => Promise<void>;
  onStartMatch: () => void;
}

const FORMATION_OPTIONS: FormationName[] = ['4-3-3', '4-4-2', '3-5-2', '4-2-3-1', '1-3-4-3'];
const TACTIC_OPTIONS: TacticName[] = ['Balanced', 'High Press', 'Counter Attack', 'Possession'];

export const SquadScreen: React.FC<SquadScreenProps> = ({
  clubState,
  onRefresh,
  onStartMatch,
}) => {
  const [formation, setFormation] = useState<FormationName>(clubState.club.formation);
  const [tactic, setTactic] = useState<TacticName>(clubState.club.tactic);
  const [starters, setStarters] = useState<Player[]>(clubState.starters);
  const [subs, setSubs] = useState<Player[]>(clubState.subs);
  const [selected, setSelected] = useState<{ group: 'STARTER' | 'SUB'; index: number } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setFormation(clubState.club.formation);
    setTactic(clubState.club.tactic);
    setStarters(clubState.starters);
    setSubs(clubState.subs);
  }, [clubState]);

  const handleTapPlayer = (group: 'STARTER' | 'SUB', index: number) => {
    if (!selected) {
      setSelected({ group, index });
      return;
    }
    if (selected.group === group && selected.index === index) {
      setSelected(null);
      return;
    }
    const nextStarters = [...starters];
    const nextSubs = [...subs];
    const a = selected.group === 'STARTER' ? nextStarters : nextSubs;
    const b = group === 'STARTER' ? nextStarters : nextSubs;
    const tmp = a[selected.index];
    a[selected.index] = b[index];
    b[index] = tmp;
    setStarters(nextStarters);
    setSubs(nextSubs);
    setSelected(null);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await mobileApi.updateFormation({
        formation,
        tactic,
        starter_ids: starters.map((p) => p.id),
        sub_ids: subs.map((p) => p.id),
      });
      await onRefresh();
      Alert.alert('Saved', 'Squad formation and tactics updated.');
    } catch (e: unknown) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const slots = FORMATIONS[formation];

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      {/* Club Banner */}
      <View style={styles.clubCard}>
        <View style={styles.clubLeft}>
          <View
            style={[
              styles.badge,
              {
                backgroundColor: clubState.club.primary_color,
                borderColor: clubState.club.secondary_color,
              },
            ]}
          >
            <Text style={styles.badgeText}>{clubState.club.short_code}</Text>
          </View>
          <View>
            <Text style={styles.clubName}>{clubState.club.name}</Text>
            <Text style={styles.clubMeta}>
              {clubState.club.stadium_name} · OVR {clubState.team_ovr}
            </Text>
          </View>
        </View>
        <TouchableOpacity style={styles.playBtn} onPress={onStartMatch}>
          <Text style={styles.playBtnText}>PLAY 3D</Text>
        </TouchableOpacity>
      </View>

      {/* Formation Picker */}
      <Text style={styles.sectionTitle}>Formation</Text>
      <View style={styles.pillRow}>
        {FORMATION_OPTIONS.map((f) => (
          <TouchableOpacity
            key={f}
            onPress={() => setFormation(f)}
            style={[styles.pill, formation === f && styles.pillActive]}
          >
            <Text style={[styles.pillText, formation === f && styles.pillTextActive]}>{f}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Tactic Picker */}
      <Text style={styles.sectionTitle}>Tactic</Text>
      <View style={styles.pillRow}>
        {TACTIC_OPTIONS.map((t) => (
          <TouchableOpacity
            key={t}
            onPress={() => setTactic(t)}
            style={[styles.pill, tactic === t && styles.pillActive]}
          >
            <Text style={[styles.pillText, tactic === t && styles.pillTextActive]}>{t}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Starting XI */}
      <View style={styles.rowBetween}>
        <Text style={styles.sectionTitle}>Starting XI (Tap 2 players to swap)</Text>
        <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={saving}>
          <Text style={styles.saveBtnText}>{saving ? 'Saving...' : 'Save Lineup'}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.list}>
        {starters.map((p, idx) => {
          const isSel = selected?.group === 'STARTER' && selected.index === idx;
          return (
            <TouchableOpacity
              key={p.id}
              onPress={() => handleTapPlayer('STARTER', idx)}
              style={[styles.playerRow, isSel && styles.playerRowSelected]}
            >
              <View style={styles.slotBadge}>
                <Text style={styles.slotText}>{slots[idx]?.label || p.position}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.playerName}>{p.name}</Text>
                <Text style={styles.playerSub}>
                  {p.rarity} · {p.play_style}
                  {p.special_ability ? ` · ${p.special_ability}` : ''}
                </Text>
              </View>
              <Text style={styles.playerOvr}>{p.ovr}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={[styles.sectionTitle, { marginTop: 16 }]}>Substitutes</Text>
      <View style={styles.list}>
        {subs.map((p, idx) => {
          const isSel = selected?.group === 'SUB' && selected.index === idx;
          return (
            <TouchableOpacity
              key={p.id}
              onPress={() => handleTapPlayer('SUB', idx)}
              style={[styles.playerRow, isSel && styles.playerRowSelected]}
            >
              <View style={[styles.slotBadge, { backgroundColor: '#1e293b' }]}>
                <Text style={styles.slotText}>{p.position}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.playerName}>{p.name}</Text>
                <Text style={styles.playerSub}>
                  {p.rarity} · {p.play_style}
                </Text>
              </View>
              <Text style={styles.playerOvr}>{p.ovr}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: 16, paddingBottom: 32 },
  clubCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0b2447',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#334155',
    marginBottom: 16,
  },
  clubLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badge: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#fff', fontWeight: '900', fontSize: 13 },
  clubName: { color: '#fff', fontWeight: '900', fontSize: 16 },
  clubMeta: { color: '#cbd5e1', fontSize: 12, marginTop: 2 },
  playBtn: {
    backgroundColor: '#f26419',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  playBtnText: { color: '#06152b', fontWeight: '900', fontSize: 12 },
  sectionTitle: { color: '#e2e8f0', fontWeight: '800', fontSize: 13, marginBottom: 8 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#334155',
  },
  pillActive: { backgroundColor: '#f26419', borderColor: '#f26419' },
  pillText: { color: '#cbd5e1', fontWeight: '700', fontSize: 12 },
  pillTextActive: { color: '#06152b', fontWeight: '900' },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  saveBtn: {
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#475569',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  saveBtnText: { color: '#34d399', fontWeight: '800', fontSize: 12 },
  list: { gap: 8 },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 12,
    padding: 10,
  },
  playerRowSelected: { borderColor: '#f26419', backgroundColor: '#1e293b' },
  slotBadge: {
    width: 38,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#0b2447',
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotText: { color: '#fb923c', fontWeight: '900', fontSize: 11 },
  playerName: { color: '#fff', fontWeight: '800', fontSize: 13 },
  playerSub: { color: '#94a3b8', fontSize: 11, marginTop: 1 },
  playerOvr: { color: '#f26419', fontWeight: '900', fontSize: 18 },
});
