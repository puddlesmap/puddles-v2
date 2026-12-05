import { WELCOME_LAUNCH_CITIES } from './welcomeOnboarding'

/** Neighborhoods that browse with a launch city (same region, not Worth a Drive). */
export const CITY_REGION_ALIASES: Record<string, string> = {
  'Los Altos Hills': 'Los Altos',
}

/**
 * South Peninsula cities shown in Home/Browse location filters.
 * Broader than welcome onboarding’s original four launch cities.
 */
export const SOUTH_PENINSULA_FILTER_CITIES = [
  'Atherton',
  'Los Altos',
  'Menlo Park',
  'Mountain View',
  'Palo Alto',
  'Sunnyvale',
] as const

/** Launch-city name parents pick in Browse. Los Altos Hills maps here. */
export function browseRegionForCity(city: string): string {
  const trimmed = city.trim()
  return CITY_REGION_ALIASES[trimmed] ?? trimmed
}

/** True for South Peninsula filter cities (includes Menlo Park & Atherton). */
export function isLaunchAreaCity(city: string): boolean {
  const region = browseRegionForCity(city)
  return (SOUTH_PENINSULA_FILTER_CITIES as readonly string[]).includes(region)
}

/** Original welcome onboarding four — still used for first-run city prompts. */
export function isWelcomeLaunchCity(city: string): boolean {
  const region = browseRegionForCity(city)
  return (WELCOME_LAUNCH_CITIES as readonly string[]).includes(region)
}

/** Home and Browse location key for published events outside the four core cities. */
export const OTHER_CITIES_FILTER = 'other'

/** Browse location key for the four core launch cities (Home “See more nearby”). */
export const CORE_CITIES_FILTER = 'core'

/** Browse / Admin city chips: Los Altos includes Los Altos Hills. */
export function matchesBrowseCityFilter(eventCity: string, filterCity: string): boolean {
  if (!filterCity || filterCity === 'all' || filterCity === 'nearby') return true
  if (filterCity === OTHER_CITIES_FILTER) return !isLaunchAreaCity(eventCity)
  if (filterCity === CORE_CITIES_FILTER) return isLaunchAreaCity(eventCity)
  if (eventCity === filterCity) return true
  return browseRegionForCity(eventCity) === browseRegionForCity(filterCity)
}
