import type { Event } from '../types/event'
import type {
  ActivityEngagementAction,
  AnalyticsProps,
  EventOpenSource,
  FilterContext,
  ShareSubmissionType,
  ViewMode,
} from '../types/analytics'
import type { ActivityType, DayFilter, TimeFilter } from '../types/event'
import type { AgeFilter } from './ageRange'
import type { TemporalTab } from './dates'
import type { BrowseFilters } from './filters'
import { localCitySlugFromPath } from '../config/localRoutes'
import { getActiveSeasonalCollection, isSeasonalCollectionSlug } from '../data/seasonalDiscovery'
import {
  activityTypeSlug,
  ageFilterSlug,
  bucketRequestedLocation,
  citySlug,
  dateFilterSlug,
  primaryEventCategory,
  sourceContextSlug,
  timeFilterSlug,
} from './analyticsMappers'
import { isAdminPath, isPostHogDebugLocalhost, isProductionAnalyticsHost } from './analyticsHost'
import { PLAUSIBLE_SCRIPT_SRC } from './plausibleSnippet'

export { isProductionAnalyticsHost } from './analyticsHost'

const TRACKER_SCRIPT_ID = 'plausible-tracker'

export const ANALYTICS_EVENTS = {
  CITY_SELECTED: 'city_selected',
  DATE_FILTER_SELECTED: 'date_filter_selected',
  ACTIVITY_TYPE_SELECTED: 'activity_type_selected',
  TIME_FILTER_SELECTED: 'time_filter_selected',
  AGE_FILTER_SELECTED: 'age_filter_selected',
  VIEW_MODE_CHANGED: 'view_mode_changed',
  ACTIVITY_OPENED: 'activity_opened',
  VISIT_OFFICIAL_PAGE_CLICKED: 'visit_official_page_clicked',
  ADD_TO_CALENDAR_CLICKED: 'add_to_calendar_clicked',
  OPEN_ROUTE_CLICKED: 'open_route_clicked',
  ACTIVITY_SHARED: 'activity_shared',
  SHARE_FORM_OPENED: 'share_form_opened',
  SHARE_FORM_SUBMITTED: 'share_form_submitted',
  EXPANSION_WATCH_SUBMITTED: 'expansion_watch_submitted',
  OUTDATED_INFO_REPORTED: 'outdated_info_reported',
  WELCOME_SHOWN: 'welcome_shown',
  WELCOME_DISMISSED: 'welcome_dismissed',
  WELCOME_EXPLORE_CLICKED: 'welcome_explore_clicked',
  NEARBY_REQUEST_OPENED: 'nearby_request_opened',
  NEARBY_REQUEST_SUBMITTED: 'nearby_request_submitted',
  NEARBY_REQUEST_ERROR: 'nearby_request_error',
  SEASONAL_BANNER_IMPRESSION: 'seasonal_banner_impression',
  SEASONAL_BANNER_CLICKED: 'seasonal_banner_clicked',
  SEASONAL_COLLECTION_EVENT_OPENED: 'seasonal_collection_event_opened',
  GUIDE_EVENT_LINK_CLICKED: 'guide_event_link_clicked',
  GUIDE_SECTION_VIEWED: 'guide_section_viewed',
  GUIDE_SHARED: 'guide_shared',
  GUIDE_ENGAGEMENT_SUMMARY: 'guide_engagement_summary',
  GUIDE_NAV_CLICKED: 'guide_nav_clicked',
  GUIDE_EVENT_IMPRESSION: 'guide_event_impression',
  GUIDE_MAP_PREVIEW_VIEWED: 'guide_map_preview_viewed',
  GUIDE_MAP_OPENED: 'guide_map_opened',
  GUIDE_MAP_PIN_CLICKED: 'guide_map_pin_clicked',
  GUIDE_SEASONAL_HUB_CLICKED: 'guide_seasonal_hub_clicked',
  GUIDE_COLLECTION_CLICKED: 'guide_collection_clicked',
  ACTIVITY_SAVE_CLICKED: 'activity_save_clicked',
  ACTIVITY_SAVE_BLOCKED: 'activity_save_blocked',
  NEWSLETTER_SUBSCRIBED: 'newsletter_subscribed',
  NEWSLETTER_UNSUBSCRIBED: 'newsletter_unsubscribed',
  ACTIVITY_SAVED: 'activity_saved',
  ACTIVITY_UNSAVED: 'activity_unsaved',
  ACTIVITY_SYNC_FAILED: 'activity_sync_failed',
  ACTIVITY_SYNC_SUCCEEDED: 'activity_sync_succeeded',
  SAVED_SIGN_IN: 'saved_sign_in',
  SAVED_REMINDER_PROMPT_ACCEPTED: 'saved_reminder_prompt_accepted',
  SAVED_REMINDER_PROMPT_DECLINED: 'saved_reminder_prompt_declined',
  SAVED_REMINDER_ENABLED: 'saved_reminder_enabled',
  SAVED_REMINDER_DISABLED: 'saved_reminder_disabled',
  SAVED_REMINDERS_GLOBAL_ON: 'saved_reminders_global_on',
  SAVED_REMINDERS_GLOBAL_OFF: 'saved_reminders_global_off',
  SAVED_REMINDERS_ALL_OFF: 'saved_reminders_all_off',
  /** Alias names from Reminder V1 product metrics */
  REMINDER_REQUESTED: 'reminder_requested',
  REMINDER_ENABLED: 'reminder_enabled',
  REMINDER_DISABLED: 'reminder_disabled',
  REMINDER_RETURN_VISIT: 'reminder_return_visit',
} as const

type PlausibleInitOptions = {
  autoCapturePageviews?: boolean
  outboundLinks?: boolean
  formSubmissions?: boolean
  captureOnLocalhost?: boolean
  transformRequest?: (payload: Record<string, unknown>) => Record<string, unknown> | null
}

type PlausibleFn = ((event: string, options?: { props?: AnalyticsProps }) => void) & {
  init?: (options?: PlausibleInitOptions) => void
  q?: unknown[]
  o?: PlausibleInitOptions
}

declare global {
  interface Window {
    plausible?: PlausibleFn
    posthog?: {
      __loaded?: boolean
      capture: (event: string, properties?: Record<string, unknown>) => void
      captureException: (error: unknown) => void
      identify: (distinctId: string, properties?: Record<string, unknown>) => void
      reset?: () => void
      setPersonProperties?: (properties: Record<string, unknown>) => void
      people?: { set?: (properties: Record<string, unknown>) => void }
      stopSessionRecording?: () => void
    }
  }
}

/** Wait until posthog-js finished init (or fail). Does not auto-identify anyone. */
function waitForPostHogReady(timeoutMs = 5000): Promise<NonNullable<Window['posthog']>> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') {
      reject(new Error('PostHog is only available in the browser.'))
      return
    }

    const started = Date.now()

    function tryResolve(): boolean {
      const ph = window.posthog
      if (!ph || typeof ph.capture !== 'function') return false
      // Wait while the SDK reports it is still loading.
      if (ph.__loaded === false) return false
      resolve(ph)
      return true
    }

    if (tryResolve()) return

    const timer = window.setInterval(() => {
      if (tryResolve()) {
        window.clearInterval(timer)
        return
      }
      if (Date.now() - started >= timeoutMs) {
        window.clearInterval(timer)
        reject(new Error('PostHog is not initialized in this browser.'))
      }
    }, 50)
  })
}

/**
 * Admin-only: mark this browser's current PostHog person as internal owner.
 * Does not call identify('schei_internal') — that merged unrelated browsers into one person.
 * Call only from an explicit admin UI action — never on public page load.
 */
export async function markBrowserAsInternalOwner(): Promise<void> {
  const ph = await waitForPostHogReady()
  const props = { is_internal: true, user_type: 'owner' }
  if (typeof ph.setPersonProperties === 'function') {
    ph.setPersonProperties(props)
    return
  }
  if (typeof ph.people?.set === 'function') {
    ph.people.set(props)
    return
  }
  // Fallback: attach person properties via $set without changing distinct id.
  ph.capture('$set', { $set: props })
}

/** Clear PostHog identity on Clerk sign-out so the next login does not merge accounts. */
export function resetPostHogIdentity(): void {
  if (typeof window === 'undefined') return
  try {
    window.posthog?.reset?.()
  } catch {
    /* ignore */
  }
}

let analyticsInitialized = false

const BLOCKED_PROP_KEYS = new Set([
  'email',
  'name',
  'firstname',
  'first_name',
  'lastname',
  'last_name',
  'title',
  'address',
  'phone',
  'message',
  'content',
  'note',
  'usernote',
  'description',
  'submission',
  'additionalinfo',
  'eventname',
  'event_name_text',
  'child',
  'childname',
  'child_name',
  'age',
  'birthday',
  'payload',
])

export function isAnalyticsEnabled(): boolean {
  return isProductionAnalyticsHost()
}

function isPostHogCaptureEnabled(): boolean {
  return isProductionAnalyticsHost() || isPostHogDebugLocalhost()
}

/** Use window.posthog from instrumentation-client — never import posthog-js here (Netlify SSR). */
function capturePostHog(eventName: string, props?: AnalyticsProps): void {
  if (typeof window === 'undefined' || !isPostHogCaptureEnabled()) return
  if (isAdminPath(window.location.pathname)) return

  window.posthog?.capture(eventName, props as Record<string, unknown> | undefined)
}

/** Ensure queue stub + tracker script exist before any track/init call. */
function ensurePlausibleLoaded(): void {
  if (typeof window === 'undefined' || !isAnalyticsEnabled()) return

  window.plausible =
    window.plausible ||
    function () {
      // eslint-disable-next-line prefer-rest-params
      ;(window.plausible!.q = window.plausible!.q || []).push(arguments)
    }
  window.plausible.init =
    window.plausible.init ||
    function (i) {
      window.plausible!.o = i || {}
    }

  const alreadyInjected =
    Boolean(document.getElementById(TRACKER_SCRIPT_ID)) ||
    Array.from(document.scripts).some((script) => script.src.includes('plausible.io/js/'))

  if (alreadyInjected) return

  const script = document.createElement('script')
  script.id = TRACKER_SCRIPT_ID
  script.async = true
  script.src = PLAUSIBLE_SCRIPT_SRC
  document.head.appendChild(script)
}

function sanitizeProps(props?: AnalyticsProps): AnalyticsProps | undefined {
  if (!props) return undefined

  const clean: AnalyticsProps = {}
  for (const [key, value] of Object.entries(props)) {
    const normalized = key.trim().toLowerCase()
    if (BLOCKED_PROP_KEYS.has(normalized)) continue
    if (typeof value === 'string' && (value.includes('@') || value.length > 120)) continue
    clean[key] = value
  }
  return Object.keys(clean).length > 0 ? clean : undefined
}

function transformRequest(payload: Record<string, unknown>): Record<string, unknown> | null {
  if (typeof window !== 'undefined' && isAdminPath(window.location.pathname)) {
    return null
  }

  const props = payload.props
  if (props && typeof props === 'object' && !Array.isArray(props)) {
    const clean = sanitizeProps(props as AnalyticsProps)
    if (clean) {
      payload.props = clean
    } else {
      delete payload.props
    }
  }

  return payload
}

export function initAnalytics(): void {
  if (!isAnalyticsEnabled() || analyticsInitialized || typeof window === 'undefined') return

  ensurePlausibleLoaded()

  window.plausible?.init?.({
    autoCapturePageviews: false,
    outboundLinks: true,
    formSubmissions: true,
    captureOnLocalhost: false,
    transformRequest,
  })

  analyticsInitialized = true
}

export interface PageViewInfo {
  page: string
  path: string
  city?: string
  guideSlug?: string
  entryPoint?: string
  collectionSlug?: string
}

const GUIDE_ENTRY_POINTS = new Set(['home', 'browse', 'collection', 'instagram', 'xiaohongshu', 'google'])

function guideEntryPoint(search: string): string {
  const query = search.startsWith('?') ? search.slice(1) : search
  const params = new URLSearchParams(query)
  const utm = params.get('utm_source')?.trim().toLowerCase() ?? ''
  const utmAlias =
    utm === 'ig' ? 'instagram' : utm === 'xhs' || utm === 'redbook' ? 'xiaohongshu' : utm
  if (GUIDE_ENTRY_POINTS.has(utmAlias)) return utmAlias

  const entry = params.get('entry')?.trim().toLowerCase() ?? ''
  if (entry === 'home' || entry === 'browse' || entry === 'collection') return entry

  if (typeof window !== 'undefined' && document.referrer) {
    try {
      const ref = new URL(document.referrer)
      if (ref.host === window.location.host) {
        if (ref.pathname === '/') return 'home'
        if (ref.pathname === '/browse') return 'browse'
        if (
          ref.pathname.includes('/experiment/seasonal-discovery/') ||
          ref.pathname === '/seasonal' ||
          ref.pathname.startsWith('/seasonal/')
        ) {
          return 'collection'
        }
      }
    } catch {
      // Ignore a referrer that is not a URL.
    }
  }

  return 'direct'
}

function seasonalCollectionSlug(pathname: string): string | null {
  const experiment = pathname.match(/^\/experiment\/seasonal-discovery\/([a-z0-9-]+)$/)
  if (experiment && isSeasonalCollectionSlug(experiment[1])) return experiment[1]
  const pub = pathname.match(/^\/seasonal\/([a-z0-9-]+)$/)
  if (pub && isSeasonalCollectionSlug(pub[1])) return pub[1]
  if (pathname === '/seasonal') return getActiveSeasonalCollection()?.slug ?? null
  return null
}

export function resolvePageView(pathname: string, search = ''): PageViewInfo | null {
  if (isAdminPath(pathname)) return null

  const guideMatch = pathname.match(/^\/guides\/([a-z0-9-]{1,80})$/)
  if (guideMatch) {
    return {
      page: 'guide',
      path: pathname,
      guideSlug: guideMatch[1],
      entryPoint: guideEntryPoint(search),
    }
  }

  const citySlug = localCitySlugFromPath(pathname)
  if (citySlug) {
    return { page: 'city_page', path: pathname, city: citySlug.replace(/-/g, '_') }
  }

  if (pathname === '/') return { page: 'home', path: pathname }
  if (pathname === '/guides') return { page: 'guides', path: pathname }
  if (pathname === '/browse' || pathname === '/browse-v2') {
    const view = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search).get('view')
    if (view === 'map') return { page: 'map', path: pathname }
    return { page: 'browse', path: pathname }
  }
  if (pathname === '/map') return { page: 'map', path: pathname }
  if (pathname === '/share') return { page: 'share', path: pathname }
  if (pathname === '/about') return { page: 'about', path: pathname }
  if (pathname === '/saved') return { page: 'saved', path: pathname }
  if (pathname.startsWith('/event/')) return { page: 'event_detail', path: pathname }

  const collectionSlug = seasonalCollectionSlug(pathname)
  if (collectionSlug) {
    return { page: 'seasonal_collection', path: pathname, collectionSlug }
  }

  return null
}

/** Stable id for one pageview. Filter query changes do not change it; map view does. */
export function pageViewIdentity(pathname: string, search = ''): string | null {
  const info = resolvePageView(pathname, search)
  if (!info) return null
  return [info.page, info.path, info.city ?? '', info.guideSlug ?? '', info.collectionSlug ?? ''].join('|')
}

/** @deprecated Use resolvePageView */
export function pageNameFromPath(pathname: string): string | null {
  return resolvePageView(pathname)?.page ?? null
}

export function trackPageView(pathname: string, search?: string): void {
  if (isAdminPath(pathname)) {
    if (typeof window !== 'undefined') window.posthog?.stopSessionRecording?.()
    return
  }

  const query = search ?? (typeof window !== 'undefined' ? window.location.search : '')
  const normalizedQuery = query && !query.startsWith('?') ? `?${query}` : query
  const info = resolvePageView(pathname, normalizedQuery)
  if (!info) return

  const props = sanitizeProps({
    page: info.page,
    path: info.path,
    ...(info.city ? { city: info.city } : {}),
    ...(info.guideSlug ? { guide_slug: info.guideSlug } : {}),
    ...(info.entryPoint ? { entry_point: info.entryPoint } : {}),
    ...(info.collectionSlug ? { collection_slug: info.collectionSlug } : {}),
  })

  if (isAnalyticsEnabled()) {
    initAnalytics()
    if (window.plausible) {
      window.plausible('pageview', props ? { props } : undefined)
    }
  }

  // PostHog SPA pageviews need $current_url for Pages / path breakdowns.
  const currentUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${pathname}${normalizedQuery}`
      : `${pathname}${normalizedQuery}`
  capturePostHog('$pageview', {
    ...(props ?? {}),
    $current_url: currentUrl,
  })
}

export function track(eventName: string, props?: AnalyticsProps): void {
  if (typeof window !== 'undefined' && isAdminPath(window.location.pathname)) return

  const clean = sanitizeProps(props)

  if (isAnalyticsEnabled()) {
    initAnalytics()
    window.plausible?.(eventName, clean ? { props: clean } : undefined)
  }

  capturePostHog(eventName, clean)
}

export function trackEvent(eventName: string, props?: AnalyticsProps): void {
  track(eventName, props)
}

let lastOpenedEvent: { eventId: string; sourcePage: string; guideSlug?: string } | null = null

function activityProps(event: Event): AnalyticsProps {
  const props: AnalyticsProps = {
    event_id: event.id,
    event_city: citySlug(event.city),
    event_category: primaryEventCategory(event),
  }
  if (lastOpenedEvent?.eventId === event.id && lastOpenedEvent.guideSlug) {
    props.guide_slug = lastOpenedEvent.guideSlug
  }
  return props
}

export function trackCitySelected(city: string, context: FilterContext): void {
  trackEvent(ANALYTICS_EVENTS.CITY_SELECTED, {
    city: citySlug(city),
    context,
  })
}

export function trackDateFilterSelected(
  dateFilter: DayFilter | TemporalTab,
  context: FilterContext,
): void {
  trackEvent(ANALYTICS_EVENTS.DATE_FILTER_SELECTED, {
    date_filter: dateFilterSlug(dateFilter),
    context,
  })
}

export function trackActivityTypeSelected(activityType: ActivityType): void {
  trackEvent(ANALYTICS_EVENTS.ACTIVITY_TYPE_SELECTED, {
    activity_type: activityTypeSlug(activityType),
  })
}

export function trackTimeFilterSelected(timeFilter: TimeFilter): void {
  trackEvent(ANALYTICS_EVENTS.TIME_FILTER_SELECTED, {
    time_filter: timeFilterSlug(timeFilter),
  })
}

export function trackAgeFilterSelected(ageFilter: AgeFilter): void {
  trackEvent(ANALYTICS_EVENTS.AGE_FILTER_SELECTED, {
    age_filter: ageFilterSlug(ageFilter),
  })
}

export function trackViewModeChanged(viewMode: ViewMode): void {
  trackEvent(ANALYTICS_EVENTS.VIEW_MODE_CHANGED, { view_mode: viewMode })
}

export function guideSlugFromLocationSearch(search: string): string | undefined {
  const query = search.startsWith('?') ? search.slice(1) : search
  const value = new URLSearchParams(query).get('from_guide')?.trim() ?? ''
  if (!/^[a-z0-9-]{1,80}$/.test(value)) return undefined
  return value
}

export function trackGuideEventLinkClicked(
  guideSlug: string,
  eventId: string,
  extras?: AnalyticsProps,
): void {
  if (!/^[a-z0-9-]{1,80}$/.test(guideSlug)) return
  if (!eventId.trim()) return
  trackEvent(ANALYTICS_EVENTS.GUIDE_EVENT_LINK_CLICKED, {
    guide_slug: guideSlug,
    event_id: eventId,
    ...(extras ?? {}),
  })
}

export function trackGuideSectionViewed(
  guideSlug: string,
  sectionId: string,
  extras?: AnalyticsProps,
): void {
  if (!/^[a-z0-9-]{1,80}$/.test(guideSlug)) return
  if (!/^[a-z0-9-]{1,80}$/.test(sectionId)) return
  trackEvent(ANALYTICS_EVENTS.GUIDE_SECTION_VIEWED, {
    guide_slug: guideSlug,
    section_id: sectionId,
    ...(extras ?? {}),
  })
}

export function trackGuideShared(guideSlug: string, extras?: AnalyticsProps): void {
  if (!/^[a-z0-9-]{1,80}$/.test(guideSlug)) return
  trackEvent(ANALYTICS_EVENTS.GUIDE_SHARED, { guide_slug: guideSlug, ...(extras ?? {}) })
}

export function trackGuideNavClicked(
  guideSlug: string,
  sectionId: string,
  navPlacement: 'mobile_sticky' | 'desktop_toc' | 'index',
  extras?: AnalyticsProps,
): void {
  if (!/^[a-z0-9-]{1,80}$/.test(guideSlug)) return
  if (!/^[a-z0-9-]{1,80}$/.test(sectionId)) return
  trackEvent(ANALYTICS_EVENTS.GUIDE_NAV_CLICKED, {
    guide_slug: guideSlug,
    section_id: sectionId,
    nav_placement: navPlacement,
    ...(extras ?? {}),
  })
}

export function trackGuideMapOpened(guideSlug: string, extras?: AnalyticsProps): void {
  if (!/^[a-z0-9-]{1,80}$/.test(guideSlug)) return
  trackEvent(ANALYTICS_EVENTS.GUIDE_MAP_OPENED, {
    guide_slug: guideSlug,
    ...(extras ?? {}),
  })
}

export function trackGuideMapPinClicked(
  guideSlug: string,
  eventId: string | undefined,
  placeSlug: string,
  extras?: AnalyticsProps,
): void {
  if (!/^[a-z0-9-]{1,80}$/.test(guideSlug)) return
  trackEvent(ANALYTICS_EVENTS.GUIDE_MAP_PIN_CLICKED, {
    guide_slug: guideSlug,
    place_slug: placeSlug,
    ...(eventId ? { event_id: eventId } : {}),
    ...(extras ?? {}),
  })
}

export function trackGuideSeasonalHubClicked(
  guideSlug: string,
  ctaPlacement: string,
  destinationPath: string,
  extras?: AnalyticsProps,
): void {
  if (!/^[a-z0-9-]{1,80}$/.test(guideSlug)) return
  trackEvent(ANALYTICS_EVENTS.GUIDE_SEASONAL_HUB_CLICKED, {
    guide_slug: guideSlug,
    cta_placement: ctaPlacement,
    destination_type: 'seasonal_hub',
    destination_path: destinationPath,
    ...(extras ?? {}),
  })
}

export function trackGuideCollectionClicked(
  guideSlug: string,
  ctaPlacement: string,
  destinationPath: string,
  extras?: AnalyticsProps,
): void {
  if (!/^[a-z0-9-]{1,80}$/.test(guideSlug)) return
  trackEvent(ANALYTICS_EVENTS.GUIDE_COLLECTION_CLICKED, {
    guide_slug: guideSlug,
    cta_placement: ctaPlacement,
    destination_type: 'collection',
    destination_path: destinationPath,
    ...(extras ?? {}),
  })
}

export function trackActivityOpened(
  event: Event,
  source: EventOpenSource,
  extras?: { guide_slug?: string },
): void {
  const sourcePage = sourceContextSlug(source)
  lastOpenedEvent = {
    eventId: event.id,
    sourcePage,
    ...(extras?.guide_slug ? { guideSlug: extras.guide_slug } : {}),
  }
  trackEvent(ANALYTICS_EVENTS.ACTIVITY_OPENED, {
    ...activityProps(event),
    source_context: sourcePage,
    ...(extras?.guide_slug ? { guide_slug: extras.guide_slug } : {}),
  })
}

export function trackActivityEngagement(action: ActivityEngagementAction, event: Event): void {
  trackEvent(action, activityProps(event))
}

export function trackShareFormOpened(sourceContext: string): void {
  trackEvent(ANALYTICS_EVENTS.SHARE_FORM_OPENED, { source_context: sourceContext })
}

export function trackShareFormSubmitted(submissionType: ShareSubmissionType): void {
  trackEvent(ANALYTICS_EVENTS.SHARE_FORM_SUBMITTED, { submission_type: submissionType })
}

export function trackExpansionWatchSubmitted({
  requestedLocation,
  sourceContext,
}: {
  requestedLocation: string
  sourceContext: string
}): void {
  trackEvent(ANALYTICS_EVENTS.EXPANSION_WATCH_SUBMITTED, {
    requested_location: bucketRequestedLocation(requestedLocation),
    source_context: sourceContext,
  })
}

export function trackWelcomeShown(page: string): void {
  trackEvent(ANALYTICS_EVENTS.WELCOME_SHOWN, { page })
}

export function trackWelcomeDismissed(page: string): void {
  trackEvent(ANALYTICS_EVENTS.WELCOME_DISMISSED, { page })
}

export function trackWelcomeExploreClicked(page: string): void {
  trackEvent(ANALYTICS_EVENTS.WELCOME_EXPLORE_CLICKED, { page })
}

function themeSlug(slug: string): string {
  return slug.trim().toLowerCase().replace(/-/g, '_')
}

/** Home / browse seasonal band became visible (once per mount). */
export function trackSeasonalBannerImpression({
  themeSlug: theme,
  placement = 'home',
  page = 'home',
}: {
  themeSlug: string
  placement?: string
  page?: string
}): void {
  trackEvent(ANALYTICS_EVENTS.SEASONAL_BANNER_IMPRESSION, {
    theme_slug: themeSlug(theme),
    placement,
    page,
  })
}

/** User clicked the seasonal banner CTA (e.g. See all → collection). */
export function trackSeasonalBannerClicked({
  themeSlug: theme,
  clickTarget = 'see_all',
  placement = 'home',
  page = 'home',
}: {
  themeSlug: string
  clickTarget?: string
  placement?: string
  page?: string
}): void {
  trackEvent(ANALYTICS_EVENTS.SEASONAL_BANNER_CLICKED, {
    theme_slug: themeSlug(theme),
    click_target: clickTarget,
    placement,
    page,
  })
}

/** User opened an activity from the seasonal banner carousel. */
export function trackSeasonalCollectionEventOpened({
  event,
  themeSlug: theme,
  placement = 'home',
  page = 'home',
}: {
  event: Event
  themeSlug: string
  placement?: string
  page?: string
}): void {
  trackEvent(ANALYTICS_EVENTS.SEASONAL_COLLECTION_EVENT_OPENED, {
    ...activityProps(event),
    theme_slug: themeSlug(theme),
    placement,
    page,
  })
}

export function trackNearbyRequestOpened({
  source,
  page,
}: {
  source: string
  page: string
}): void {
  trackEvent(ANALYTICS_EVENTS.NEARBY_REQUEST_OPENED, { source, page })
}

export function trackNearbyRequestSubmitted({
  source,
  page,
  requestedLocation,
}: {
  source: string
  page: string
  requestedLocation: string
}): void {
  trackEvent(ANALYTICS_EVENTS.NEARBY_REQUEST_SUBMITTED, {
    source,
    page,
    requested_location: bucketRequestedLocation(requestedLocation),
  })
}

export function trackNearbyRequestError({
  source,
  page,
}: {
  source: string
  page: string
}): void {
  trackEvent(ANALYTICS_EVENTS.NEARBY_REQUEST_ERROR, { source, page })
}

export function trackOutdatedInfoReported(event: Event): void {
  trackEvent(ANALYTICS_EVENTS.OUTDATED_INFO_REPORTED, activityProps(event))
}

export function trackBrowseFiltersApplied(prev: BrowseFilters, next: BrowseFilters): void {
  if (prev.city !== next.city) {
    trackCitySelected(next.city, 'browse')
  }

  if (prev.day !== next.day) {
    trackDateFilterSelected(next.day, 'browse')
  }

  if (prev.time !== next.time) {
    trackTimeFilterSelected(next.time)
  }

  if (prev.age !== next.age) {
    trackAgeFilterSelected(next.age)
  }

  if (prev.types.join(',') !== next.types.join(',')) {
    const added = next.types.filter((type) => !prev.types.includes(type))
    for (const type of added) {
      trackActivityTypeSelected(type)
    }
  }
}

export function trackNewsletterSubscribed(signupSource: string): void {
  trackEvent(ANALYTICS_EVENTS.NEWSLETTER_SUBSCRIBED, { signup_source: signupSource })
}

export function trackNewsletterUnsubscribed(): void {
  trackEvent(ANALYTICS_EVENTS.NEWSLETTER_UNSUBSCRIBED)
}
