import type { CharId, Effects, GameState, Season } from '../game/state';
import type { LocId, V2 } from './map';

export type Speaker =
  | CharId
  | 'nani'
  | 'krishok'
  | 'jele'
  | 'contractor'
  | 'dudok'
  | 'bolta'
  | 'hashem'
  | 'villager'
  | 'presiding'
  | 'narrator'
  | 'teacher'
  | 'kerani'
  | 'boy'
  | 'elder';

export interface Line {
  s: Speaker;
  bn: string;
  en: string;
  /** Voice clip id. Filled in automatically by the story index (dialogId_index). */
  v?: string;
}

export interface Choice {
  bn: string;
  en: string;
  fx?: Effects;
  flags?: string[];
  promise?: string;
  reply?: Line[];
}

export interface Dialog {
  id: string;
  lines: Line[];
  choices?: Choice[];
  after?: Line[];
}

export type Place = LocId | V2;

export interface Setup {
  time?: number;
  season?: Season;
  rain?: number;
  fog?: number;
  flood?: number;
  crowd?: 'none' | 'bazar' | 'rally' | 'kendro' | 'michil' | 'cha';
  spawnAt?: Place;
}

export interface Done {
  fx?: Effects;
  flags?: string[];
  note?: string;
  unlock?: CharId[];
  build?: string[];
  time?: number;
}

export type MinigameId = 'speech' | 'budget' | 'ballot' | 'line' | 'stealth' | 'live' | 'count';
export type InteractKind = 'poster' | 'rumor' | 'file' | 'receipt' | 'relief' | 'nomination' | 'bed' | 'inaugurate' | 'goat' | 'visit';

interface Base {
  id: string;
  text: { bn: string; en: string };
  as?: CharId;
  when?: (s: GameState) => boolean;
  setup?: Setup;
  intro?: Dialog;
  arrive?: Dialog;
  outro?: Dialog;
  done?: Done;
}

export type Objective =
  | (Base & { kind: 'goto'; at: Place; r?: number })
  | (Base & { kind: 'talk'; npc: Speaker; at: Place; dialog: Dialog })
  | (Base & { kind: 'cutscene'; at: Place; dialog: Dialog })
  | (Base & { kind: 'fight'; at: Place; enemies: number; allies?: number; boss?: boolean })
  | (Base & {
      kind: 'interact';
      what: InteractKind;
      spots: 'posters' | 'rumors' | 'projects' | 'relief' | 'visit' | Place[];
      timeLimit?: number;
    })
  | (Base & { kind: 'drive'; vehicle: 'van' | 'rickshaw'; start: Place; route: Place[]; music?: 'miking' | 'song' })
  | (Base & { kind: 'escape'; to: Place; time: number })
  | (Base & { kind: 'follow'; route: Place[]; radius: number })
  | (Base & { kind: 'minigame'; game: MinigameId; at: Place; hard?: boolean });

export interface Chapter {
  n: number;
  title: { bn: string; en: string };
  tagline: { bn: string; en: string };
  season: Season;
  objectives: Objective[];
}
