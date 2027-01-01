// Pure stamina model shared by the player controller and the unit tests.

export const STAMINA = {
  max: 100,
  sprintDrain: 11, // per second while sprinting on land (about 9 s from full)
  swimDrain: 2.5, // per second while swimming normally
  swimSprintDrain: 9,
  regenStill: 22,
  regenMoving: 14,
  regenTreading: 4,
  restDelay: 0.8, // seconds without draining before regen starts
  recoverAt: 35, // winded clears at this level
};

export interface StaminaState {
  value: number;
  winded: boolean;
  rest: number;
}

export interface StaminaInput {
  sprinting: boolean;
  moving: boolean;
  swimming: boolean;
  /** ground speed (m/s): sprint only costs stamina when actually running */
  speed: number;
}

/** Advances stamina by dt. Returns 'winded' on the frame it runs out, 'recovered' when breath is back. */
export function stepStamina(s: StaminaState, dt: number, i: StaminaInput): 'winded' | 'recovered' | null {
  const sprint = i.sprinting && !s.winded;
  let drain = 0;
  if (i.swimming) drain = sprint ? STAMINA.swimSprintDrain : i.moving ? STAMINA.swimDrain : 0;
  else if (sprint && i.speed > 3) drain = STAMINA.sprintDrain;
  if (drain > 0) {
    s.value = Math.max(0, s.value - drain * dt);
    s.rest = 0;
  } else {
    s.rest += dt;
    if (s.rest > STAMINA.restDelay) {
      const r = i.swimming ? STAMINA.regenTreading : i.moving ? STAMINA.regenMoving : STAMINA.regenStill;
      s.value = Math.min(STAMINA.max, s.value + r * dt);
    }
  }
  if (s.value <= 0 && !s.winded) {
    s.winded = true;
    return 'winded';
  }
  if (s.winded && s.value >= STAMINA.recoverAt) {
    s.winded = false;
    return 'recovered';
  }
  return null;
}
