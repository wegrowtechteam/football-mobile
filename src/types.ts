export type Rarity = 'Bronze' | 'Silver' | 'Gold' | 'Elite' | 'Icon' | 'Legend';
export type FormationName = '4-3-3' | '4-4-2' | '3-5-2' | '4-2-3-1' | '1-3-4-3';
export type TacticName = 'Balanced' | 'High Press' | 'Counter Attack' | 'Possession' | 'Park the Bus';
export type MatchMode = 'Quick Match' | 'Ranked Match' | 'Club League' | 'Weekly Cup';

export interface Club {
  id: number;
  name: string;
  short_code: string;
  country: string;
  primary_color: string;
  secondary_color: string;
  stadium_name: string;
  formation: FormationName;
  tactic: TacticName;
  coins: number;
  gems: number;
  fans: number;
  rating_points: number;
  wins: number;
  draws: number;
  losses: number;
  season_xp: number;
  equipped_kit: string;
  equipped_boots: string;
  equipped_stadium_theme: string;
  equipped_celebration: string;
}

export type HairStyle = 'short' | 'fade' | 'curly' | 'long' | 'bald';

export interface Player {
  id: number;
  name: string;
  nationality: string;
  position: string;
  rarity: Rarity;
  ovr: number;
  pac: number;
  sho: number;
  pas: number;
  dri: number;
  def: number;
  phy: number;
  play_style: string;
  special_ability: string | null;
  price_coins: number;
  price_gems: number;
  owned: number;
  squad_role: 'STARTER' | 'SUB' | 'RESERVE' | 'MARKET';
  slot_index: number;
  evolution_xp: number;
  evolution_level: number;
  goals_scored: number;
  assists: number;
  shirt_number?: number;
  hair_style?: HairStyle;
  skin_tone?: number;
  has_beard?: boolean;
}

export interface ClubState {
  club: Club;
  team_ovr: number;
  starters: Player[];
  subs: Player[];
  reserves: Player[];
}
