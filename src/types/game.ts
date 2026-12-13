export type Team = 'blue' | 'red';
export type GameMode = 'cpu' | 'pvp';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type GamePhase =
  | 'setup'
  | 'augment'
  | 'aiming'
  | 'ai_wait'
  | 'simulating'
  | 'round_over'
  | 'match_over';

export type AugmentTier = 'silver' | 'gold' | 'prismatic';
export type AugmentKind = 'passive' | 'active';

export interface Augment {
  id: string;
  tier: AugmentTier;
  tierName: string;
  kind: AugmentKind;
  icon: string;
  name: string;
  desc: string;
}

export interface Piece {
  id: string;
  team: Team;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  mass: number;
  frozenTurns: number;
  phantomTimer: number;
  isClone: boolean;
}

export interface FallingPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  team: Team;
  scale: number;
  alpha: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  speed: number;
  life: number;
  color: string;
}

export interface BlackHole {
  x: number;
  y: number;
  ownerPiece: Piece;
  life: number;
  angle: number;
}

export interface MeteorStrike {
  x: number;
  y: number;
  team: Team;
  timer: number;
  maxTimer: number;
}

export interface LightningBolt {
  points: { x: number; y: number }[];
  life: number;
  maxLife: number;
}

export interface ClusterOrb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  team: Team;
  life: number;
  hitIds: string[];
}

export interface LaserBeam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  maxLife: number;
}

export interface TimeBomb {
  x: number;
  y: number;
  team: Team;
  armed: boolean;
  timer: number;
  maxTimer: number;
}
