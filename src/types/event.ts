import type { EventSession } from './eventSession'
import type { EventLanguageId } from '../utils/eventLanguages'

export type EventStatus = 'Draft' | 'Published' | 'Hidden' | 'Expired' | 'Cancelled'
export type { EventLanguageId }

export type City =
  | 'Palo Alto'
  | 'Los Altos'
  | 'Los Altos Hills'
  | 'Mountain View'
  | 'Cupertino'
  | 'Redwood City'
  | 'Menlo Park'
  | 'Atherton'
  | 'Sunnyvale'
  | 'San Jose'
  | 'Fremont'
  | 'San Francisco'
  /** Seasonal / Worth a little drive destinations (not Browse city filters). */
  | 'Half Moon Bay'
  | 'Gilroy'
  | 'Morgan Hill'
  | 'Hayward'
  | 'Felton'
  | 'Santa Clara'
  | 'Los Gatos'
  | 'Woodside'
  | 'Livermore'
  | 'Millbrae'
  | 'Portola Valley'
  | 'Pacifica'
  | 'Berkeley'
  | 'Oakland'
  | 'San Rafael'
  | 'Santa Cruz'
  | 'Pescadero'
  | 'Sausalito'
  | 'San Carlos'
  | 'San Mateo'
  | 'Saratoga'
  | 'Campbell'
  | 'Union City'
  | 'Foster City'
  | 'Walnut Creek'
  | 'Calistoga'
  | 'Benicia'
  | 'Santa Rosa'

export type CostLabel = 'Free' | 'Low-cost' | 'Paid' | (string & {})

/** True when the activity is free to attend (not a dollar amount / paid tag). */
export function isFreeCost(cost: string | undefined | null): boolean {
  const value = String(cost ?? '')
    .trim()
    .toLowerCase()
  return !value || value === 'free' || value === '$0' || value === '0'
}
export type ActivityType =
  | 'Stories'
  | 'Music & Movement'
  | 'Arts & Crafts'
  | 'Build & Explore'
  | 'Outdoor'
  | 'Social & Play'
  | 'Classes'
  | 'Festivals & Community'
  | 'Parent & Me'
  | 'Other'

export const ACTIVITY_TYPES: ActivityType[] = [
  'Stories',
  'Music & Movement',
  'Arts & Crafts',
  'Build & Explore',
  'Outdoor',
  'Social & Play',
  'Classes',
  'Festivals & Community',
  'Parent & Me',
  'Other',
]

export interface Event {
  id: string
  title: string
  description: string
  /** Optional parent tips from the Events sheet Tips column. */
  tips?: string
  venue: string
  /** Specific room or area within the venue (sheet column E). */
  room?: string
  address: string
  city: City
  date: string
  startTime: string
  endTime: string
  /**
   * Long-running destinations (pumpkin farms, holiday displays).
   * When set to `seasonal-run`, card/detail use Opens / Open TODAY labels instead of a single-day date.
   * `multi-day` = short festival weekends (e.g. Labor Day Fri–Sun, Moon Festival Sat–Sun).
   */
  scheduleKind?: 'one-time' | 'seasonal-run' | 'multi-day'
  /** Season opening day (YYYY-MM-DD). Defaults to `date` when scheduleKind is seasonal-run. */
  openingDate?: string
  /** Official closing day only — never invent. */
  closingDate?: string
  /** e.g. Daily, Fri–Sun, Weekends — shown on event WHEN as recurrence · hours */
  recurringDaysLabel?: string
  /**
   * Smaller italic caveat under the schedule line on event WHEN
   * (e.g. “Also open weekdays in September & October”). Omit from browse cards / rail.
   */
  scheduleNote?: string
  /**
   * Multi-day festival window label for WHEN (e.g. “During Labor Day weekend”).
   * Shown as “{label} · Sep 5–7” under hours — not in Good to know.
   */
  scheduleWindowLabel?: string
  /**
   * Individual showtimes or dated tour times. When more than one is set, Browse
   * time/date chips match any session, and the card says Multiple performances.
   */
  sessions?: EventSession[]
  ageRange: string
  /** Verified parent-facing recommendation from an official source, e.g. “Best for ages 2–5”. */
  bestFor?: string
  ageMin: number
  ageMax: number
  types: ActivityType[]
  /** Raw labels from the sheet "Category Tags" column. */
  categoryTags: string[]
  /**
   * Confirmed program languages (multi-value). Prefer this over title/description inference.
   * Optional — existing catalog rows omit it and Browse falls back to copy signals.
   */
  languages?: EventLanguageId[]
  cost: CostLabel
  imageUrl: string
  /** Official page (or upload) URL the approved image came from — Admin provenance. */
  imageSourceUrl?: string
  /** How the image was obtained — not a legal clearance claim. */
  imageRights?: 'official_page' | 'host_registry' | 'editor_upload' | 'series_prior' | 'unknown'
  /** Edition year parsed or entered at approve time. */
  imageYear?: string
  /** Organizer or photographer credit line for parent-facing Photo source. */
  imageCredit?: string
  /**
   * What the photo depicts. Attribution alone does not grant reuse permission.
   * Prefer clay fallback over forcing a weak match.
   */
  imageKind?: 'actual_event' | 'previous_edition' | 'official_artwork' | 'venue' | 'fallback'
  eventUrl: string
  verifiedDate: string
  lat: number
  lng: number
  /** Editorial/admin decision — editable in admin dashboard. */
  status: EventStatus
  /** Hello Fall / Halloween close-to-home pick. Unset falls back to collection membership. */
  isSeasonal?: boolean
  /** Worth a little drive / out of core cities. Unset falls back to `seasonal-drive-` IDs. */
  isRegional?: boolean
  /** Computed: event date/time has passed. Read-only in admin. */
  isPast: boolean
  /** Computed: Status = Published AND Is Past = FALSE. Public website gate. Read-only in admin. */
  isLive: boolean
  /**
   * Previous date when an editor confirmed this same event moved.
   * Shown until the new date has passed. A new occurrence does not set this.
   */
  rescheduledFrom?: string
  /**
   * Previous venue name when an editor confirmed a location change.
   * Parent UI shows a location-updated notice until cleared.
   */
  locationChangedFrom?: string
}

export type DayFilter = 'today' | 'tomorrow' | 'weekend' | 'anytime'
export type TimeFilter = 'any' | 'morning' | 'after-lunch' | 'late-afternoon' | 'evening'
export type { AgeFilter } from '../utils/ageRange'
export type { EventSession } from './eventSession'
