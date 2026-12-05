import type { Event } from '../types/event'
import { ALL_EVENTS, getPublicEventsFromCatalog } from './events'
import seasonalCurationOverrides from './seasonal-curation-overrides.json'
import { zonedCalendarDate } from '../utils/dates'
import { collapseSoftDuplicateEvents } from '../utils/eventDuplicates'
import { sortSeasonalDiscoveryEvents } from '../utils/formatSeasonalSchedule'

export type SeasonalCollectionSlug = 'hello-fall' | 'halloween-with-little-ones' | 'holiday-magic'

export interface SeasonalAccent {
  /** Month / theme eyebrow label color */
  eyebrow: string
  background: string
  border: string
  glow: string
  /** Home band title — defaults to charcoal in CSS */
  title?: string
  /** Home band description — defaults to muted in CSS */
  description?: string
  /** Home band header CTA — defaults to charcoal in CSS */
  cta?: string
}

export interface SeasonalCollection {
  slug: SeasonalCollectionSlug
  title: string
  subtitle: string
  description: string
  /** Short line under the module title on Home */
  moduleTagline: string
  ctaLabel: string
  timingLabel: string
  /** Decorative emoji for the module header */
  decor: [string, string, string]
  /** Clay seasonal illustration (public/seasonal) */
  illustrationSrc: string
  /** Pastel accent for the module shell + eyebrow */
  accent: SeasonalAccent
  /**
   * Home carousel picks with editorial date windows (~2–3 weeks each).
   * Rotating out of featured does not remove from collectionEventIds.
   */
  featuredWindows: SeasonalFeaturedWindow[]
  /** Full set for the collection page (may include extras beyond the carousel) */
  collectionEventIds: string[]
  /**
   * Optional secondary “worth a drive” picks outside core cities.
   * Only used on collection pages that opt into geographic sections.
   */
  driveEventIds?: string[]
  /** Collection-page section copy when geographic split is enabled */
  closeToHome?: {
    title: string
    subtitle: string
  }
  worthADrive?: {
    title: string
    subtitle: string
  }
  activeFrom: string
  activeUntil: string
}

/** Home carousel slot — see `.cursor/rules/seasonal-discovery-featured.mdc` */
export interface SeasonalFeaturedWindow {
  eventId: string
  featuredFrom: string
  featuredUntil: string
  /** When true, intended to stay featured across its full window (festival anchor, series row). */
  anchor?: boolean
  /** Editorial note for calendar / launch review */
  note?: string
}

export type SeasonalFeaturedWindowStatus = 'active' | 'upcoming' | 'past'

export function getSeasonalFeaturedWindowStatus(
  window: SeasonalFeaturedWindow,
  today: string,
): SeasonalFeaturedWindowStatus {
  if (today < window.featuredFrom) return 'upcoming'
  if (today > window.featuredUntil) return 'past'
  return 'active'
}

export function isSeasonalFeaturedWindowActive(
  window: SeasonalFeaturedWindow,
  now: Date = new Date(),
): boolean {
  const today = zonedCalendarDate(now)
  return window.featuredFrom <= today && today <= window.featuredUntil
}

export interface FeaturedHomeCandidate {
  eventId: string
  anchor: boolean
  featuredFrom: string
  featuredUntil: string
  note?: string
  /** Index in featuredWindows (editorial order). */
  order: number
}

/**
 * Active featured windows for Pacific “today”, deduped by eventId (first wins).
 */
export function getActiveFeaturedCandidates(
  collection: SeasonalCollection,
  now: Date = new Date(),
): FeaturedHomeCandidate[] {
  const seen = new Set<string>()
  const candidates: FeaturedHomeCandidate[] = []

  collection.featuredWindows.forEach((window, order) => {
    if (!isSeasonalFeaturedWindowActive(window, now)) return
    if (seen.has(window.eventId)) return
    seen.add(window.eventId)
    candidates.push({
      eventId: window.eventId,
      anchor: Boolean(window.anchor),
      featuredFrom: window.featuredFrom,
      featuredUntil: window.featuredUntil,
      note: window.note,
      order,
    })
  })

  return candidates
}

function rankFeaturedForHome(candidates: FeaturedHomeCandidate[]): FeaturedHomeCandidate[] {
  return [...candidates].sort((a, b) => {
    if (a.anchor !== b.anchor) return a.anchor ? -1 : 1
    return a.order - b.order
  })
}

/** Featured carousel IDs for Home — Pacific today, then editorial anchors / order. */
export function getFeaturedEventIdsForDate(
  collection: SeasonalCollection,
  now: Date = new Date(),
): string[] {
  return rankFeaturedForHome(getActiveFeaturedCandidates(collection, now)).map(
    (row) => row.eventId,
  )
}

/** Explain Home featured selection for mockups / ops review. */
export function explainFeaturedHomeSelection(
  collection: SeasonalCollection,
  now: Date = new Date(),
): {
  today: string
  max: number | null
  active: FeaturedHomeCandidate[]
  selected: FeaturedHomeCandidate[]
  truncated: FeaturedHomeCandidate[]
} {
  const today = zonedCalendarDate(now)
  const active = getActiveFeaturedCandidates(collection, now)
  const ranked = rankFeaturedForHome(active)
  return { today, max: null, active, selected: ranked, truncated: [] }
}

/** All event IDs that appear in featured windows (any date) — for review tooling. */
export function getAllFeaturedCandidateIds(collection: SeasonalCollection): string[] {
  const seen = new Set<string>()
  const ids: string[] = []
  for (const window of collection.featuredWindows) {
    if (seen.has(window.eventId)) continue
    seen.add(window.eventId)
    ids.push(window.eventId)
  }
  return ids
}

export function resolveFeaturedSeasonalEvents(
  collection: SeasonalCollection,
  catalog: Event[] = getPublicEventsFromCatalog(),
  now: Date = new Date(),
): Event[] {
  return sortSeasonalDiscoveryEvents(
    resolveSeasonalEvents(getFeaturedEventIdsForDate(collection, now), catalog),
    now,
  )
}

/**
 * Saved seasonal eyebrow palette + clay illustrations for collection themes.
 * Soft/muted so themes stay distinct without competing with brand blue.
 * Visual review: /seasonal-eyebrow-colors.html
 * Illustrations: /public/seasonal/*
 */
export const SEASONAL_EYEBROW_PALETTE = [
  {
    timing: 'September',
    theme: 'Hello, Fall',
    emoji: '🍎',
    hex: '#c47a3a',
    note: 'Warm harvest amber',
    slug: 'hello-fall' as const,
    illustrationSrc: '/seasonal/hello-fall.png',
  },
  {
    timing: 'October',
    theme: 'Halloween with little ones',
    emoji: '🎃',
    hex: '#b45309',
    note: 'Deeper pumpkin / terracotta',
    slug: 'halloween-with-little-ones' as const,
    illustrationSrc: '/seasonal/halloween-with-little-ones.png',
  },
  {
    timing: 'November',
    theme: 'Fall gatherings',
    emoji: '🍁',
    hex: '#9a3412',
    note: 'Maple rust / muted cranberry',
    slug: null,
    illustrationSrc: '/seasonal/thanksgiving-fall-outings.png',
  },
  {
    timing: 'December',
    theme: 'Holiday magic',
    emoji: '✨',
    hex: '#5f7a4a',
    note: 'Soft evergreen (alt gold: #b8953d)',
    slug: null,
    illustrationSrc: '/seasonal/holiday-magic.png',
  },
  {
    timing: 'January',
    theme: 'Rainy-day favorites',
    emoji: '🌧',
    hex: '#5b7c99',
    note: 'Cool slate-blue near brand soft',
    slug: null,
    illustrationSrc: '/seasonal/rainy-day-favorites.png',
  },
  {
    timing: 'February',
    theme: "Valentine's / Lunar New Year",
    emoji: '❤️',
    hex: '#d97884',
    note: 'Soft coral near --color-accent-coral',
    slug: null,
    illustrationSrc: '/seasonal/valentines-lunar-new-year.png',
  },
  {
    timing: 'Spring',
    theme: 'Flowers, farms & Easter',
    emoji: '🌸',
    hex: '#4f9d78',
    note: 'Soft leaf near --color-accent-leaf',
    slug: null,
    illustrationSrc: '/seasonal/flowers-farms-easter.png',
  },
  {
    timing: 'Summer',
    theme: 'Summer favorites',
    emoji: '☀️',
    hex: '#d49a12',
    note: 'Sunny gold near --color-accent-sunny',
    slug: null,
    illustrationSrc: '/seasonal/summer-favorites.png',
  },
] as const

export type SeasonalEyebrowTiming = (typeof SEASONAL_EYEBROW_PALETTE)[number]['timing']

export function getSeasonalEyebrowColor(timing: string): string {
  const match = SEASONAL_EYEBROW_PALETTE.find((entry) => entry.timing === timing)
  return match?.hex ?? '#c47a3a'
}

export function getSeasonalIllustrationSrc(timing: string): string | undefined {
  return SEASONAL_EYEBROW_PALETTE.find((entry) => entry.timing === timing)?.illustrationSrc
}

/**
 * Editorial seasonal collections — not a new event taxonomy.
 * Themes transition with local activity patterns (Hello, Fall → Halloween / broader October).
 *
 * **Live themes:** Home bands use `getActiveSeasonalCollections()`. Hello Fall closed Oct 17, 2026;
 * Halloween with little ones is the only Home band through Oct 31.
 *
 * **Browse window:** public discovery shows roughly the next **60 days** (`PUBLIC_DISPLAY_WINDOW_DAYS`).
 *
 * **Litmus (every theme):** if it isn’t special because of this season / month, don’t make it a
 * seasonal pick — keep year-round classes in regular browse. Full rules:
 * `.cursor/rules/seasonal-discovery-featured.mdc`
 *
 * Featured rotation: `featuredWindows` = temporary Home carousel (~2–3 wk); `collectionEventIds` =
 * close-to-home season set; `driveEventIds` = worth-a-drive anchors.
 *
 * Intent (Hello Fall): Fall = what’s especially worth doing with little ones **right now** — not
 * “Fall = pumpkins.”
 */
export const HELLO_FALL_CURATION = {
  tagline: 'Farms, outdoor days, festivals & community celebrations.',
  pillars: [
    {
      id: 'harvest-farms',
      label: 'Harvest & farms',
      examples: 'Pumpkin patches, apple picking, farm days',
    },
    {
      id: 'outdoor-fall',
      label: 'Outdoor fall outings',
      examples: 'Nature, outdoor events, fall family activities',
    },
    {
      id: 'seasonal-celebrations',
      label: 'Seasonal celebrations',
      examples: 'Mid-Autumn Festival, Diwali, community fall festivals',
    },
  ],
  principles: [
    'Litmus: if it isn’t special because it’s fall / September, don’t make it a Fall Pick',
    'Mix ~70% clearly fall (farms, harvest, pumpkins, apples, Mid-Autumn, fall festivals) and ~30% exceptional dated window events — not a second This Weekend feed',
    'Prioritize events genuinely good for ages 0–5',
    'Rotate time-sensitive festivals closer to their actual dates',
    'Keep the collection tight (~6–8) and featured at roughly 3–6 picks — not a September events dump',
    'Recurring Parent & Me / Stories / Music classes belong in regular browse — not Hello, Fall editorial',
  ],
} as const

export const HOLIDAY_MAGIC_DESCRIPTION =
  'Lights, festive shows & family outings for little ones.'

export const HOLIDAY_MAGIC_CLOSE_EVENT_IDS = [
  'manual-23rd-annual-holiday-stroll-2026-11-13',
  'seasonal-friendsgiving-palo-alto-2026-11-21',
  'seasonal-ofjcc-hanukkah-storytime-2026-11-18',
  'seasonal-los-altos-festival-of-lights-parade-2026-11-29',
  'seasonal-cityline-winter-ice-rink-2026-11-24',
  'seasonal-caltrain-holiday-train-2026-12-05',
  'seasonal-lytton-tree-lighting-2026-12-04',
  'seasonal-los-altos-holiday-tree-celebration-2026-12-04',
  'seasonal-once-upon-a-garden-2026-12-04',
  'holiday-postcards-sunnyvale-main-library-2026-12-04-16-00',
  'seasonal-breakfast-with-santa-2026-12-05',
  'disc-magical-santa-dance-party-2026-12-05-core-weekend-magical-santa-dance-party-2',
  'manual-selfies-with-santa-2026-12-05',
  'winter-fun-art-music-family-workshop-csma-finn-center-2026-12-05-10-00',
  'quaint-victorian-holiday-rengstorff-house-2026-12-05-13-00',
  'barn-lighting-westwind-community-barn-2026-12-06-14-00',
  'hanukkah-party-at-the-reading-bug-the-reading-bug-2026-12-06-10-00',
  'community-tree-lighting-celebration-civic-center-plaza-2026-12-07-17-30',
  'manual-holiday-market-downtown-los-altos-2026-12-10',
  'holiday-tree-lighting-cookie-decorating-atherton-library-2026-12-10-16-00',
  'seasonal-allied-arts-christmas-market-2026-12-05',
  'family-fun-days-los-altos-community-center-2026-12-12-10-00',
  'seasonal-german-holiday-market-mv-2026-12-12',
  'seasonal-christmas-tree-lane-palo-alto-2026-12',
  'seasonal-cupertino-community-tree-lighting-2026-12-04',
  'disc-the-night-before-christmas-stories-on-st-2026-12-11-manual-the-night-before-christmas-storie',
  'core-weekend-playhouse-gingerbread-man-2026-12-19',
  'disc-celebrating-yalda-night-2026-12-19-6abc44f5295b3b0033ca0dd7',
  'seasonal-sunnyvale-noon-years-eve-2026-12-30',
  'disc-noon-year-s-eve-celebration-2026-12-31-6a750a3788e9bf28003613ac',
  'smcl-atherton-noon-year-s-storytime-celebration-with-e-2026-12-31-11-00',
] as const

export const HOLIDAY_MAGIC_DRIVE_EVENT_IDS = [
  'regional-filoli-holidays-2026-11-14',
  'seasonal-illuminodyssey-2026-11-14',
  'regional-oakland-zoo-glowfari-2026-11-06',
  'guide-menorahs-miracles-cdm-2026-12-06',
  'regional-badm-winter-wonderlab-2026-11-21',
  'regional-santas-tree-farm-half-moon-bay-2026-11-21',
  'regional-christmas-in-the-park-san-jose-2026-11-27',
  'seasonal-hiller-santa-helicopter-2026-12-05',
  'calistoga-lighted-tractor-parade-lincoln-avenue-2026-12-05-19-00',
  'regional-fantasy-of-lights-vasona-2026-12-05',
  'regional-crucible-gifty-2026-12-05',
  'tiny-tuesday-winter-wildlife-lindsay-wildlife-experience-2026-12-08-10-00',
  'regional-fairyland-fairy-winterland-2026-12-12',
  'benicia-holiday-market-first-street-2026-12-12-10-00',
  'regional-billy-jones-holiday-night-train-2026-12-14',
  'regional-union-square-holiday-ice-rink-2026-11-04',
  'regional-marin-holiday-light-spectacular-2026-11-27',
  'regional-roaring-camp-holiday-tree-walk-2026-11-27',
  'regional-santa-cruz-holiday-lights-train-2026-11-27',
  'seasonal-sf-ballet-sensory-nutcracker-2026-12-27',
  'regional-photosynthesis-conservatory-2026-10-01',
  'regional-lightscape-sf-botanical-2026-11-20',
  'regional-gilroy-north-pole-nights-2026-11-21',
  'winterfest-frosty-science-chabot-space-science-center-2027-01-02-10-00',
  'winterfest-frosty-science-chabot-space-science-center-2027-01-03-10-00',
] as const

/** Holiday magic — discovery rows to review after roundup / Marin Mommies / Mommy Poppins passes. */
export interface HolidayMagicCurationCandidate {
  discoveryId: string
  title: string
  date: string
  city: string
  why: string
  priority: 'high' | 'medium' | 'low'
}

export const HOLIDAY_MAGIC_DISCOVERY_PIPELINE: HolidayMagicCurationCandidate[] = [
  {
    discoveryId: 'regional-oakland-zoo-glowfari-2026-11-06',
    title: 'Glowfari',
    date: '2026-11-06',
    city: 'Oakland',
    why: 'HM drive · Mommy Poppins “best holiday lights” — timed tickets, evening lanterns.',
    priority: 'high',
  },
  {
    discoveryId: 'regional-fairyland-fairy-winterland-2026-12-12',
    title: 'Fairy Winterland',
    date: '2026-12-12',
    city: 'Oakland',
    why: 'HM drive · toddler-native venue; on MP + Marin calendars.',
    priority: 'high',
  },
  {
    discoveryId: 'regional-marin-holiday-light-spectacular-2026-11-27',
    title: 'Holiday Light Spectacular',
    date: '2026-11-27',
    city: 'San Rafael',
    why: 'HM drive · free walk-through lights; Marin Mommies + county official page.',
    priority: 'high',
  },
  {
    discoveryId: 'manual-23rd-annual-holiday-stroll-2026-11-13',
    title: '23rd Annual Holiday Stroll',
    date: '2026-11-13',
    city: 'Los Altos',
    why: 'HM close · DTLA evening stroll — approve copy before publish.',
    priority: 'high',
  },
  {
    discoveryId: 'regional-roaring-camp-holiday-tree-walk-2026-11-27',
    title: 'Holiday Tree Walk (Roaring Camp)',
    date: '2026-11-27',
    city: 'Felton',
    why: 'HM drive · redwoods + Santa; MP sell-out pick.',
    priority: 'high',
  },
  {
    discoveryId: 'regional-santa-cruz-holiday-lights-train-2026-11-27',
    title: 'Santa Cruz Holiday Lights Train',
    date: '2026-11-27',
    city: 'Santa Cruz',
    why: 'HM drive · Boardwalk train; book early per MP.',
    priority: 'medium',
  },
  {
    discoveryId: 'regional-badm-winter-wonderlab-2026-11-21',
    title: 'Winter Wonderlab',
    date: '2026-11-21',
    city: 'Sausalito',
    why: 'HM drive · hands-on winter exhibit for 0–5.',
    priority: 'medium',
  },
  {
    discoveryId: 'regional-crucible-gifty-2026-12-05',
    title: 'GIFTY Holiday Craft Fair & Open House',
    date: '2026-12-05',
    city: 'Oakland',
    why: 'HM drive · maker open house — verify age fit on official page.',
    priority: 'medium',
  },
  {
    discoveryId: 'disc-magical-santa-dance-party-2026-12-05-core-weekend-magical-santa-dance-party-2',
    title: 'Magical Santa Dance Party',
    date: '2026-12-05',
    city: 'Palo Alto',
    why: 'HM close · sensory-friendly dance with Santa.',
    priority: 'high',
  },
  {
    discoveryId: 'manual-selfies-with-santa-2026-12-05',
    title: 'Selfies with Santa',
    date: '2026-12-05',
    city: 'Los Altos',
    why: 'HM close · free DTLA Santa photos.',
    priority: 'medium',
  },
  {
    discoveryId: 'manual-holiday-market-downtown-los-altos-2026-12-10',
    title: 'Holiday Market (Downtown Los Altos)',
    date: '2026-12-10',
    city: 'Los Altos',
    why: 'HM close · evening market + Santa.',
    priority: 'medium',
  },
  {
    discoveryId: 'regional-gilroy-north-pole-nights-2026-11-21',
    title: 'North Pole Nights at Gilroy Gardens',
    date: '2026-11-21',
    city: 'Gilroy',
    why: 'Backlog · MP “best for little kids” — full-day park evening.',
    priority: 'medium',
  },
  {
    discoveryId: 'regional-dickens-christmas-fair-2026-11-21',
    title: 'The Great Dickens Christmas Fair',
    date: '2026-11-21',
    city: 'Daly City',
    why: 'Backlog · immersive; loud/crowded — editor call for 0–5.',
    priority: 'low',
  },
  {
    discoveryId: 'regional-union-square-holiday-ice-rink-2026-11-04',
    title: 'Union Square Holiday Ice Rink',
    date: '2026-11-04',
    city: 'San Francisco',
    why: 'HM drive · MP “best overall”; distinct from Cityline rink.',
    priority: 'medium',
  },
  {
    discoveryId: 'regional-westin-st-francis-breakfast-with-santa-2026-12-05',
    title: 'Breakfast with Santa at the Westin St. Francis',
    date: '2026-12-05',
    city: 'San Francisco',
    why: 'Backlog · not Sunnyvale breakfast — separate row if added.',
    priority: 'low',
  },
  {
    discoveryId: 'regional-snoopy-home-ice-merry-bright-2026-11-28',
    title: 'Merry & Bright Free Holiday Shows',
    date: '2026-11-28',
    city: 'Santa Rosa',
    why: 'Backlog · Marin calendar · free ice shows.',
    priority: 'low',
  },
  {
    discoveryId: 'regional-grace-cathedral-sing-merry-christmas-2026-12-12',
    title: 'Sing You a Merry Christmas',
    date: '2026-12-12',
    city: 'San Francisco',
    why: 'Backlog · seated sing-along — preschool attention span.',
    priority: 'low',
  },
  {
    discoveryId: 'regional-elf-in-concert-sfsymphony-2026-12-18',
    title: 'Elf in Concert with the SF Symphony',
    date: '2026-12-18',
    city: 'San Francisco',
    why: 'Backlog · long movie concert.',
    priority: 'low',
  },
] as const

export const SEASONAL_COLLECTIONS: SeasonalCollection[] = [
  {
    slug: 'hello-fall',
    title: 'Hello, Fall',
    subtitle: 'Hello, Fall',
    timingLabel: 'September',
    description:
      'Farms, outdoor days & seasonal celebrations — close to home or worth a little drive.',
    moduleTagline:
      'Farms, outdoor days & seasonal celebrations — close to home or worth a little drive.',
    ctaLabel: 'See all',
    decor: ['🍎', '🍂', '🌾'],
    illustrationSrc: '/seasonal/hello-fall.png',
    accent: {
      eyebrow: '#b45309',
      background: '#ffd8a8',
      border: '#f0c080',
      glow: 'rgba(255, 216, 168, 0.32)',
      title: '#7c2d12',
      description: '#9a3412',
      cta: '#7c2d12',
    },
    featuredWindows: [
      {
        eventId: '16188977',
        featuredFrom: '2026-09-01',
        featuredUntil: '2026-09-13',
        note: 'Mid-Autumn story celebration — early September seasonal anchor',
      },
      {
        eventId: 'disc-storytime-with-jasmine-fang-beneath-the--2026-09-13-watchlist-linden-2026-09-13',
        featuredFrom: '2026-09-01',
        featuredUntil: '2026-09-13',
        note: 'Mid-Autumn picture-book storytime',
      },
      {
        eventId: 'watchlist-sunnyvale-library-mid-autumn-storytime-craft-2026-09-13',
        featuredFrom: '2026-09-08',
        featuredUntil: '2026-09-13',
        note: 'Sunnyvale Library Mid-Autumn storytime + craft',
      },
      {
        eventId: 'watchlist-google-endless-summer-festival-2026-09-12',
        featuredFrom: '2026-09-08',
        featuredUntil: '2026-09-14',
        note: 'September outdoor plaza festival — magic, chalk, crafts',
      },
      {
        eventId: 'seasonal-drive-lemos-farm-pumpkin-patch-2026-09-05',
        featuredFrom: '2026-09-04',
        featuredUntil: '2026-09-21',
        note: 'Worth a drive · coastal pumpkin farm opens Labor Day weekend',
      },
      {
        eventId: 'seasonal-drive-garin-apple-festival-2026-09-06',
        featuredFrom: '2026-09-04',
        featuredUntil: '2026-09-06',
        note: 'Worth a drive · one-day harvest festival — drop after Sep 6',
      },
      {
        eventId: 'seasonal-drive-roaring-camp-labor-day-2026-09-05',
        featuredFrom: '2026-09-04',
        featuredUntil: '2026-09-07',
        note: 'Optional short-term Fall Pick · Labor Day weekend only — remove from Seasonal after Sep 7',
      },
      {
        eventId: 'seasonal-drive-sf-chinatown-autumn-moon-festival-2026-09-19',
        featuredFrom: '2026-09-15',
        featuredUntil: '2026-09-21',
        note: 'SF Chinatown Mid-Autumn street festival — drive pick',
      },
      {
        eventId: 'disc-author-event-celebrate-the-mooncake-fest-2026-09-23-6a6cdceee30fe4845965ed72',
        featuredFrom: '2026-09-15',
        featuredUntil: '2026-09-24',
        note: 'Mooncake Festival story + craft',
      },
      {
        eventId: 'seasonal-drive-farmer-johns-pumpkin-farm-2026-09-04',
        featuredFrom: '2026-09-04',
        featuredUntil: '2026-09-20',
        note: 'Coastal harvest open — first pumpkin farm of the season',
      },
      {
        eventId: 'seasonal-drive-cdm-mid-autumn-moon-festival-2026-09-26',
        featuredFrom: '2026-09-20',
        featuredUntil: '2026-09-27',
        note: 'CDM Mid-Autumn — lion dance, mooncakes, lanterns',
      },
      {
        eventId: 'seasonal-drive-bay-area-chuseok-festival-2026-09-26',
        featuredFrom: '2026-09-20',
        featuredUntil: '2026-09-27',
        note: 'Korean Chuseok harvest festival — Presidio drive pick',
      },
      {
        eventId: 'harvest-history-festival-heritage-park-2026-09-26-09-00',
        featuredFrom: '2026-09-15',
        featuredUntil: '2026-09-28',
        anchor: true,
        note: 'Harvest festival anchor — late September',
      },
      {
        eventId: 'seasonal-drive-spina-farms-pumpkin-patch-2026-09-17',
        featuredFrom: '2026-09-17',
        featuredUntil: '2026-09-28',
        note: 'South Bay pumpkin patch — feature when it opens, not earlier',
      },
      {
        eventId: 'watchlist-mini-yoga-treehouse-2026-09-26',
        featuredFrom: '2026-09-20',
        featuredUntil: '2026-09-27',
        note: 'Sunnyvale pop-up family yoga on the Treehouse lawn — late September Fall Pick',
      },
      {
        eventId: 'watchlist-sunnyvale-diwali-sacas-2026-10-03',
        featuredFrom: '2026-09-28',
        featuredUntil: '2026-10-05',
        anchor: true,
        note: 'Sunnyvale Diwali Kids Zone — early October',
      },
      {
        eventId: 'watchlist-sunnyvale-mid-autumn-festival-2026-10-03',
        featuredFrom: '2026-09-28',
        featuredUntil: '2026-10-05',
        note: 'Sunnyvale Mid-Autumn downtown — same weekend as Diwali',
      },
      {
        eventId: 'disc-creepy-carrots-peninsula-youth-theatre-2026-10-10-watchlist-pyt-creepy-carrots-2026-10-10-',
        featuredFrom: '2026-09-29',
        featuredUntil: '2026-10-05',
        note: 'Transition blend — early Halloween preview while module title stays Fall',
      },
      {
        eventId: 'regional-hidden-villa-weekend-farm-tour-2026-09-19',
        featuredFrom: '2026-09-15',
        featuredUntil: '2026-09-19',
        note: '70% harvest · Hidden Villa weekend farm walk — this-weekend seasonal anchor',
      },
      {
        eventId: 'national-day-of-play-popup-playdate-mitchell-park-2026-09-19',
        featuredFrom: '2026-09-15',
        featuredUntil: '2026-09-19',
        note: '30% window · IPA pop-up playdate at Mitchell Park tot area',
      },
      {
        eventId: 'core-weekend-palo-alto-airport-day-2026-09-20',
        featuredFrom: '2026-09-15',
        featuredUntil: '2026-09-20',
        note: '30% window · Palo Alto Airport Day — special community outing',
      },
      {
        eventId: 'otto-family-club-monster-band-2026-10-01',
        featuredFrom: '2026-09-29',
        featuredUntil: '2026-10-03',
        note: 'Halloween-named messy play and music while Hello Fall is still first',
      },
    ],
    collectionEventIds: [
      'harvest-history-festival-heritage-park-2026-09-26-09-00',
      '16188977',
      'disc-storytime-with-jasmine-fang-beneath-the--2026-09-13-watchlist-linden-2026-09-13',
      'watchlist-sunnyvale-library-mid-autumn-storytime-craft-2026-09-13',
      'disc-author-event-celebrate-the-mooncake-fest-2026-09-23-6a6cdceee30fe4845965ed72',
      'watchlist-google-endless-summer-festival-2026-09-12',
      'watchlist-mini-yoga-treehouse-2026-09-26',
      'watchlist-sunnyvale-diwali-sacas-2026-10-03',
      'watchlist-sunnyvale-mid-autumn-festival-2026-10-03',
      'mountain-view-art-wine-festival-2026-09-12',
      'great-glass-pumpkin-patch-2026-09-26',
      'cantor-art-for-all-family-day-2026-10-11',
      'watchlist-sunnyvale-hands-on-the-arts-2026-10-17',
      'regional-hidden-villa-weekend-farm-tour-2026-09-19',
      'national-day-of-play-popup-playdate-mitchell-park-2026-09-19',
      'core-weekend-palo-alto-airport-day-2026-09-20',
      'andy-z-fall-harvest-jam-jcc-2026-10-15',
    ],
    driveEventIds: [
      'seasonal-drive-lemos-farm-pumpkin-patch-2026-09-05',
      'seasonal-drive-garin-apple-festival-2026-09-06',
      'seasonal-drive-roaring-camp-labor-day-2026-09-05',
      'seasonal-drive-farmer-johns-pumpkin-farm-2026-09-04',
      'seasonal-drive-spina-farms-pumpkin-patch-2026-09-17',
      'seasonal-drive-sf-chinatown-autumn-moon-festival-2026-09-19',
      'seasonal-drive-cdm-mid-autumn-moon-festival-2026-09-26',
      'seasonal-drive-bay-area-chuseok-festival-2026-09-26',
      'seasonal-drive-silicon-valley-fall-fest-2026-09-12',
      'seasonal-drive-viva-calle-into-the-valley-2026-09-13',
      'seasonal-drive-larpd-applefest-2026-09-13',
      'seasonal-drive-patchen-pumpkin-patch-2026-09-18',
      'seasonal-drive-flood-park-fallfest-2026-09-19',
      'seasonal-drive-hayward-ag-day-meek-2026-09-19',
      'seasonal-drive-santa-clara-art-wine-2026-09-19',
      'seasonal-drive-millbrae-mid-autumn-festival-2026-09-19',
      'seasonal-drive-webb-ranch-pumpkin-patch-2026-09-25',
      'seasonal-drive-pacific-coast-fog-fest-2026-09-26',
      'seasonal-drive-st-marys-country-fair-2026-10-02',
      'seasonal-drive-pumpkins-in-the-park-2026-10-10',
      'seasonal-drive-woodside-day-of-the-horse-fair-2026-10-11',
      'seasonal-drive-day-on-the-bay-2026-10-17',
      'seasonal-drive-rancho-siempre-verde-fall-fest-2026-09-26',
      'seasonal-drive-berkeley-harvest-festival-2026-10-17',
      'seasonal-drive-hmb-art-pumpkin-festival-2026-10-17',
      'seasonal-drive-dig-deep-farms-pumpkin-patch-2026-10-03',
      'seasonal-drive-queens-pumpkin-patch-2026-10-01',
    ],
    closeToHome: {
      title: 'Close to home',
      subtitle: 'Palo Alto · Los Altos · Mountain View · Sunnyvale',
    },
    worthADrive: {
      title: 'Worth a little drive',
      subtitle: 'Farm days & standout fall outings a little farther afield.',
    },
    // Closed after the mid-October weekend. From Oct 18 Home is Halloween only.
    activeFrom: '2026-09-01',
    activeUntil: '2026-10-17',
  },
  {
    slug: 'halloween-with-little-ones',
    title: 'Halloween fun for little ones',
    subtitle: 'Halloween fun for little ones',
    timingLabel: 'October',
    description: 'Discover pumpkin patches, costume parties, and festive fun for ages 0–5.',
    moduleTagline: 'Discover pumpkin patches, costume parties, and festive fun for ages 0–5.',
    ctaLabel: 'See all Halloween favorites',
    decor: ['🎃', '👻', '🍬'],
    illustrationSrc: '/seasonal/halloween-with-little-ones.png',
    accent: {
      eyebrow: getSeasonalEyebrowColor('October'),
      background: 'linear-gradient(135deg, #fff6ee 0%, #fcefe4 45%, #f3ebe6 100%)',
      border: '#ebd2c0',
      glow: 'rgba(249, 115, 22, 0.16)',
    },
    featuredWindows: [
      {
        eventId: 'disc-creepy-carrots-peninsula-youth-theatre-2026-10-10-watchlist-pyt-creepy-carrots-2026-10-10-',
        featuredFrom: '2026-10-06',
        featuredUntil: '2026-10-12',
        note: 'Module launch — gentle Halloween theater',
      },
      {
        eventId: 'halloween-costume-game-night-town-hall-council-chambers-2026-10-17-18-00',
        featuredFrom: '2026-10-01',
        featuredUntil: '2026-10-18',
      },
      {
        eventId: 'monster-bash-rengstorff-park-2026-10-24-10-00',
        featuredFrom: '2026-10-10',
        featuredUntil: '2026-10-25',
        anchor: true,
      },
      {
        eventId: 'disc-halloween-magic-at-gamble-garden-2026-10-24-watchlist-gamble-halloween-magic-2026-10',
        featuredFrom: '2026-10-15',
        featuredUntil: '2026-10-28',
      },
      {
        eventId: 'disc-jack-o-lantern-jamboree-2026-10-28-698e5b7094297d3600abe212',
        featuredFrom: '2026-10-15',
        featuredUntil: '2026-10-28',
        note: 'Before Halloween — mid-October spotlight',
      },
      {
        eventId: 'disc-a-boo-tiful-downtown-halloween-2026-10-30-watchlist-dtla-halloween-2026-10-30',
        featuredFrom: '2026-10-15',
        featuredUntil: '2026-10-31',
        note: 'Halloween weekend',
      },
      {
        eventId: 'seasonal-drive-ybg-halloween-hoopla-2026-10-31',
        featuredFrom: '2026-10-15',
        featuredUntil: '2026-10-31',
        note: 'Halloween weekend',
      },
      {
        eventId: 'seasonal-drive-goblin-jamboree-2026-10-03',
        featuredFrom: '2026-10-01',
        featuredUntil: '2026-10-11',
        note: 'Opening weekends',
      },
      {
        eventId: 'seasonal-drive-hiller-paint-a-plane-2026-10-24',
        featuredFrom: '2026-10-15',
        featuredUntil: '2026-10-25',
        note: 'Before Halloween',
      },
      {
        eventId: 'otto-family-club-spider-web-2026-10-08',
        featuredFrom: '2026-10-06',
        featuredUntil: '2026-10-10',
        note: 'Close to home · spider-web process art',
      },
      {
        eventId: 'otto-family-club-witches-potion-2026-10-15',
        featuredFrom: '2026-10-13',
        featuredUntil: '2026-10-17',
        note: 'Close to home · witches potion messy play',
      },
      {
        eventId: 'otto-family-club-jack-o-lantern-2026-10-29',
        featuredFrom: '2026-10-27',
        featuredUntil: '2026-10-31',
        note: 'Close to home · jack-o-lantern messy play',
      },
      {
        eventId: 'family-fun-days-los-altos-community-center-2026-10-24-10-00',
        featuredFrom: '2026-10-18',
        featuredUntil: '2026-10-24',
        note: 'This weekend · Halloween Hoopla',
      },
      {
        eventId: 'core-weekend-santa-rita-witches-delight-2026-10-24',
        featuredFrom: '2026-10-18',
        featuredUntil: '2026-10-24',
        note: 'This weekend · Santa Rita carnival',
      },
      {
        eventId: 'core-weekend-duveneck-harvest-carnival-2026-10-24',
        featuredFrom: '2026-10-18',
        featuredUntil: '2026-10-24',
        note: 'This weekend · Duveneck carnival',
      },
      {
        eventId: 'watchlist-sunnyvale-spooky-storywalk-2026-10-28',
        featuredFrom: '2026-10-22',
        featuredUntil: '2026-10-28',
        note: 'Midweek Halloween walk',
      },
      {
        eventId: 'core-weekend-cherry-chase-fall-festival-2026-10-30',
        featuredFrom: '2026-10-24',
        featuredUntil: '2026-10-30',
        note: 'Halloween weekend · Cherry Chase',
      },
      {
        eventId: 'core-weekend-lemurpalooza-2026-10-21',
        featuredFrom: '2026-10-20',
        featuredUntil: '2026-10-21',
        note: 'JMZ lemur morning',
      },
      {
        eventId: 'core-weekend-magical-bridge-halloween-costume-party-2026-10-25',
        featuredFrom: '2026-10-20',
        featuredUntil: '2026-10-25',
        note: 'This weekend · Magical Bridge costume party',
      },
      {
        eventId: 'core-weekend-sunnyvale-halloween-pet-parade-2026-10-25',
        featuredFrom: '2026-10-20',
        featuredUntil: '2026-10-25',
        note: 'This weekend · Sunnyvale pet parade',
      },
      {
        eventId: 'core-weekend-halloween-zoo-night-2026-10-29',
        featuredFrom: '2026-10-22',
        featuredUntil: '2026-10-29',
        note: 'Members-only zoo night',
      },
      {
        eventId: 'core-weekend-jack-o-jaunt-2026-10-30',
        featuredFrom: '2026-10-24',
        featuredUntil: '2026-10-30',
        note: 'Halloween weekend · jack-o-lanterns',
      },
      {
        eventId: 'core-weekend-lakewood-library-opening-2026-10-31',
        featuredFrom: '2026-10-24',
        featuredUntil: '2026-10-31',
        note: 'Halloween · Lakewood library opening',
      },
      {
        eventId: 'halloween-bray-parade-bol-park-2026-10-31',
        featuredFrom: '2026-10-27',
        featuredUntil: '2026-10-31',
        note: 'Halloween · Barron Park parade',
      },
      {
        eventId: 'halloween-on-cal-ave-2026-10-31',
        featuredFrom: '2026-10-28',
        featuredUntil: '2026-10-31',
        note: 'Halloween · Cal Ave',
      },
      {
        eventId: 'rancho-shopping-center-howloween-2026-10-31',
        featuredFrom: '2026-10-28',
        featuredUntil: '2026-10-31',
        note: 'Halloween · Rancho trick-or-treat',
      },
      {
        eventId: 'trick-or-treat-castro-street-2026-10-31',
        featuredFrom: '2026-10-28',
        featuredUntil: '2026-10-31',
        note: 'Halloween · Castro Street',
      },
      {
        eventId: 'stanford-shopping-center-halloween-spooktacular-2026-10-31',
        featuredFrom: '2026-10-28',
        featuredUntil: '2026-10-31',
        note: 'Halloween · Stanford Shopping Center',
      },
    ],
    collectionEventIds: [
      'monster-bash-rengstorff-park-2026-10-24-10-00',
      'family-fun-days-los-altos-community-center-2026-10-24-10-00',
      'disc-halloween-magic-at-gamble-garden-2026-10-24-watchlist-gamble-halloween-magic-2026-10',
      'core-weekend-santa-rita-witches-delight-2026-10-24',
      'core-weekend-duveneck-harvest-carnival-2026-10-24',
      'disc-jack-o-lantern-jamboree-2026-10-28-698e5b7094297d3600abe212',
      'watchlist-sunnyvale-spooky-storywalk-2026-10-28',
      'otto-family-club-jack-o-lantern-2026-10-29',
      'disc-a-boo-tiful-downtown-halloween-2026-10-30-watchlist-dtla-halloween-2026-10-30',
      'core-weekend-cherry-chase-fall-festival-2026-10-30',
      'core-weekend-lemurpalooza-2026-10-21',
      'core-weekend-magical-bridge-halloween-costume-party-2026-10-25',
      'core-weekend-sunnyvale-halloween-pet-parade-2026-10-25',
      'luminest-mystery-of-spiders-2026-10-25',
      'core-weekend-halloween-zoo-night-2026-10-29',
      'core-weekend-jack-o-jaunt-2026-10-30',
      'halloween-bray-parade-bol-park-2026-10-31',
      'core-weekend-lakewood-library-opening-2026-10-31',
      'core-weekend-mv-library-halloween-trick-or-treat-2026-10-31',
      'halloween-on-cal-ave-2026-10-31',
      'rancho-shopping-center-howloween-2026-10-31',
      'trick-or-treat-castro-street-2026-10-31',
      'stanford-shopping-center-halloween-spooktacular-2026-10-31',
    ],
    driveEventIds: [
      // Spanning Fall → next theme: farms keep the seasonal badge under both modules
      'seasonal-drive-spina-farms-pumpkin-patch-2026-09-17',
      'seasonal-drive-farmer-johns-pumpkin-farm-2026-09-04',
      'spooky-times-at-deer-holloween-farm-deer-hollow-farm-2026-10-17-10-00',
      'seasonal-drive-grimm-manor-san-jose-2026-10-10',
      'seasonal-drive-spooktacular-lego-redwood-city-2026-10-12',
      'seasonal-drive-haunted-train-ardenwood-2026-10-18',
      'seasonal-drive-ybg-halloween-hoopla-2026-10-31',
      'seasonal-drive-rancho-siempre-verde-fall-fest-2026-09-26',
      'seasonal-drive-hmb-art-pumpkin-festival-2026-10-17',
      'seasonal-drive-goblin-jamboree-2026-10-03',
      'seasonal-drive-hiller-paint-a-plane-2026-10-24',
      'seasonal-drive-hiller-trunk-or-treat-2026-10-29',
      'seasonal-drive-dig-deep-farms-pumpkin-patch-2026-10-03',
      'seasonal-drive-queens-pumpkin-patch-2026-10-01',
      'seasonal-drive-menlo-park-halloween-hoopla-2026-10-24',
      'seasonal-drive-belle-haven-trunk-or-treat-2026-10-28',
      'seasonal-drive-creepy-crawly-campbell-2026-10-25',
      'seasonal-drive-hollyween-wonderland-2026-10-24',
    ],
    closeToHome: {
      title: 'Close to home',
      subtitle: 'Palo Alto · Los Altos · Mountain View · Sunnyvale',
    },
    worthADrive: {
      title: 'Worth a little drive',
      subtitle: 'A few extra-special Halloween picks nearby.',
    },
    // Overlaps Hello Fall from Oct 1 — Home shows both via getActiveSeasonalCollections().
    // Rename decision: keep Halloween with little ones (spooky-only curation); slug unchanged.
    activeFrom: '2026-10-01',
    activeUntil: '2026-10-31',
  },
  {
    slug: 'holiday-magic',
    title: 'Holiday magic',
    subtitle: 'Holiday magic',
    timingLabel: 'November – January',
    description: HOLIDAY_MAGIC_DESCRIPTION,
    moduleTagline: HOLIDAY_MAGIC_DESCRIPTION,
    ctaLabel: 'See Holiday magic',
    decor: ['✨', '✨', '✨'],
    illustrationSrc: '/seasonal/holiday-magic.png',
    accent: {
      eyebrow: '#cdc744',
      background: '#17382a',
      border: '#cdc744',
      glow: 'rgba(205, 199, 68, 0.28)',
      title: '#eef58a',
      description: '#f5efde',
      cta: '#f5efde',
    },
    featuredWindows: [],
    collectionEventIds: [...HOLIDAY_MAGIC_CLOSE_EVENT_IDS],
    driveEventIds: [...HOLIDAY_MAGIC_DRIVE_EVENT_IDS],
    closeToHome: {
      title: 'Close to home',
      subtitle: 'Palo Alto · Los Altos · Mountain View · Sunnyvale',
    },
    worthADrive: {
      title: 'Worth a little drive',
      subtitle: 'Special outings around the Bay Area',
    },
    activeFrom: '2026-11-05',
    activeUntil: '2027-01-07',
  },
]

/** Hello Fall — discovery candidates not yet in the catalog. Approve in Admin → Discovery, then add IDs here. */
export interface HelloFallCurationCandidate {
  discoveryId: string
  title: string
  date: string
  city: string
  why: string
  priority: 'high' | 'medium' | 'low'
}

export const HELLO_FALL_DISCOVERY_PIPELINE: HelloFallCurationCandidate[] = [
  {
    discoveryId: 'seasonal-drive-lemos-farm-pumpkin-patch-2026-09-05',
    title: 'Lemos Farm Fall Pumpkin Patch',
    date: '2026-09-05',
    city: 'Half Moon Bay',
    why: 'Worth a drive · coastal pumpkin farm with rides & animals — Hello Fall only, not regular Browse.',
    priority: 'high',
  },
  {
    discoveryId: 'seasonal-drive-garin-apple-festival-2026-09-06',
    title: 'Garin Apple Festival',
    date: '2026-09-06',
    city: 'Hayward',
    why: 'Worth a drive · one-day harvest festival — Hello Fall only, not regular Browse.',
    priority: 'high',
  },
  {
    discoveryId: 'seasonal-drive-roaring-camp-labor-day-2026-09-05',
    title: 'Labor Day Weekend at Roaring Camp',
    date: '2026-09-05',
    city: 'Felton',
    why: 'Optional short-term Fall Pick · Labor Day weekend only — remove after Sep 7.',
    priority: 'medium',
  },
  {
    discoveryId: '16188977',
    title: 'Mid-Autumn Festival Story Celebration (PiggySprout)',
    date: '2026-09-12',
    city: 'Mountain View',
    why: 'Mandarin stories + hands-on Mid-Autumn activities — true fall seasonal celebration.',
    priority: 'high',
  },
  {
    discoveryId: '6a6cdceee30fe4845965ed72',
    title: 'Author Event: Celebrate the Mooncake Festival with Jasmine Fang',
    date: '2026-09-23',
    city: 'Palo Alto',
    why: 'Mooncake Festival story + craft — season-true Mid-Autumn at the library.',
    priority: 'high',
  },
  {
    discoveryId: 'harvest-history-festival-heritage-park-2026-09-26-09-00',
    title: 'Harvest History Festival',
    date: '2026-09-26',
    city: 'Mountain View',
    why: 'Late-September harvest anchor — bubbles, puppets & Immigrant House for little ones.',
    priority: 'high',
  },
  {
    discoveryId: 'watchlist-sunnyvale-diwali-sacas-2026-10-03',
    title: 'Sunnyvale Diwali Festival',
    date: '2026-10-03',
    city: 'Sunnyvale',
    why: 'Kids Zone diya painting, face paint, balloons — season-true Diwali for little ones.',
    priority: 'high',
  },
  {
    discoveryId: 'watchlist-sunnyvale-mid-autumn-festival-2026-10-03',
    title: 'Sunnyvale Mid-Autumn Festival',
    date: '2026-10-03',
    city: 'Sunnyvale',
    why: 'Downtown Mid-Autumn cultural festival same weekend as Diwali.',
    priority: 'high',
  },
  {
    discoveryId: 'watchlist-google-endless-summer-festival-2026-09-12',
    title: 'Endless Summer Festival',
    date: '2026-09-12',
    city: 'Mountain View',
    why: 'Plaza festival with magic, chalk art, crafts & kids sports zone.',
    priority: 'medium',
  },
  {
    discoveryId: 'seasonal-drive-larpd-applefest-2026-09-13',
    title: 'Applefest at Ravenswood',
    date: '2026-09-13',
    city: 'Livermore',
    why: 'Worth a drive · cider pressing, orchard, games & apple craft — this Sunday only.',
    priority: 'high',
  },
  {
    discoveryId: 'seasonal-drive-patchen-pumpkin-patch-2026-09-18',
    title: 'Patchen Pumpkin Patch',
    date: '2026-09-18',
    city: 'Los Gatos',
    why: 'Worth a drive · closer calmer patch; opens Fri Sep 18.',
    priority: 'high',
  },
  {
    discoveryId: 'seasonal-drive-hayward-ag-day-meek-2026-09-19',
    title: 'Ag Day at Meek Park',
    date: '2026-09-19',
    city: 'Hayward',
    why: 'Worth a drive · free farm animals & Kids Corn-er next Saturday.',
    priority: 'high',
  },
]

/** @deprecated Use SEASONAL_DISCOVERY_PIPELINE from ../utils/seasonalDiscoveryPipeline */
export { SEASONAL_DISCOVERY_PIPELINE } from '../utils/seasonalDiscoveryPipeline'

/** Full seasonal calendar for product preview (including themes without curated events yet). */
export const SEASONAL_THEME_CALENDAR = SEASONAL_EYEBROW_PALETTE.map((entry) => ({
  timing: entry.timing,
  theme: entry.theme,
  emoji: entry.emoji,
  slug: entry.slug,
  eyebrow: entry.hex,
  illustrationSrc: entry.illustrationSrc,
}))

/** Editorial schedule for product review. Hello Fall through Oct 17; Halloween from Oct 1. */
export interface SeasonalThemeScheduleEntry {
  timing: string
  theme: string
  /** Home module H2 when this theme is live */
  moduleTitle: string
  emoji: string
  slug: SeasonalCollectionSlug | null
  eyebrow: string
  illustrationSrc: string
  activeFrom: string
  activeUntil: string
  /** When next theme’s events may blend in before the title swaps */
  transitionFrom?: string
  transitionNote?: string
  /** Has curated events + collection page */
  curated: boolean
}

export type SeasonalThemeScheduleStatus =
  | 'live'
  | 'transition'
  | 'upcoming'
  | 'past'
  | 'planned'

export const SEASONAL_THEME_SCHEDULE: SeasonalThemeScheduleEntry[] = [
  {
    timing: 'September',
    theme: 'Hello, Fall',
    moduleTitle: 'Fall with little ones',
    emoji: '🍎',
    slug: 'hello-fall',
    eyebrow: getSeasonalEyebrowColor('September'),
    illustrationSrc: '/seasonal/hello-fall.png',
    activeFrom: '2026-09-01',
    activeUntil: '2026-10-17',
    transitionFrom: '2026-10-01',
    transitionNote:
      'Halloween launched Oct 1 alongside Hello Fall; Hello Fall closed Oct 17 so Home is Halloween only through Oct 31.',
    curated: true,
  },
  {
    timing: 'October',
    theme: 'Halloween with little ones',
    moduleTitle: 'Halloween with little ones',
    emoji: '🎃',
    slug: 'halloween-with-little-ones',
    eyebrow: getSeasonalEyebrowColor('October'),
    illustrationSrc: '/seasonal/halloween-with-little-ones.png',
    activeFrom: '2026-10-01',
    activeUntil: '2026-10-31',
    transitionNote:
      'DECIDED: keep name “Halloween with little ones” (slug stable). Hello Fall closed Oct 17 — this is the only Home seasonal band through Halloween.',
    curated: true,
  },
  {
    timing: 'November',
    theme: 'Fall gatherings',
    moduleTitle: 'Fall gatherings with little ones',
    emoji: '🍁',
    slug: null,
    eyebrow: getSeasonalEyebrowColor('November'),
    illustrationSrc: '/seasonal/thanksgiving-fall-outings.png',
    activeFrom: '2026-11-01',
    activeUntil: '2026-11-23',
    transitionFrom: '2026-11-18',
    transitionNote: 'Nov 18–23: preview holiday events; title swaps Nov 24.',
    curated: false,
  },
  {
    timing: 'November–January',
    theme: 'Holiday magic',
    moduleTitle: 'Holiday magic',
    emoji: '✨',
    slug: 'holiday-magic',
    eyebrow: getSeasonalEyebrowColor('December'),
    illustrationSrc: '/seasonal/holiday-magic.png',
    activeFrom: '2026-11-05',
    activeUntil: '2027-01-07',
    transitionNote:
      'One holiday theme from November 5 through the first week of January.',
    curated: true,
  },
  {
    timing: 'January',
    theme: 'Rainy-day favorites',
    moduleTitle: 'Rainy-day favorites',
    emoji: '🌧',
    slug: null,
    eyebrow: getSeasonalEyebrowColor('January'),
    illustrationSrc: '/seasonal/rainy-day-favorites.png',
    activeFrom: '2027-01-08',
    activeUntil: '2027-02-14',
    curated: false,
  },
  {
    timing: 'February',
    theme: "Valentine's / Lunar New Year",
    moduleTitle: "Valentine's & Lunar New Year with little ones",
    emoji: '❤️',
    slug: null,
    eyebrow: getSeasonalEyebrowColor('February'),
    illustrationSrc: '/seasonal/valentines-lunar-new-year.png',
    activeFrom: '2027-02-15',
    activeUntil: '2027-03-31',
    curated: false,
  },
  {
    timing: 'Spring',
    theme: 'Flowers, farms & Easter',
    moduleTitle: 'Flowers, farms & Easter',
    emoji: '🌸',
    slug: null,
    eyebrow: getSeasonalEyebrowColor('Spring'),
    illustrationSrc: '/seasonal/flowers-farms-easter.png',
    activeFrom: '2027-04-01',
    activeUntil: '2027-05-31',
    curated: false,
  },
  {
    timing: 'Summer',
    theme: 'Summer favorites',
    moduleTitle: 'Summer favorites',
    emoji: '☀️',
    slug: null,
    eyebrow: getSeasonalEyebrowColor('Summer'),
    illustrationSrc: '/seasonal/summer-favorites.png',
    activeFrom: '2027-06-01',
    activeUntil: '2027-08-31',
    curated: false,
  },
]

export function formatSeasonalDateRange(activeFrom: string, activeUntil: string): string {
  const start = new Date(`${activeFrom}T12:00:00`)
  const end = new Date(`${activeUntil}T12:00:00`)
  const fmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
  const yearFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

  if (start.getFullYear() === end.getFullYear()) {
    return `${fmt.format(start)} – ${yearFmt.format(end)}`
  }

  return `${yearFmt.format(start)} – ${yearFmt.format(end)}`
}

export function getSeasonalThemeScheduleStatus(
  entry: SeasonalThemeScheduleEntry,
  now: Date = new Date(),
): SeasonalThemeScheduleStatus {
  const today = now.toISOString().slice(0, 10)

  if (today > entry.activeUntil) return 'past'
  if (today < entry.activeFrom) return entry.curated ? 'upcoming' : 'planned'

  if (entry.transitionFrom && today >= entry.transitionFrom && today <= entry.activeUntil) {
    return 'transition'
  }

  return 'live'
}

export function getLiveSeasonalThemeScheduleEntries(
  now: Date = new Date(),
): SeasonalThemeScheduleEntry[] {
  const today = pacificYmd(now)
  return SEASONAL_THEME_SCHEDULE.filter(
    (entry) => entry.activeFrom <= today && today <= entry.activeUntil,
  )
}

export function getLiveSeasonalThemeScheduleEntry(
  now: Date = new Date(),
): SeasonalThemeScheduleEntry | undefined {
  return getLiveSeasonalThemeScheduleEntries(now)[0]
}

type SeasonalCurationOverride = {
  collectionEventIds?: string[]
  driveEventIds?: string[]
  updatedAt?: string
} | null

const CURATION_OVERRIDES = seasonalCurationOverrides as Record<
  string,
  SeasonalCurationOverride
>

function withCurationOverrides(collection: SeasonalCollection): SeasonalCollection {
  const override = CURATION_OVERRIDES[collection.slug]
  if (!override) return collection
  return {
    ...collection,
    collectionEventIds: override.collectionEventIds ?? collection.collectionEventIds,
    driveEventIds: override.driveEventIds ?? collection.driveEventIds,
  }
}

export function getSeasonalCollection(slug: string): SeasonalCollection | undefined {
  const base = SEASONAL_COLLECTIONS.find((collection) => collection.slug === slug)
  return base ? withCurationOverrides(base) : undefined
}

/** True when the event is curated in a seasonal collection (featured or full list). */
export function isEventInSeasonalCollection(
  eventId: string,
  slug: SeasonalCollectionSlug,
): boolean {
  const collection = getSeasonalCollection(slug)
  if (!collection) return false
  if (collection.collectionEventIds.includes(eventId)) return true
  return Boolean(collection.driveEventIds?.includes(eventId))
}

/** All seasonal collections whose Pacific calendar day falls in their active window. */
export function getActiveSeasonalCollections(now: Date = new Date()): SeasonalCollection[] {
  const today = pacificYmd(now)
  return SEASONAL_COLLECTIONS.filter(
    (collection) => collection.activeFrom <= today && today <= collection.activeUntil,
  ).map(withCurationOverrides)
}

/** Primary live theme — first matching window. */
export function getActiveSeasonalCollection(now: Date = new Date()): SeasonalCollection | undefined {
  return getActiveSeasonalCollections(now)[0]
}

/**
 * Upcoming events on the live seasonal page, including Hidden Worth a little drive rows.
 * Ended rows are dropped the same way the seasonal page drops them.
 */
export function upcomingSeasonalPageEvents(now: Date = new Date()): Event[] {
  const ids: string[] = []
  const seen = new Set<string>()
  for (const collection of getActiveSeasonalCollections(now)) {
    for (const id of [...collection.collectionEventIds, ...(collection.driveEventIds ?? [])]) {
      if (seen.has(id)) continue
      seen.add(id)
      ids.push(id)
    }
  }
  return sortSeasonalDiscoveryEvents(resolveSeasonalEvents(ids), now)
}

/** Experiment / review tooling — Hello, Fall curated set (not date-gated). */
export function getSeasonalCollectionForExperiment(): SeasonalCollection {
  return getSeasonalCollection('hello-fall')!
}

/** Experiment / review tooling — Halloween curated set (not date-gated). */
export function getUpcomingSeasonalCollectionForExperiment(): SeasonalCollection {
  return getSeasonalCollection('halloween-with-little-ones')!
}

/** Days before the next theme's activeFrom when the Coming next teaser may appear. */
export const COMING_NEXT_TEASER_DAYS = 14

/** Preview route for Fall gatherings. The schedule slug stays null, so this does not go live. */
export const FALL_GATHERINGS_MOCKUP_PATH =
  '/experiment/seasonal-discovery/preview/fall-gatherings'

/** Show See mockup from 14 days before launch through the theme window, only while it is not a public collection. */
export function shouldShowSeasonalMockupLink(
  entry: SeasonalThemeScheduleEntry,
  now: Date = new Date(),
): boolean {
  if (entry.slug || entry.curated) return false
  if (entry.theme !== 'Fall gatherings') return false
  const today = pacificYmd(now)
  if (today > entry.activeUntil) return false
  return daysBetweenYmd(today, entry.activeFrom) <= COMING_NEXT_TEASER_DAYS
}


function pacificYmd(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

function daysBetweenYmd(fromYmd: string, toYmd: string): number {
  const from = Date.parse(`${fromYmd}T12:00:00Z`)
  const to = Date.parse(`${toYmd}T12:00:00Z`)
  return Math.round((to - from) / 86_400_000)
}

/**
 * Next curated seasonal collection to tease on Home-shaped surfaces.
 * Only returns a collection when Pacific today is within COMING_NEXT_TEASER_DAYS
 * before that theme's activeFrom (and the theme has not started yet).
 */
export function getComingNextSeasonalTeaser(
  now: Date = new Date(),
): SeasonalCollection | undefined {
  const today = pacificYmd(now)
  const next = SEASONAL_THEME_SCHEDULE.find(
    (entry) =>
      entry.curated &&
      entry.slug != null &&
      entry.activeFrom > today,
  )
  if (!next?.slug) return undefined

  const daysUntilStart = daysBetweenYmd(today, next.activeFrom)
  if (daysUntilStart < 1 || daysUntilStart > COMING_NEXT_TEASER_DAYS) {
    return undefined
  }

  return getSeasonalCollection(next.slug)
}

/** Resolve curated IDs in order. Prefer public catalog, then full sheet for editorial picks. */
export function resolveSeasonalEvents(
  eventIds: string[],
  catalog: Event[] = getPublicEventsFromCatalog(),
): Event[] {
  const publicById = new Map(catalog.map((event) => [event.id, event]))
  const allById = new Map(ALL_EVENTS.map((event) => [event.id, event]))
  const resolved = eventIds
    .map((id) => publicById.get(id) ?? allById.get(id))
    .filter((event): event is Event => Boolean(event))
  return collapseSoftDuplicateEvents(resolved)
}

export function seasonalCollectionPath(slug: SeasonalCollectionSlug): string {
  return `/seasonal/${slug}`
}

export function isSeasonalCollectionSlug(value: string | undefined): value is SeasonalCollectionSlug {
  return value === 'hello-fall' || value === 'halloween-with-little-ones' || value === 'holiday-magic'
}
