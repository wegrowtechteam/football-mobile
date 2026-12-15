import React, { useMemo, useState } from 'react';
import {
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { mobileApi } from '../api';
import { FORMATIONS } from '../formations';
import { createCustomRealPlayer, getRealStarPool } from '../realPlayers';
import type { ClubState, FormationName, Player } from '../types';

interface OnboardingScreenProps {
  clubState: ClubState;
  onComplete: (updatedState: ClubState, startMatchImmediately?: boolean) => Promise<void>;
  onSkipToHub: () => void;
  onQuickPlay: () => void;
}

const KIT_PRESETS = [
  { name: 'Navy', primary: '#0B2447', secondary: '#F26419' },
  { name: 'Gold', primary: '#1E293B', secondary: '#EAB308' },
  { name: 'Crimson', primary: '#991B1B', secondary: '#F8FAFC' },
  { name: 'Emerald', primary: '#065F46', secondary: '#34D399' },
  { name: 'Royal', primary: '#1D4ED8', secondary: '#FDE047' },
  { name: 'Black', primary: '#111827', secondary: '#38BDF8' },
];

const KIT_PATTERNS = ['Center Stripe', 'Classic Solid', 'Diagonal Sash'] as const;
const POSITIONS = ['ST', 'LW', 'RW', 'CAM', 'CM', 'CDM', 'LB', 'CB', 'RB', 'GK'] as const;

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({
  clubState,
  onComplete,
  onSkipToHub,
  onQuickPlay,
}) => {
  const [step, setStep] = useState<'welcome' | 'club' | 'jersey' | 'players'>('welcome');
  const [clubName, setClubName] = useState(clubState.club.name);
  const [shortCode, setShortCode] = useState(clubState.club.short_code);
  const [stadiumName, setStadiumName] = useState(clubState.club.stadium_name);
  const [primaryColor, setPrimaryColor] = useState(clubState.club.primary_color);
  const [secondaryColor, setSecondaryColor] = useState(clubState.club.secondary_color);
  const [kitPattern, setKitPattern] = useState<(typeof KIT_PATTERNS)[number]>('Center Stripe');
  const [captainNum, setCaptainNum] = useState('10');
  const [formation, setFormation] = useState<FormationName>(clubState.club.formation);

  // Selected 11 Starters & Pool of Real Players
  const [starters, setStarters] = useState<Player[]>(clubState.starters.slice(0, 11));
  const [swapSlotIndex, setSwapSlotIndex] = useState<number | null>(null);
  const [captainId, setCaptainId] = useState<number>(
    clubState.starters[9]?.id ?? clubState.starters[0]?.id
  );

  // Add Custom Real Player inline form
  const [showAddPlayer, setShowAddPlayer] = useState(false);
  const [newPlayerName, setNewPlayerName] = useState('');
  const [newPlayerPos, setNewPlayerPos] = useState<string>('ST');
  const [newPlayerNum, setNewPlayerNum] = useState('10');
  const [newPlayerOvr, setNewPlayerOvr] = useState('88');

  const [saving, setSaving] = useState(false);

  const realPool = useMemo(() => {
    const existingIds = new Set(starters.map((p) => p.id));
    const combined = [
      ...clubState.subs,
      ...clubState.reserves,
      ...getRealStarPool(),
    ];
    const seen = new Set<number>();
    return combined.filter((p) => {
      if (existingIds.has(p.id) || seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });
  }, [clubState.subs, clubState.reserves, starters]);

  const handleSwapWithPool = (poolPlayer: Player) => {
    if (swapSlotIndex === null) return;
    const next = [...starters];
    const targetSlot = FORMATIONS[formation][swapSlotIndex];
    next[swapSlotIndex] = {
      ...poolPlayer,
      squad_role: 'STARTER',
      slot_index: swapSlotIndex,
      position: poolPlayer.position || targetSlot?.label || 'ST',
    };
    setStarters(next);
    setSwapSlotIndex(null);
  };

  const handleAddCustomPlayer = () => {
    const trimmed = newPlayerName.trim();
    if (!trimmed) {
      Alert.alert('Enter Player Name', 'Please type the real player name.');
      return;
    }
    const num = Math.min(99, Math.max(1, parseInt(newPlayerNum, 10) || 10));
    const ovr = Math.min(99, Math.max(65, parseInt(newPlayerOvr, 10) || 86));
    const custom = createCustomRealPlayer({
      name: trimmed,
      position: newPlayerPos,
      shirtNumber: num,
      ovr,
    });

    // Replace either the currently selected swap slot, or a matching position, or Striker slot (index 9)
    const slots = FORMATIONS[formation];
    let targetIdx = swapSlotIndex ?? slots.findIndex((s) => s.label === newPlayerPos);
    if (targetIdx < 0) targetIdx = 9;

    const next = [...starters];
    custom.slot_index = targetIdx;
    next[targetIdx] = custom;
    setStarters(next);
    setCaptainId(custom.id);
    setCaptainNum(String(num));
    setNewPlayerName('');
    setShowAddPlayer(false);
    setSwapSlotIndex(null);
  };

  const handleFinish = async (startMatchImmediately = false) => {
    setSaving(true);
    const cleanName = clubName.trim() || 'GOLIVERSE UNITED';
    const cleanCode = (shortCode.trim() || 'GLV').slice(0, 4).toUpperCase();
    const cleanStadium = stadiumName.trim() || 'Goliverse Arena';

    const updatedStarters = starters.map((p, idx) =>
      p.id === captainId
        ? { ...p, shirt_number: parseInt(captainNum, 10) || p.shirt_number || 10 }
        : { ...p, slot_index: idx }
    );
    const teamOvr = Math.round(
      updatedStarters.reduce((acc, p) => acc + p.ovr, 0) / Math.max(updatedStarters.length, 1)
    );

    let nextState: ClubState = {
      ...clubState,
      team_ovr: teamOvr,
      starters: updatedStarters,
      club: {
        ...clubState.club,
        name: cleanName,
        short_code: cleanCode,
        primary_color: primaryColor,
        secondary_color: secondaryColor,
        stadium_name: cleanStadium,
        formation,
      },
    };

    try {
      await mobileApi.updateClub({
        name: cleanName,
        short_code: cleanCode,
        country: clubState.club.country,
        primary_color: primaryColor,
        secondary_color: secondaryColor,
        stadium_name: cleanStadium,
      });
      const backendIds = updatedStarters.filter((p) => p.id < 9000).map((p) => p.id);
      if (backendIds.length === 11) {
        const synced = await mobileApi.updateFormation({
          formation,
          tactic: clubState.club.tactic,
          starter_ids: backendIds,
          sub_ids: clubState.subs.map((p) => p.id),
        });
        nextState = {
          ...synced,
          starters: updatedStarters,
        };
      }
    } catch {
      // Offline or custom local players — keep local nextState cleanly
    } finally {
      setSaving(false);
    }

    await onComplete(nextState, startMatchImmediately);
  };

  if (step === 'welcome') {
    return (
      <ScrollView contentContainerStyle={styles.welcomeWrap}>
        <Image
          source={require('../../assets/stadium_hero.jpg')}
          style={styles.heroImg}
          resizeMode="cover"
        />
        <View style={styles.badge}>
          <Text style={styles.badgeText}>FOOTBALLVERSE · REAL PLAYER EDITION</Text>
        </View>
        <Text style={styles.heroTitle}>CREATE GROUP.</Text>
        <Text style={[styles.heroTitle, { color: '#f26419' }]}>PLAY REAL 3D.</Text>
        <Text style={styles.heroDesc}>
          1. Create your football group · 2. Design your T-shirt · 3. Select &amp; add real players,
          then kick off in 3D with realistic human footballers!
        </Text>

        <TouchableOpacity style={styles.primaryBtn} onPress={() => setStep('club')}>
          <Text style={styles.primaryBtnText}>Start: Create Group, T-Shirt &amp; Players →</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondaryBtn} onPress={onQuickPlay}>
          <Text style={styles.secondaryBtnText}>Instant 3D Kick-Off</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.linkBtn} onPress={onSkipToHub}>
          <Text style={styles.linkText}>Open Club Hub</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.formWrap}>
      <View style={styles.stepRow}>
        {(['club', 'jersey', 'players'] as const).map((s, idx) => (
          <TouchableOpacity
            key={s}
            onPress={() => setStep(s)}
            style={[styles.stepPill, step === s && styles.stepPillActive]}
          >
            <Text style={[styles.stepText, step === s && styles.stepTextActive]}>
              {idx + 1}. {s === 'club' ? 'Group' : s === 'jersey' ? 'T-Shirt' : 'Players'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {step === 'club' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>1. Create Your Group / Club</Text>
          <Text style={styles.label}>Group / Club Name</Text>
          <TextInput
            value={clubName}
            onChangeText={setClubName}
            placeholder="e.g. Mumbai Strikers FC"
            placeholderTextColor="#64748b"
            style={styles.input}
          />
          <Text style={styles.label}>3-Letter Tag</Text>
          <TextInput
            value={shortCode}
            maxLength={4}
            onChangeText={(t) => setShortCode(t.toUpperCase())}
            placeholder="GLV"
            placeholderTextColor="#64748b"
            style={styles.input}
          />
          <Text style={styles.label}>Home Stadium Name</Text>
          <TextInput
            value={stadiumName}
            onChangeText={setStadiumName}
            placeholder="Goliverse Arena"
            placeholderTextColor="#64748b"
            style={styles.input}
          />

          <TouchableOpacity style={styles.primaryBtn} onPress={() => setStep('jersey')}>
            <Text style={styles.primaryBtnText}>Next: Design T-Shirt →</Text>
          </TouchableOpacity>
        </View>
      )}

      {step === 'jersey' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>2. Design Your Group T-Shirt</Text>

          {/* Visual Jersey Preview with Sleeves */}
          <View style={styles.jerseyBox}>
            <View style={styles.jerseyPreviewRow}>
              <View style={[styles.jerseySleeveLeft, { backgroundColor: primaryColor, borderColor: secondaryColor }]} />
              <View style={[styles.jerseyBody, { backgroundColor: primaryColor, borderColor: secondaryColor }]}>
                <View style={[styles.jerseyCollar, { borderColor: secondaryColor }]} />
                {kitPattern === 'Center Stripe' && (
                  <View style={[styles.jerseyStripe, { backgroundColor: secondaryColor }]} />
                )}
                {kitPattern === 'Diagonal Sash' && (
                  <View
                    style={[
                      styles.jerseyStripe,
                      {
                        backgroundColor: secondaryColor,
                        width: 24,
                        transform: [{ rotate: '32deg' }],
                      },
                    ]}
                  />
                )}
                <Text style={styles.jerseyTag}>{shortCode.slice(0, 3) || 'GLV'}</Text>
                <Text style={styles.jerseyNum}>{captainNum || '10'}</Text>
              </View>
              <View style={[styles.jerseySleeveRight, { backgroundColor: primaryColor, borderColor: secondaryColor }]} />
            </View>
          </View>

          <Text style={styles.label}>T-Shirt Pattern</Text>
          <View style={styles.presetRow}>
            {KIT_PATTERNS.map((pat) => (
              <TouchableOpacity
                key={pat}
                onPress={() => setKitPattern(pat)}
                style={[styles.presetBtn, kitPattern === pat && styles.presetBtnActive]}
              >
                <Text style={styles.presetText}>{pat}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>Select Kit Colors</Text>
          <View style={styles.presetRow}>
            {KIT_PRESETS.map((k) => (
              <TouchableOpacity
                key={k.name}
                onPress={() => {
                  setPrimaryColor(k.primary);
                  setSecondaryColor(k.secondary);
                }}
                style={[styles.presetBtn, primaryColor === k.primary && styles.presetBtnActive]}
              >
                <View style={[styles.swatch, { backgroundColor: k.primary }]} />
                <View style={[styles.swatch, { backgroundColor: k.secondary }]} />
                <Text style={styles.presetText}>{k.name}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>Captain T-Shirt Number</Text>
          <TextInput
            value={captainNum}
            maxLength={2}
            keyboardType="numeric"
            onChangeText={(t) => setCaptainNum(t.replace(/\D/g, ''))}
            style={styles.input}
          />

          <TouchableOpacity style={styles.primaryBtn} onPress={() => setStep('players')}>
            <Text style={styles.primaryBtnText}>Next: Select Real Players →</Text>
          </TouchableOpacity>
        </View>
      )}

      {step === 'players' && (
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>3. Select Real Players</Text>
            <TouchableOpacity
              style={styles.addBtn}
              onPress={() => setShowAddPlayer((v) => !v)}
            >
              <Text style={styles.addBtnText}>{showAddPlayer ? 'Close' : '+ Add Real Player'}</Text>
            </TouchableOpacity>
          </View>

          {showAddPlayer && (
            <View style={styles.addBox}>
              <Text style={styles.addBoxTitle}>Add Custom Real Player</Text>
              <TextInput
                value={newPlayerName}
                onChangeText={setNewPlayerName}
                placeholder="Player Full Name (e.g. Rahul Sharma)"
                placeholderTextColor="#64748b"
                style={styles.input}
              />
              <View style={styles.presetRow}>
                {POSITIONS.map((pos) => (
                  <TouchableOpacity
                    key={pos}
                    onPress={() => setNewPlayerPos(pos)}
                    style={[styles.presetBtn, newPlayerPos === pos && styles.presetBtnActive]}
                  >
                    <Text style={styles.presetText}>{pos}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Shirt #</Text>
                  <TextInput
                    value={newPlayerNum}
                    maxLength={2}
                    keyboardType="numeric"
                    onChangeText={(t) => setNewPlayerNum(t.replace(/\D/g, ''))}
                    style={styles.input}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>OVR (65-99)</Text>
                  <TextInput
                    value={newPlayerOvr}
                    maxLength={2}
                    keyboardType="numeric"
                    onChangeText={(t) => setNewPlayerOvr(t.replace(/\D/g, ''))}
                    style={styles.input}
                  />
                </View>
              </View>
              <TouchableOpacity style={styles.primaryBtn} onPress={handleAddCustomPlayer}>
                <Text style={styles.primaryBtnText}>Add to Starting XI ✓</Text>
              </TouchableOpacity>
            </View>
          )}

          <Text style={styles.label}>Formation</Text>
          <View style={styles.presetRow}>
            {(['4-3-3', '4-4-2', '3-5-2', '4-2-3-1', '1-3-4-3'] as FormationName[]).map((f) => (
              <TouchableOpacity
                key={f}
                onPress={() => setFormation(f)}
                style={[styles.presetBtn, formation === f && styles.presetBtnActive]}
              >
                <Text style={styles.presetText}>{f}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.hintText}>
            Tap any starter below to swap with a Real Star, or tap ★ to set Captain.
          </Text>

          <View style={{ gap: 8, marginVertical: 8 }}>
            {starters.map((p, idx) => {
              const isCap = p.id === captainId;
              const isSwapping = swapSlotIndex === idx;
              const slotLabel = FORMATIONS[formation][idx]?.label ?? p.position;
              return (
                <View key={`${p.id}-${idx}`}>
                  <TouchableOpacity
                    onPress={() => setSwapSlotIndex(isSwapping ? null : idx)}
                    style={[
                      styles.playerRow,
                      isCap && styles.playerRowActive,
                      isSwapping && styles.playerRowSwapping,
                    ]}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                      <Image
                        source={require('../../assets/player_face.jpg')}
                        style={styles.playerAvatar}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.playerName}>
                          #{p.shirt_number ?? idx + 1} {p.name}
                        </Text>
                        <Text style={styles.playerMeta}>
                          {slotLabel} · {p.nationality} · {p.play_style}
                        </Text>
                      </View>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Text style={styles.playerOvr}>{p.ovr}</Text>
                      <TouchableOpacity
                        onPress={() => setCaptainId(p.id)}
                        style={[styles.capBtn, isCap && styles.capBtnActive]}
                      >
                        <Text style={[styles.capBtnText, isCap && { color: '#06152b' }]}>
                          {isCap ? '★ C' : '☆'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </TouchableOpacity>

                  {isSwapping && (
                    <View style={styles.poolBox}>
                      <Text style={styles.poolTitle}>
                        Choose Real Player to replace {p.name} ({slotLabel}):
                      </Text>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          {realPool.map((rp) => (
                            <TouchableOpacity
                              key={rp.id}
                              onPress={() => handleSwapWithPool(rp)}
                              style={styles.poolCard}
                            >
                              <Text style={styles.poolOvr}>{rp.ovr} {rp.position}</Text>
                              <Text style={styles.poolName}>{rp.name}</Text>
                              <Text style={styles.poolNat}>{rp.nationality}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </ScrollView>
                    </View>
                  )}
                </View>
              );
            })}
          </View>

          <TouchableOpacity
            style={styles.primaryBtn}
            disabled={saving}
            onPress={() => handleFinish(true)}
          >
            <Text style={styles.primaryBtnText}>
              {saving ? 'Saving Squad...' : 'Save & Play 3D Match →'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.secondaryBtn}
            disabled={saving}
            onPress={() => handleFinish(false)}
          >
            <Text style={styles.secondaryBtnText}>Save &amp; Open Club Hub</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  welcomeWrap: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 12,
  },
  badge: {
    backgroundColor: 'rgba(242,100,25,0.15)',
    borderWidth: 1,
    borderColor: '#f26419',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
    marginBottom: 6,
  },
  badgeText: { color: '#f26419', fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  heroImg: { width: '100%', height: 170, borderRadius: 18, marginBottom: 8 },
  playerAvatar: { width: 38, height: 38, borderRadius: 19, borderWidth: 1.5, borderColor: '#f26419' },
  heroTitle: { color: '#fff', fontSize: 32, fontWeight: '900', textAlign: 'center', lineHeight: 36 },
  heroDesc: { color: '#cbd5e1', fontSize: 13, textAlign: 'center', marginVertical: 8 },
  primaryBtn: {
    width: '100%',
    backgroundColor: '#f26419',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  primaryBtnText: { color: '#06152b', fontWeight: '900', fontSize: 14 },
  secondaryBtn: {
    width: '100%',
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#475569',
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  secondaryBtnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  linkBtn: { paddingVertical: 10 },
  linkText: { color: '#94a3b8', fontWeight: '700', fontSize: 13 },
  formWrap: { padding: 18, paddingBottom: 40, gap: 14 },
  stepRow: { flexDirection: 'row', gap: 8 },
  stepPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
  },
  stepPillActive: { backgroundColor: '#f26419', borderColor: '#f26419' },
  stepText: { color: '#cbd5e1', fontWeight: '800', fontSize: 11 },
  stepTextActive: { color: '#06152b' },
  card: {
    backgroundColor: '#0f172a',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 16,
    gap: 8,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardTitle: { color: '#fff', fontWeight: '900', fontSize: 17, marginBottom: 4 },
  label: { color: '#94a3b8', fontSize: 12, fontWeight: '700', marginTop: 4 },
  hintText: { color: '#94a3b8', fontSize: 11, fontStyle: 'italic' },
  input: {
    backgroundColor: '#06152b',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    color: '#fff',
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
  jerseyBox: { alignItems: 'center', paddingVertical: 12 },
  jerseyPreviewRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center' },
  jerseySleeveLeft: {
    width: 28,
    height: 44,
    borderTopLeftRadius: 12,
    borderBottomLeftRadius: 8,
    borderWidth: 2,
    marginRight: -4,
    marginTop: 4,
    transform: [{ rotate: '16deg' }],
  },
  jerseySleeveRight: {
    width: 28,
    height: 44,
    borderTopRightRadius: 12,
    borderBottomRightRadius: 8,
    borderWidth: 2,
    marginLeft: -4,
    marginTop: 4,
    transform: [{ rotate: '-16deg' }],
  },
  jerseyBody: {
    width: 120,
    height: 138,
    borderRadius: 18,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    zIndex: 2,
  },
  jerseyCollar: {
    position: 'absolute',
    top: -12,
    width: 44,
    height: 24,
    borderRadius: 14,
    borderWidth: 4,
    backgroundColor: '#0f172a',
  },
  jerseyStripe: {
    position: 'absolute',
    width: 20,
    height: '120%',
    opacity: 0.8,
  },
  jerseyTag: { color: '#fff', fontWeight: '900', fontSize: 11, marginTop: 10 },
  jerseyNum: { color: '#fff', fontWeight: '900', fontSize: 38 },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#06152b',
    borderWidth: 1,
    borderColor: '#334155',
  },
  presetBtnActive: { borderColor: '#f26419', backgroundColor: '#1e293b' },
  swatch: { width: 10, height: 10, borderRadius: 5 },
  presetText: { color: '#fff', fontWeight: '700', fontSize: 11 },
  addBtn: {
    backgroundColor: 'rgba(242,100,25,0.18)',
    borderWidth: 1,
    borderColor: '#f26419',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  addBtnText: { color: '#f26419', fontWeight: '800', fontSize: 11 },
  addBox: {
    backgroundColor: '#06152b',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#f26419',
    padding: 12,
    gap: 8,
    marginBottom: 6,
  },
  addBoxTitle: { color: '#f26419', fontWeight: '900', fontSize: 13 },
  playerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#06152b',
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  playerRowActive: { borderColor: '#f26419', backgroundColor: '#1e293b' },
  playerRowSwapping: { borderColor: '#38bdf8', backgroundColor: '#0c1e3a' },
  playerName: { color: '#fff', fontWeight: '800', fontSize: 13 },
  playerMeta: { color: '#94a3b8', fontSize: 11 },
  playerOvr: { color: '#f26419', fontWeight: '900', fontSize: 15 },
  capBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#475569',
  },
  capBtnActive: { backgroundColor: '#f26419', borderColor: '#f26419' },
  capBtnText: { color: '#cbd5e1', fontWeight: '900', fontSize: 11 },
  poolBox: {
    backgroundColor: '#081830',
    borderRadius: 10,
    padding: 10,
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#38bdf8',
    gap: 6,
  },
  poolTitle: { color: '#38bdf8', fontWeight: '800', fontSize: 11 },
  poolCard: {
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minWidth: 110,
  },
  poolOvr: { color: '#f26419', fontWeight: '900', fontSize: 11 },
  poolName: { color: '#fff', fontWeight: '800', fontSize: 12, marginTop: 2 },
  poolNat: { color: '#94a3b8', fontSize: 10 },
});
