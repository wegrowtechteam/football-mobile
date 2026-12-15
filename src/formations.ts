import type { FormationName } from './types';

export interface SlotCoord {
  label: string;
  x: number;
  z: number;
}

export const FORMATIONS: Record<FormationName, SlotCoord[]> = {
  '4-3-3': [
    { label: 'GK', x: 0, z: 0.06 },
    { label: 'LB', x: -0.72, z: 0.25 },
    { label: 'CB', x: -0.26, z: 0.22 },
    { label: 'CB', x: 0.26, z: 0.22 },
    { label: 'RB', x: 0.72, z: 0.25 },
    { label: 'CM', x: -0.45, z: 0.48 },
    { label: 'CM', x: 0.0, z: 0.43 },
    { label: 'CAM', x: 0.45, z: 0.52 },
    { label: 'LW', x: -0.68, z: 0.76 },
    { label: 'ST', x: 0.0, z: 0.84 },
    { label: 'RW', x: 0.68, z: 0.76 },
  ],
  '4-4-2': [
    { label: 'GK', x: 0, z: 0.06 },
    { label: 'LB', x: -0.72, z: 0.24 },
    { label: 'CB', x: -0.26, z: 0.21 },
    { label: 'CB', x: 0.26, z: 0.21 },
    { label: 'RB', x: 0.72, z: 0.24 },
    { label: 'LM', x: -0.72, z: 0.52 },
    { label: 'CM', x: -0.24, z: 0.48 },
    { label: 'CM', x: 0.24, z: 0.48 },
    { label: 'RM', x: 0.72, z: 0.52 },
    { label: 'ST', x: -0.26, z: 0.80 },
    { label: 'ST', x: 0.26, z: 0.80 },
  ],
  '3-5-2': [
    { label: 'GK', x: 0, z: 0.06 },
    { label: 'CB', x: -0.52, z: 0.22 },
    { label: 'CB', x: 0.0, z: 0.20 },
    { label: 'CB', x: 0.52, z: 0.22 },
    { label: 'LWB', x: -0.78, z: 0.50 },
    { label: 'CDM', x: -0.28, z: 0.42 },
    { label: 'CAM', x: 0.0, z: 0.58 },
    { label: 'CDM', x: 0.28, z: 0.42 },
    { label: 'RWB', x: 0.78, z: 0.50 },
    { label: 'ST', x: -0.26, z: 0.82 },
    { label: 'ST', x: 0.26, z: 0.82 },
  ],
  '4-2-3-1': [
    { label: 'GK', x: 0, z: 0.06 },
    { label: 'LB', x: -0.72, z: 0.24 },
    { label: 'CB', x: -0.26, z: 0.21 },
    { label: 'CB', x: 0.26, z: 0.21 },
    { label: 'RB', x: 0.72, z: 0.24 },
    { label: 'CDM', x: -0.28, z: 0.42 },
    { label: 'CDM', x: 0.28, z: 0.42 },
    { label: 'LAM', x: -0.62, z: 0.64 },
    { label: 'CAM', x: 0.0, z: 0.64 },
    { label: 'RAM', x: 0.62, z: 0.64 },
    { label: 'ST', x: 0.0, z: 0.84 },
  ],
  '1-3-4-3': [
    { label: 'GK', x: 0, z: 0.06 },
    { label: 'CB', x: -0.52, z: 0.22 },
    { label: 'CB', x: 0.0, z: 0.20 },
    { label: 'CB', x: 0.52, z: 0.22 },
    { label: 'LM', x: -0.74, z: 0.50 },
    { label: 'CM', x: -0.25, z: 0.48 },
    { label: 'CM', x: 0.25, z: 0.48 },
    { label: 'RM', x: 0.74, z: 0.50 },
    { label: 'LW', x: -0.64, z: 0.78 },
    { label: 'ST', x: 0.0, z: 0.84 },
    { label: 'RW', x: 0.64, z: 0.78 },
  ],
};
