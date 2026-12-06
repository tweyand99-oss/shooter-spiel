/** Clipnamen aus der Universal Animation Library (Quaternius, CC0), wie in den Rig-Dateien. */
export type AnimClip =
  | 'Idle_Loop' | 'Walk_Loop' | 'Jog_Fwd_Loop' | 'Sprint_Loop' | 'Crouch_Idle_Loop' | 'Crouch_Fwd_Loop'
  | 'Jump_Start' | 'Jump_Loop' | 'Jump_Land' | 'Pistol_Idle_Loop' | 'Pistol_Aim_Neutral' | 'Pistol_Shoot'
  | 'Pistol_Reload' | 'Death01';

export interface AnimInput {
  speed: number; crouched: boolean; grounded: boolean; vy: number; sprint: boolean;
  aiming: boolean; reloading: boolean; shotAgo: number; dead: boolean; armed: boolean;
}

/** Grund-Clip (ganzer Körper) und Oberkörper-Clip aus dem Spielerzustand. */
export function chooseAnim(s: AnimInput): { base: AnimClip; upper: AnimClip | null } {
  if (s.dead) return { base: 'Death01', upper: null };
  let base: AnimClip;
  if (!s.grounded) base = s.vy > 0.5 ? 'Jump_Start' : 'Jump_Loop';
  else if (s.crouched) base = s.speed < 0.3 ? 'Crouch_Idle_Loop' : 'Crouch_Fwd_Loop';
  else if (s.speed < 0.3) base = 'Idle_Loop';
  else if (s.speed < 3) base = 'Walk_Loop';
  else base = s.sprint && s.speed > 4 ? 'Sprint_Loop' : 'Jog_Fwd_Loop';
  let upper: AnimClip | null = null;
  if (s.reloading) upper = 'Pistol_Reload';
  else if (s.shotAgo < 0.15) upper = 'Pistol_Shoot';
  else if (s.aiming) upper = 'Pistol_Aim_Neutral';
  else if (s.armed) upper = 'Pistol_Idle_Loop';
  return { base, upper };
}
