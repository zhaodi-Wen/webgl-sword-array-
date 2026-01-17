export interface HandData {
  x: number; // Normalized 0-1 (screen space)
  y: number; // Normalized 0-1
  z: number; // Relative depth
  vx: number; // Velocity X (units per second)
  vy: number; // Velocity Y (units per second)
  dirX: number; // Normalized direction vector X (-1 to 1)
  dirY: number; // Normalized direction vector Y (-1 to 1)
  gesture: 'idle' | 'shield' | 'vortex' | 'dragon' | 'rain';
  isPresent: boolean;
}

export type SwordState = 'IDLE' | 'SHIELD' | 'ATTACK' | 'BEAM';