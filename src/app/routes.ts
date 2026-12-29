/** Stable route table. Top-level and contextual navigation live in navigation.ts. */
import type { AircraftId, AircraftRole } from '../data/types';
import type { PageFactory } from './page';

export interface RouteDef {
  path: string;          // '#/<path>'
  aliases?: readonly string[];
  label: string;         // nav label
  title: string;         // one-line purpose, shown as nav tooltip and hangar card
  load: () => Promise<{ default: PageFactory }>;
  /** Jet roles this route teaches; default ['fighter']. The picker and the role gate (roleGate.ts) read it. */
  roles?: readonly AircraftRole[];
  /** Only these jets, when the route teaches one jet's cockpit (Shkval & Vikhr: the Su-25T). Default: every jet of the roles. */
  jets?: readonly AircraftId[];
  /** The page re-renders on a units change itself (it subscribes to the store), so the router keeps it mounted. */
  liveUnits?: boolean;
}

export const ROUTES: RouteDef[] = [
  { path: 'hangar', aliases: ['learn'], label: 'Learn', title: 'Follow a lesson path for your selected aircraft', load: () => import('../pages/hangar/index'), roles: ['fighter', 'attack'] },
  { path: 'progress', label: 'Progress', title: 'Review completed lessons and continue learning across all aircraft', load: () => import('../pages/progress/index'), roles: ['fighter', 'attack'] },
  { path: 'practice', label: 'Practice', title: 'Explore the labs and practise at your own pace', load: () => import('../pages/practice/index') },
  { path: 'radar', label: 'Radar', title: 'See the scan volume in 3D: azimuth, bars, elevation, and why you miss contacts', load: () => import('../pages/radar-lab/index') },
  { path: 'tws', label: 'TWS', title: 'Track while scan: several missiles, several targets, no lock warning', load: () => import('../pages/tws/index') },
  { path: 'missiles', label: 'Missiles', title: 'Launch zones: how altitude, speed and target aspect change range', load: () => import('../pages/missile-lab/index') },
  { path: 'defense', label: 'Defense', title: 'Beat an incoming missile: notch, chaff, drag and timing', load: () => import('../pages/defense/index') },
  { path: 'flight-ops', label: 'Pattern & landing', title: 'Fly the overhead break, configure, hold on-speed AoA and land in the zone', load: () => import('../pages/flight-ops/index'), liveUnits: true },
  { path: 'merge', label: 'Merge & guns', title: 'Close combat: corner speed, pursuit, the merge, one vs two circle, yo-yo, guns, and a fighting AI', load: () => import('../pages/merge/index'), liveUnits: true },
  { path: 'strike', label: 'Shkval & Vikhr', title: 'Su-25T: find, lock and lase with the Shkval, fire Vikhrs, fly a rocket CCIP pass', load: () => import('../pages/strike/index'), liveUnits: true, roles: ['attack'], jets: ['su25t'] },
  { path: 'tgp', label: 'Targeting pod & Mavericks', title: 'A-10C II: SOI and SPI, slew and track with the Litening pod, lase, find a laser spot, lock and fire Mavericks, laser-guided bombs and rockets', load: () => import('../pages/tgp/index'), liveUnits: true, roles: ['attack'], jets: ['a10c'] },
  { path: 'cas', label: 'CAS & JTAC', title: 'Su-25T and A-10C II: work the JTAC on the radio, copy the 9-line, find the mark or the laser, attack only when cleared hot', load: () => import('../pages/cas/index'), liveUnits: true, roles: ['attack'] },
  { path: 'jdam', label: 'JDAM', title: 'F/A-18C: prepare a GBU-38, designate a TOO target and practise manual delivery', load: () => import('../pages/jdam/index'), liveUnits: true, jets: ['fa18c'] },
  { path: 'atflir', label: 'ATFLIR', title: 'F/A-18C: assign TDC, find and designate a target, use SCENE and AUTO, and recover a track', load: () => import('../pages/atflir/index'), liveUnits: true, jets: ['fa18c'] },
  { path: 'harm', label: 'HARM & SEAD', title: 'F/A-18C: know the SAM radars, see how a HARM flies, fire it in SP, TOO and PB, and shoot back with Pullback', load: () => import('../pages/harm/index'), liveUnits: true, jets: ['fa18c'] },
  { path: 'rwr', label: 'RWR', title: 'Read your warning receiver: who is searching, locking, launching', load: () => import('../pages/rwr-trainer/index') },
  { path: 'sortie', label: 'Sortie', title: 'Fly a full BVR engagement against AI that shoots back, then debrief it', load: () => import('../pages/sortie/index') },
  { path: 'reference', label: 'Reference', title: 'Key bindings, HOTAS and step-by-step procedures for your jet', load: () => import('../pages/reference/index'), roles: ['fighter', 'attack'] },
  { path: 'models', label: '3D models', title: 'Every 3D model the app ships at true size: check the shape and compare two side by side', load: () => import('../pages/models/index'), roles: ['fighter', 'attack'] },
];

export function routeFor(path: string): RouteDef {
  return ROUTES.find(r => r.path === path || r.aliases?.includes(path)) ?? ROUTES[0]!;
}
