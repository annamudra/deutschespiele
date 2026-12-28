import {
  Zap,
  Layers,
  Target,
  Stethoscope,
  Atom,
  Flame,
  ChevronsUp,
  Gamepad2,
  Scale,
  TrainFront,
  FlaskConical,
  ArrowLeftRight,
} from 'lucide-react';
import { LEVELS } from './levels';

export const GAMES = [
  { id: 'swipe', category: 'grammar', icon: Flame, color: '#fb923c', bg: 'rgba(251, 146, 60, 0.14)' },
  { id: 'turm', category: 'arcade', icon: ChevronsUp, color: '#2dd4bf', bg: 'rgba(45, 212, 191, 0.14)' },
  { id: 'snake', category: 'arcade', icon: Gamepad2, color: '#a3e635', bg: 'rgba(163, 230, 53, 0.14)' },
  { id: 'artikel', category: 'arcade', icon: Target, color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.14)' },
  { id: 'chirurg', category: 'grammar', icon: Stethoscope, color: '#fb7185', bg: 'rgba(251, 113, 133, 0.14)' },
  { id: 'prefix', category: 'vocab', icon: Atom, color: '#f472b6', bg: 'rgba(244, 114, 182, 0.14)' },
  { id: 'duel', category: 'grammar', icon: Zap, color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.14)' },
  { id: 'matrix', category: 'vocab', icon: Layers, color: '#34d399', bg: 'rgba(52, 211, 153, 0.14)' },
  { id: 'kasus', category: 'grammar', icon: Scale, color: '#818cf8', bg: 'rgba(129, 140, 248, 0.15)' },
  { id: 'satz', category: 'grammar', icon: TrainFront, color: '#22d3ee', bg: 'rgba(34, 211, 238, 0.14)' },
  { id: 'alchemie', category: 'vocab', icon: FlaskConical, color: '#c084fc', bg: 'rgba(192, 132, 252, 0.14)' },
  { id: 'stil', category: 'vocab', icon: ArrowLeftRight, color: '#e879f9', bg: 'rgba(232, 121, 249, 0.14)' },
];

export const GAME_IDS = GAMES.map((g) => g.id);
export const VALID_VIEWS = new Set([...GAME_IDS, 'mistakes', 'mix', 'dictionary']);
export const VALID_LEVELS = new Set(Object.keys(LEVELS));

export const CATEGORIES = [
  { id: 'all', labelKey: 'home.filterAll' },
  { id: 'grammar', labelKey: 'home.filterGrammar' },
  { id: 'vocab', labelKey: 'home.filterVocab' },
  { id: 'arcade', labelKey: 'home.filterArcade' },
];
