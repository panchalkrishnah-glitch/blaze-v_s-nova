export type WeatherMode = 'calm' | 'breezy' | 'storm_gusts' | 'sandstorm';

export interface WeatherMeta {
  id: WeatherMode;
  name: string;
  gustMultiplier: number;
  description: string;
}

export const WEATHER_ORDER: readonly WeatherMode[] = ['calm', 'breezy', 'storm_gusts', 'sandstorm'];

export const WEATHER_MODES: Record<WeatherMode, WeatherMeta> = {
  calm: {
    id: 'calm',
    name: 'Calm Breeze',
    gustMultiplier: 0.15,
    description: 'Steady gentle air with minimal wind shift',
  },
  breezy: {
    id: 'breezy',
    name: 'Normal Wind',
    gustMultiplier: 1.0,
    description: 'Standard predictable arena wind',
  },
  storm_gusts: {
    id: 'storm_gusts',
    name: 'Storm Gusts',
    gustMultiplier: 1.75,
    description: 'Wild mid-flight gusts that test your arc judgment',
  },
  sandstorm: {
    id: 'sandstorm',
    name: 'Sandstorm',
    gustMultiplier: 2.2,
    description: 'Heavy swirling dust and intense wind turbulence',
  },
};
