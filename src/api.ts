import { Platform } from 'react-native';
import type { ClubState, FormationName, MatchMode, Player, TacticName } from './types';

// Default to live Render backend API
let apiBaseUrl = 'https://football-backend-d5v2.onrender.com/api';

export function getApiBaseUrl(): string {
  return apiBaseUrl;
}

export function setApiBaseUrl(url: string): void {
  apiBaseUrl = url.replace(/\/+$/, '');
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${apiBaseUrl}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Request failed' }));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  return res.json();
}

export const mobileApi = {
  getClub: () => request<ClubState>('/club'),
  updateClub: (data: {
    name: string;
    short_code: string;
    country: string;
    primary_color: string;
    secondary_color: string;
    stadium_name: string;
  }) => request<{ club: ClubState['club'] }>('/club', { method: 'POST', body: JSON.stringify(data) }),
  updateFormation: (data: {
    formation: FormationName;
    tactic: TacticName;
    starter_ids: number[];
    sub_ids: number[];
  }) => request<ClubState>('/squad/formation', { method: 'PUT', body: JSON.stringify(data) }),

  getMarket: () => request<{ players: Player[] }>('/players/market'),
  recruitPlayer: (player_id: number, currency: 'coins' | 'gems') =>
    request<{ message: string; club_state: ClubState }>('/players/recruit', {
      method: 'POST',
      body: JSON.stringify({ player_id, currency }),
    }),

  trainPlayer: (player_id: number, drill: string) =>
    request<{ player: Player; xp_gained: number }>(`/players/${player_id}/train`, {
      method: 'POST',
      body: JSON.stringify({ drill }),
    }),

  recordMatch: (data: {
    mode: MatchMode;
    opponent_name: string;
    goals_for: number;
    goals_against: number;
    possession: number;
    shots: number;
    passes_completed: number;
    tackles_won: number;
    scorer_ids: number[];
  }) =>
    request<{
      coins_earned: number;
      gems_earned: number;
      xp_gained: number;
      rating_delta: number;
      club_state: ClubState;
    }>('/matches/record', { method: 'POST', body: JSON.stringify(data) }),
};
