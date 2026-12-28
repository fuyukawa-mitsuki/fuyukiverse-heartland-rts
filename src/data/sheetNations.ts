import { BlocId } from './factions';

export type PowerTier = 'great_power' | 'secondary_power' | 'major_power' | 'minor_power';

export interface SheetNationSeed {
  id: string;
  nameEn: string;
  shortEn: string;
  capitalId: string;
  capitalName: string;
  lon: number;
  lat: number;
  regime: string;
  tier: PowerTier;
  blocId: BlocId;
  color: string;
  personnel: number;
  pwrIndx: number;
  armyPwr: number;
  navyPwr: number;
}

/**
 * All 54 canonical 1935 nations from "FuyukiVerse A003 Season 6 | Entity Stats"
 * (Politics & Military Equipment sheets).
 */
export const SHEET_NATIONS: SheetNationSeed[] = [
  // === GREAT POWERS (8) ===
  { id: 'GBR', nameEn: 'United Kingdom of Great Britain and Ireland', shortEn: 'Britain', capitalId: 'london', capitalName: 'London', lon: -0.12, lat: 51.51, regime: 'Constitutional Monarchy', tier: 'great_power', blocId: 'ATO', color: '#C94A4A', personnel: 1000350, pwrIndx: 2688193, armyPwr: 795756, navyPwr: 1642500 },
  { id: 'RUS', nameEn: 'Russian Federation', shortEn: 'Russia', capitalId: 'petrograd', capitalName: 'Petrograd', lon: 30.33, lat: 59.93, regime: 'Federal Presidential Republic', tier: 'great_power', blocId: 'EURASIAN_UNION', color: '#2E7D52', personnel: 1846500, pwrIndx: 2824028, armyPwr: 2293503, navyPwr: 397150 },
  { id: 'FRA', nameEn: 'French Republic', shortEn: 'France', capitalId: 'paris', capitalName: 'Paris', lon: 2.35, lat: 48.86, regime: 'Parliamentary Republic', tier: 'great_power', blocId: 'ATO', color: '#3B6FD4', personnel: 895125, pwrIndx: 1736636, armyPwr: 849005, navyPwr: 759725 },
  { id: 'DEU', nameEn: 'German Reich', shortEn: 'Germany', capitalId: 'berlin', capitalName: 'Berlin', lon: 13.4, lat: 52.52, regime: 'Parliamentary Republic', tier: 'great_power', blocId: 'ATO', color: '#5B6777', personnel: 962025, pwrIndx: 1772361, armyPwr: 1093504, navyPwr: 563575 },
  { id: 'USA', nameEn: 'United States of America', shortEn: 'USA', capitalId: 'washington', capitalName: 'Washington D.C.', lon: -77.04, lat: 38.91, regime: 'Federal Presidential Republic', tier: 'great_power', blocId: 'NON_ALIGNED', color: '#1D6FA5', personnel: 885725, pwrIndx: 2146512, armyPwr: 769506, navyPwr: 1168600 },
  { id: 'JPN', nameEn: 'Empire of Japan', shortEn: 'Japan', capitalId: 'tokyo', capitalName: 'Tokyo', lon: 139.69, lat: 35.69, regime: 'Military Dictatorship', tier: 'great_power', blocId: 'AUF', color: '#E05A2B', personnel: 914750, pwrIndx: 2159341, armyPwr: 754504, navyPwr: 1295900 },
  { id: 'ITA', nameEn: 'Kingdom of Italy', shortEn: 'Italy', capitalId: 'rome', capitalName: 'Rome', lon: 12.49, lat: 41.9, regime: 'Constitutional Monarchy', tier: 'great_power', blocId: 'TREATY_OF_ROME', color: '#65A30D', personnel: 606950, pwrIndx: 1172691, armyPwr: 589503, navyPwr: 519000 },
  { id: 'CHI', nameEn: 'Chinese Empire', shortEn: 'China', capitalId: 'nanjing', capitalName: 'Nanjing', lon: 118.8, lat: 32.06, regime: 'Semi-Constitutional Monarchy', tier: 'great_power', blocId: 'NON_ALIGNED', color: '#D4A017', personnel: 1161925, pwrIndx: 1966459, armyPwr: 1389003, navyPwr: 487800 },

  // === SECONDARY POWERS (12) ===
  { id: 'CAN', nameEn: 'Dominion of Canada', shortEn: 'Canada', capitalId: 'ottawa', capitalName: 'Ottawa', lon: -75.7, lat: 45.42, regime: 'Federal Constitutional Monarchy', tier: 'secondary_power', blocId: 'ATO', color: '#E11D48', personnel: 534350, pwrIndx: 1064192, armyPwr: 519079, navyPwr: 352125 },
  { id: 'IND', nameEn: 'Federal Republic of India', shortEn: 'India', capitalId: 'delhi', capitalName: 'Delhi', lon: 77.21, lat: 28.61, regime: 'Federal Parliamentary Republic', tier: 'secondary_power', blocId: 'IFN', color: '#F59E0B', personnel: 703550, pwrIndx: 1289940, armyPwr: 762077, navyPwr: 317700 },
  { id: 'AUS', nameEn: 'Commonwealth of Australia', shortEn: 'Australia', capitalId: 'canberra', capitalName: 'Canberra', lon: 149.13, lat: -35.28, regime: 'Federal Constitutional Monarchy', tier: 'secondary_power', blocId: 'IFN', color: '#0284C7', personnel: 408850, pwrIndx: 829092, armyPwr: 424579, navyPwr: 255848 },
  { id: 'POL', nameEn: 'Republic of Poland', shortEn: 'Poland', capitalId: 'warsaw', capitalName: 'Warsaw', lon: 21.01, lat: 52.23, regime: 'Parliamentary Republic', tier: 'secondary_power', blocId: 'EURASIAN_UNION', color: '#10B981', personnel: 522113, pwrIndx: 850894, armyPwr: 635178, navyPwr: 70875 },
  { id: 'BNL', nameEn: 'United Kingdom of Belgian and the Netherlands', shortEn: 'Benelux', capitalId: 'antwerp', capitalName: 'Antwerp', lon: 4.4, lat: 51.22, regime: 'Federal Constitutional Monarchy', tier: 'secondary_power', blocId: 'NON_ALIGNED', color: '#7C3AED', personnel: 274600, pwrIndx: 617654, armyPwr: 238278, navyPwr: 255960 },
  { id: 'MEX', nameEn: 'Mexican Empire', shortEn: 'Mexico', capitalId: 'mexico_city', capitalName: 'Mexico City', lon: -99.13, lat: 19.43, regime: 'Absolute Monarchy', tier: 'secondary_power', blocId: 'NON_ALIGNED', color: '#166534', personnel: 361850, pwrIndx: 1017891, armyPwr: 637540, navyPwr: 192330 },
  { id: 'BRZ', nameEn: 'Republic of the United States of Brazil', shortEn: 'Brazil', capitalId: 'brazilia', capitalName: 'Brazilia', lon: -47.9, lat: -15.79, regime: 'Federal Presidential Republic', tier: 'secondary_power', blocId: 'NON_ALIGNED', color: '#16A34A', personnel: 378675, pwrIndx: 702347, armyPwr: 434028, navyPwr: 159975 },
  { id: 'BOL', nameEn: 'State of Bolivia', shortEn: 'Bolivia', capitalId: 'la_paz', capitalName: 'La Paz', lon: -68.15, lat: -16.5, regime: 'Dictatorship', tier: 'secondary_power', blocId: 'NON_ALIGNED', color: '#CA8A04', personnel: 355825, pwrIndx: 845234, armyPwr: 704028, navyPwr: 38205 },
  { id: 'ZAF', nameEn: 'Union of South Africa', shortEn: 'South Africa', capitalId: 'cape_town', capitalName: 'Cape Town', lon: 18.42, lat: -33.92, regime: 'Parliamentary Republic', tier: 'secondary_power', blocId: 'IFN', color: '#B45309', personnel: 252975, pwrIndx: 502173, armyPwr: 295166, navyPwr: 92820 },
  { id: 'TUR', nameEn: 'Republic of Turkey', shortEn: 'Turkey', capitalId: 'constantinople', capitalName: 'Constantinople', lon: 28.98, lat: 41.01, regime: 'Presidential Republic', tier: 'secondary_power', blocId: 'EURASIAN_UNION', color: '#059669', personnel: 249825, pwrIndx: 480734, armyPwr: 269665, navyPwr: 106633 },
  { id: 'ESP', nameEn: 'Spanish State', shortEn: 'Spain', capitalId: 'madrid', capitalName: 'Madrid', lon: -3.7, lat: 40.42, regime: 'Dictatorship', tier: 'secondary_power', blocId: 'TREATY_OF_ROME', color: '#A16207', personnel: 238250, pwrIndx: 446666, armyPwr: 269665, navyPwr: 85935 },
  { id: 'THA', nameEn: 'Kingdom of Thailand', shortEn: 'Thailand', capitalId: 'bangkok', capitalName: 'Bangkok', lon: 100.5, lat: 13.75, regime: 'Constitutional Monarchy', tier: 'secondary_power', blocId: 'NON_ALIGNED', color: '#4F46E5', personnel: 238250, pwrIndx: 446666, armyPwr: 269665, navyPwr: 85935 },

  // === MAJOR POWERS (21) ===
  { id: 'UCA', nameEn: 'United States of Central America', shortEn: 'Central America', capitalId: 'tegucigalpa', capitalName: 'Tegucigalpa', lon: -87.21, lat: 14.07, regime: 'Presidential Republic', tier: 'major_power', blocId: 'NON_ALIGNED', color: '#0891B2', personnel: 88713, pwrIndx: 201969, armyPwr: 77459, navyPwr: 73908 },
  { id: 'CAR', nameEn: 'Federal Republic of the Caribbean', shortEn: 'Caribbean', capitalId: 'santo_domingo', capitalName: 'Santo Domingo', lon: -69.9, lat: 18.48, regime: 'Federal Presidential Republic', tier: 'major_power', blocId: 'NON_ALIGNED', color: '#0E7490', personnel: 79113, pwrIndx: 167719, armyPwr: 72359, navyPwr: 49895 },
  { id: 'NOR', nameEn: 'Nordic Federation', shortEn: 'Nordic Fed.', capitalId: 'oslo', capitalName: 'Oslo', lon: 10.75, lat: 59.91, regime: 'Federal Constitutional Monarchy', tier: 'major_power', blocId: 'ATO', color: '#1E40AF', personnel: 130763, pwrIndx: 332607, armyPwr: 179778, navyPwr: 75353 },
  { id: 'SWE', nameEn: 'Kingdom of Sweden', shortEn: 'Sweden', capitalId: 'stockholm', capitalName: 'Stockholm', lon: 18.06, lat: 59.33, regime: 'Constitutional Monarchy', tier: 'major_power', blocId: 'NON_ALIGNED', color: '#1D4ED8', personnel: 145163, pwrIndx: 318207, armyPwr: 186153, navyPwr: 56738 },
  { id: 'CHE', nameEn: 'Swiss Confederation', shortEn: 'Switzerland', capitalId: 'bern', capitalName: 'Bern', lon: 7.45, lat: 46.95, regime: 'Confederal Presidential Republic', tier: 'major_power', blocId: 'NON_ALIGNED', color: '#DC2626', personnel: 124350, pwrIndx: 205979, armyPwr: 156603, navyPwr: 1630 },
  { id: 'HUN', nameEn: 'Republic of Hungary', shortEn: 'Hungary', capitalId: 'budapest', capitalName: 'Budapest', lon: 19.04, lat: 47.5, regime: 'Confederal Presidential Republic', tier: 'major_power', blocId: 'TREATY_OF_ROME', color: '#9A3412', personnel: 210325, pwrIndx: 362235, armyPwr: 277803, navyPwr: 3260 },
  { id: 'BIH', nameEn: 'Bosnian Republic', shortEn: 'Bosnia', capitalId: 'sarajevo', capitalName: 'Sarajevo', lon: 18.41, lat: 43.86, regime: 'Satellite Regime', tier: 'major_power', blocId: 'TREATY_OF_ROME', color: '#6D28D9', personnel: 42163, pwrIndx: 69581, armyPwr: 51303, navyPwr: 0 },
  { id: 'SRB', nameEn: 'Republic of Serbia', shortEn: 'Serbia', capitalId: 'belgrade', capitalName: 'Belgrade', lon: 20.46, lat: 44.79, regime: 'Satellite Regime', tier: 'major_power', blocId: 'TREATY_OF_ROME', color: '#7E22CE', personnel: 42163, pwrIndx: 69581, armyPwr: 51303, navyPwr: 0 },
  { id: 'GRC', nameEn: 'Kingdom of Greece', shortEn: 'Greece', capitalId: 'athens', capitalName: 'Athens', lon: 23.73, lat: 37.98, regime: 'Constitutional Monarchy', tier: 'major_power', blocId: 'EURASIAN_UNION', color: '#0284C7', personnel: 77563, pwrIndx: 144281, armyPwr: 85203, navyPwr: 25860 },
  { id: 'BGR', nameEn: 'Republic of Bulgaria', shortEn: 'Bulgaria', capitalId: 'sofia', capitalName: 'Sofia', lon: 23.32, lat: 42.7, regime: 'Parliamentary Republic', tier: 'major_power', blocId: 'EURASIAN_UNION', color: '#15803D', personnel: 77563, pwrIndx: 144281, armyPwr: 85203, navyPwr: 25860 },
  { id: 'ROU', nameEn: 'Kingdom of Romania', shortEn: 'Romania', capitalId: 'bucharest', capitalName: 'Bucharest', lon: 26.1, lat: 44.43, regime: 'Constitutional Monarchy', tier: 'major_power', blocId: 'EURASIAN_UNION', color: '#D97706', personnel: 121500, pwrIndx: 223703, armyPwr: 145203, navyPwr: 25860 },
  { id: 'FIN', nameEn: 'Republic of Finland', shortEn: 'Finland', capitalId: 'helsinki', capitalName: 'Helsinki', lon: 24.94, lat: 60.17, regime: 'Parliamentary Republic', tier: 'major_power', blocId: 'EURASIAN_UNION', color: '#0369A1', personnel: 114925, pwrIndx: 270935, armyPwr: 169203, navyPwr: 38820 },
  { id: 'PRT', nameEn: 'Republic of Portugal', shortEn: 'Portugal', capitalId: 'lisbon', capitalName: 'Lisbon', lon: -9.14, lat: 38.72, regime: 'Parliamentary Republic', tier: 'major_power', blocId: 'ATO', color: '#047857', personnel: 103200, pwrIndx: 202853, armyPwr: 96903, navyPwr: 54980 },
  { id: 'MNG', nameEn: 'Mongolian State', shortEn: 'Mongolia', capitalId: 'ulaanbaatar', capitalName: 'Ulaanbaatar', lon: 106.92, lat: 47.92, regime: 'Parliamentary Republic', tier: 'major_power', blocId: 'AUF', color: '#D97706', personnel: 38400, pwrIndx: 57002, armyPwr: 45602, navyPwr: 0 },
  { id: 'MMR', nameEn: 'Union of Burma', shortEn: 'Burma', capitalId: 'yangon', capitalName: 'Yangon', lon: 96.15, lat: 16.84, regime: 'Parliamentary Republic', tier: 'major_power', blocId: 'IFN', color: '#0D9488', personnel: 92750, pwrIndx: 169489, armyPwr: 96602, navyPwr: 33940 },
  { id: 'INC', nameEn: 'Indochina Union', shortEn: 'Indochina', capitalId: 'hue', capitalName: 'Hue', lon: 107.59, lat: 16.46, regime: 'Constitutional Monarchy', tier: 'major_power', blocId: 'NON_ALIGNED', color: '#B91C1C', personnel: 149500, pwrIndx: 261928, armyPwr: 159002, navyPwr: 40440 },
  { id: 'MYS', nameEn: 'Federation of Malaya', shortEn: 'Malaya', capitalId: 'malacca', capitalName: 'Malacca', lon: 102.25, lat: 2.19, regime: 'Federal Constitutional Monarchy', tier: 'major_power', blocId: 'IFN', color: '#0F766E', personnel: 95525, pwrIndx: 178459, armyPwr: 96603, navyPwr: 40440 },
  { id: 'PAL', nameEn: 'Federal Republic of Palestine', shortEn: 'Palestine', capitalId: 'jerusalem', capitalName: 'Jerusalem', lon: 35.21, lat: 31.77, regime: 'Federal Presidential Republic', tier: 'major_power', blocId: 'IFN', color: '#0891B2', personnel: 90138, pwrIndx: 163075, armyPwr: 102603, navyPwr: 24320 },
  { id: 'HEJ', nameEn: 'United Kingdom of Hejaz and Nejd', shortEn: 'Hejaz-Nejd', capitalId: 'jeddah', capitalName: 'Jeddah', lon: 39.19, lat: 21.49, regime: 'Federal Monarchy', tier: 'major_power', blocId: 'NON_ALIGNED', color: '#047857', personnel: 41538, pwrIndx: 95599, armyPwr: 43802, navyPwr: 29140 },
  { id: 'IRQ', nameEn: 'Republic of Mesopotamia', shortEn: 'Mesopotamia', capitalId: 'baghdad', capitalName: 'Baghdad', lon: 44.36, lat: 33.31, regime: 'Presidential Republic', tier: 'major_power', blocId: 'EURASIAN_UNION', color: '#15803D', personnel: 80075, pwrIndx: 154871, armyPwr: 99002, navyPwr: 17820 },
  { id: 'IRN', nameEn: 'Sublime State of Iran', shortEn: 'Iran', capitalId: 'tehran', capitalName: 'Tehran', lon: 51.39, lat: 35.69, regime: 'Constitutional Monarchy', tier: 'major_power', blocId: 'NON_ALIGNED', color: '#9333EA', personnel: 116263, pwrIndx: 266731, armyPwr: 144602, navyPwr: 51720 },

  // === MINOR POWERS (13) ===
  { id: 'AFG', nameEn: 'Republic of Afghanistan', shortEn: 'Afghanistan', capitalId: 'kabul', capitalName: 'Kabul', lon: 69.17, lat: 34.53, regime: 'Theocratic', tier: 'minor_power', blocId: 'EURASIAN_UNION', color: '#78716C', personnel: 36000, pwrIndx: 112500, armyPwr: 90000, navyPwr: 0 },
  { id: 'NPL', nameEn: 'Kingdom of Nepal', shortEn: 'Nepal', capitalId: 'kathmandu', capitalName: 'Kathmandu', lon: 85.32, lat: 27.71, regime: 'Theocratic Kingdom', tier: 'minor_power', blocId: 'NON_ALIGNED', color: '#BE123C', personnel: 24000, pwrIndx: 120000, armyPwr: 96000, navyPwr: 0 },
  { id: 'BTN', nameEn: 'Kingdom of Bhutan', shortEn: 'Bhutan', capitalId: 'thimphu', capitalName: 'Thimphu', lon: 89.64, lat: 27.47, regime: 'Theocratic Kingdom', tier: 'minor_power', blocId: 'NON_ALIGNED', color: '#EA580C', personnel: 4800, pwrIndx: 10500, armyPwr: 8400, navyPwr: 0 },
  { id: 'CRI', nameEn: 'First Republic of Costa Rica', shortEn: 'Costa Rica', capitalId: 'san_jose', capitalName: 'San Jose', lon: -84.09, lat: 9.93, regime: 'Presidential Republic', tier: 'minor_power', blocId: 'NON_ALIGNED', color: '#0369A1', personnel: 11550, pwrIndx: 17765, armyPwr: 9602, navyPwr: 3260 },
  { id: 'PAN', nameEn: 'Republic of Panama', shortEn: 'Panama', capitalId: 'panama_city', capitalName: 'Panama City', lon: -79.52, lat: 8.98, regime: 'Presidential Republic', tier: 'minor_power', blocId: 'NON_ALIGNED', color: '#2563EB', personnel: 15750, pwrIndx: 31915, armyPwr: 9602, navyPwr: 14580 },
  { id: 'COL', nameEn: 'Republic of Colombia', shortEn: 'Colombia', capitalId: 'bogota', capitalName: 'Bogota', lon: -74.07, lat: 4.71, regime: 'Presidential Republic', tier: 'minor_power', blocId: 'NON_ALIGNED', color: '#CA8A04', personnel: 69138, pwrIndx: 141463, armyPwr: 72453, navyPwr: 37180 },
  { id: 'VEN', nameEn: 'United States of Venezuela', shortEn: 'Venezuela', capitalId: 'caracas', capitalName: 'Caracas', lon: -66.9, lat: 10.48, regime: 'Federal Presidential Republic', tier: 'minor_power', blocId: 'NON_ALIGNED', color: '#B45309', personnel: 37950, pwrIndx: 80678, armyPwr: 34052, navyPwr: 29140 },
  { id: 'ECU', nameEn: 'Republic of Ecuador', shortEn: 'Ecuador', capitalId: 'quito', capitalName: 'Quito', lon: -78.47, lat: -0.18, regime: 'Presidential Republic', tier: 'minor_power', blocId: 'NON_ALIGNED', color: '#A16207', personnel: 1950, pwrIndx: 5765, armyPwr: 2, navyPwr: 3260 },
  { id: 'CHL', nameEn: 'Republic of Chile', shortEn: 'Chile', capitalId: 'santiago', capitalName: 'Santiago', lon: -70.66, lat: -33.45, regime: 'Corporation State', tier: 'minor_power', blocId: 'NON_ALIGNED', color: '#B91C1C', personnel: 107925, pwrIndx: 254260, armyPwr: 108903, navyPwr: 77580 },
  { id: 'ARG', nameEn: 'Argentine Republic', shortEn: 'Argentina', capitalId: 'buenos_aires', capitalName: 'Buenos Aires', lon: -58.38, lat: -34.6, regime: 'Presidential Republic', tier: 'minor_power', blocId: 'NON_ALIGNED', color: '#38BDF8', personnel: 31350, pwrIndx: 55916, armyPwr: 24003, navyPwr: 19380 },
  { id: 'URY', nameEn: 'Eastern Republic of Uruguay', shortEn: 'Uruguay', capitalId: 'montevideo', capitalName: 'Montevideo', lon: -56.16, lat: -34.9, regime: 'Presidential Republic', tier: 'minor_power', blocId: 'NON_ALIGNED', color: '#0284C7', personnel: 28350, pwrIndx: 48141, armyPwr: 33903, navyPwr: 3260 },
  { id: 'PRY', nameEn: 'Autonomous Communities of Paraguay', shortEn: 'Paraguay', capitalId: 'asuncion', capitalName: 'Asuncion', lon: -57.58, lat: -25.26, regime: 'Autonomous Communities', tier: 'minor_power', blocId: 'NON_ALIGNED', color: '#15803D', personnel: 0, pwrIndx: 0, armyPwr: 0, navyPwr: 0 },
  { id: 'NZL', nameEn: 'Dominion of New Zealand', shortEn: 'New Zealand', capitalId: 'wellington', capitalName: 'Wellington', lon: 174.78, lat: -41.29, regime: 'Constitutional Monarchy', tier: 'minor_power', blocId: 'IFN', color: '#0E7490', personnel: 46063, pwrIndx: 105733, armyPwr: 43204, navyPwr: 29120 },
];
