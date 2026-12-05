import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { usePathname } from 'next/navigation'
import { PuddlesPicksCard } from '../components/picks/PuddlesPicksHome'
import { getPublicEventsFromCatalog } from '../data/events'
import { useLaunchStagingCatalog } from '../context/LaunchStagingContext'
import { BrowseEventCard } from '../components/BrowseEventCard'
import type { Event } from '../types/event'
import { DiscoveryEmptyState } from '../components/empty-states/DiscoveryEmptyState'
import { DiscoveryFilterChip } from '../components/filters/DiscoveryFilterChip'
import {
  WhereWhenPillFilters,
  type WhereWhenCityValue,
} from '../components/filters/WhereWhenPillFilters'
import { FilterPopover, type FilterPopoverType } from '../components/FilterPopover'
import { FilterSheet, type FilterSheetType } from '../components/FilterSheet'
import { PageContainer } from '../components/layout/PageContainer'
import { Footer } from '../components/layout/Footer'
import { AppHeader } from '../components/layout/AppHeader'
import { BrowseLocationPill } from '../components/layout/BrowseLocationPill'
import { getBrowseLocationLabel } from '../components/layout/BrandLockup'
import { HomeMapPreview } from '../components/home/HomeMapPreview'
import {
  HOME_EXPERIMENT_REFINED_SUPPORTING_LINE,
  HOME_PAGE_HEADLINE,
} from './homeExperimentAccentShared'
import {
  PUDDLES_WORDMARK_LOGO_SRC,
  PUDDLES_WORDMARK_LOGO_SRC_2X,
} from './experimentShared'
import { useUserLocation } from '../hooks/useUserLocation'
import { useApp } from '../context/AppContext'
import { useEventNavigation } from '../hooks/useEventNavigation'
import {
  DEFAULT_BROWSE_FILTERS,
  filterEvents,
  sortEventsBySchedule,
  type BrowseFilters,
} from '../utils/filters'
import { eventMatchesPickedYmd } from '../utils/pickedDate'
import type { TemporalTab } from '../utils/dates'
import { getFirstTemporalTabWithEvents, getTemporalTabs, ymdForTemporalTab } from '../utils/dates'
import {
  NEARBY_RADIUS_MILES,
  filterEventsByRadius,
  sortEventsByDistance,
} from '../utils/geo'
import {
  trackCitySelected,
  trackDateFilterSelected,
} from '../utils/analytics'
import { homeFiltersToBrowseFilters, getHomeResultsSummaryRefined } from '../utils/homeMapPreview'
import { getHomeFilterResultsSummary } from '../utils/browseResultsCopy'
import { CORE_CITIES_FILTER, OTHER_CITIES_FILTER } from '../utils/cityRegions'
import {
  allocateHomePreview,
  allocateSingleListPreview,
  partitionHomeEvents,
} from '../utils/homeDiscoverySections'
import {
  clearLiveHomeUiState,
  readHomeReturnSnapshot,
  rememberHomeUiState,
  scheduleConsumeHomeReturnSnapshot,
  subscribeHomeReturn,
  type HomeReturnSnapshot,
} from '../utils/homeReturnState'

type CityValue =
  | 'all'
  | 'other'
  | 'Atherton'
  | 'Los Altos'
  | 'Menlo Park'
  | 'Mountain View'
  | 'Palo Alto'
  | 'Sunnyvale'

type WhereMode =
  | { kind: 'nearby' }
  | { kind: 'city'; value: CityValue }

function isDesktopViewport() {
  return typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches
}

function getResultsSummary({
  whereMode,
  eventCount,
  hasNearbyCoords,
}: {
  whereMode: WhereMode
  eventCount: number
  hasNearbyCoords: boolean
}): string | null {
  if (whereMode.kind === 'nearby' && !hasNearbyCoords) return null

  if (eventCount === 0) {
    if (whereMode.kind === 'nearby') {
      return `No activities found within ${NEARBY_RADIUS_MILES} mi of you`
    }

    if (whereMode.value === 'all') return 'No activities found in all cities'
    if (whereMode.value === 'other') return 'No activities found around the Bay'
    return `No activities found in ${whereMode.value}`
  }

  if (whereMode.kind === 'nearby') {
    return getHomeFilterResultsSummary({
      whereMode: { kind: 'nearby' },
      eventCount,
      hasNearbyCoords,
    })
  }

  return getHomeFilterResultsSummary({
    whereMode: { kind: 'city', value: whereMode.value },
    eventCount,
    hasNearbyCoords: true,
  })
}

export type HomeHeroVariant = 'default' | 'experiment1' | 'experiment2' | 'refined'

export type HomeLayoutVariant = 'default' | 'refined'

interface HomeExperimentPageProps {
  shellClassName?: string
  pageClassName?: string
  heroVariant?: HomeHeroVariant
  layout?: HomeLayoutVariant
  trailing?: ReactNode
  /** Renders after the main results feed, before share CTA. */
  afterResults?: ReactNode
  /** Renders after Where/When + map, before the results list. */
  beforeResults?: ReactNode
  /** Renders above Where/When filters, before map + results. */
  beforeFilters?: ReactNode
  /** Append venue to result card titles when useful. Default off. */
  appendVenueToTitle?: boolean
  /** Append venue after date · time on result cards. Default off. */
  appendVenueToWhen?: boolean
  /** Venue after date · time on wide cards; own line when the card is under 280px. */
  venueResponsive?: boolean
  /** Renders at the top of page content, below header. */
  leading?: ReactNode
  /** Renders flush under the nav inside the sticky header (e.g. promo bar). */
  headerBelow?: ReactNode
  /** Full-bleed band between header and page content (e.g. seasonal hero). */
  topBand?: ReactNode
  /** Refined layout — place “All cities · N activities” with results (default) or under hero (`after-hero`). */
  refinedSummaryPlacement?: 'with-results' | 'after-hero'
  logoOnly?: boolean
  logoSrc?: string
  logoSrc2x?: string
  showBrandName?: boolean
  /** Override catalog source (defaults to launch staging context when active). */
  getEventsCatalog?: () => ReturnType<typeof getPublicEventsFromCatalog>
  /** Chip bars (default) or Airbnb-style Where/When pill (experiment mock). */
  filterVariant?: 'chips' | 'where-when-pill'
}

function HomeExperimentHero({ variant }: { variant: HomeHeroVariant }) {
  if (variant === 'refined') {
    return (
      <header className="home-experiment-intro home-experiment-intro--refined">
        <h1 className="home-experiment-title home-experiment-refined-title">{HOME_PAGE_HEADLINE}</h1>
        <p className="home-experiment-refined-supporting">{HOME_EXPERIMENT_REFINED_SUPPORTING_LINE}</p>
      </header>
    )
  }

  if (variant === 'experiment1') {
    return (
      <header className="home-experiment-intro">
        <h1 className="home-experiment-hero-headline">{HOME_PAGE_HEADLINE}</h1>
      </header>
    )
  }

  return (
    <header className="home-experiment-intro">
      <p className="home-experiment-brand-line">
        <span className="home-experiment-brand-name">Puddles</span>
        <span className="home-experiment-brand-tag"> the tot map</span>
      </p>
      <h1 className="home-experiment-title">{HOME_PAGE_HEADLINE}</h1>
    </header>
  )
}

export function HomeExperimentPage({
  shellClassName,
  pageClassName,
  heroVariant = 'default',
  layout = 'default',
  trailing,
  afterResults,
  beforeResults,
  beforeFilters,
  leading,
  headerBelow,
  topBand,
  appendVenueToTitle = false,
  appendVenueToWhen = false,
  venueResponsive = false,
  refinedSummaryPlacement = 'with-results',
  logoOnly = false,
  logoSrc = PUDDLES_WORDMARK_LOGO_SRC,
  logoSrc2x = PUDDLES_WORDMARK_LOGO_SRC_2X,
  showBrandName = false,
  getEventsCatalog,
  filterVariant = 'chips',
}: HomeExperimentPageProps = {}) {
  const { getCatalog: getLaunchCatalog } = useLaunchStagingCatalog()
  const resolveCatalog = useCallback(
    () => (getEventsCatalog ? getEventsCatalog() : getLaunchCatalog()),
    [getEventsCatalog, getLaunchCatalog],
  )
  const { browseFilters, setBrowseFilters } = useApp()
  const openEvent = useEventNavigation()
  const nextPathname = usePathname()
  const restoredOnInitRef = useRef(Boolean(typeof window !== 'undefined' && readHomeReturnSnapshot()))
  const didInitHomeUiRef = useRef(false)
  const [whereMode, setWhereMode] = useState<WhereMode>(() => {
    return readHomeReturnSnapshot()?.whereMode ?? { kind: 'city', value: 'all' }
  })
  const [temporalTab, setLocalTemporalTab] = useState<TemporalTab>(() => {
    return readHomeReturnSnapshot()?.temporalTab ?? 'today'
  })
  const [pickedYmd, setPickedYmd] = useState<string | null>(null)
  const [openPopover, setOpenPopover] = useState<FilterPopoverType>(null)
  const [openSheet, setOpenSheet] = useState<FilterSheetType>(null)
  const { coords, isRequesting, requestLocation } = useUserLocation()

  const tabs = getTemporalTabs()
  const locationCity =
    whereMode.kind === 'nearby' ? 'nearby' : whereMode.value
  const locationFilters: BrowseFilters = {
    ...DEFAULT_BROWSE_FILTERS,
    city: locationCity,
    cityLocked: locationCity !== 'all',
  }
  const locationLabel =
    whereMode.kind === 'nearby'
      ? 'Nearby'
      : whereMode.value === 'all'
        ? 'All Cities'
        : getBrowseLocationLabel(whereMode.value)

  rememberHomeUiState({ temporalTab, whereMode })

  function openLocationFilter() {
    setOpenPopover(null)
    if (isDesktopViewport()) setOpenPopover('location')
    else setOpenSheet('location')
  }

  function applyHomeLocation(next: BrowseFilters) {
    if (next.city === 'nearby') {
      handleNearbySelect()
      return
    }
    handleCitySelect(next.city as CityValue)
  }

  const applyHomeSnapshot = useCallback((snapshot: HomeReturnSnapshot) => {
    restoredOnInitRef.current = true
    setWhereMode(snapshot.whereMode)
    setLocalTemporalTab(snapshot.temporalTab)
    const scrollY = snapshot.scrollY
    requestAnimationFrame(() => {
      window.scrollTo({ top: scrollY, left: 0, behavior: 'instant' })
    })
  }, [])

  const restoreHomeScroll = useCallback((scrollY: number) => {
    requestAnimationFrame(() => {
      window.scrollTo({ top: scrollY, left: 0, behavior: 'instant' })
    })
  }, [])

  useEffect(() => {
    if (didInitHomeUiRef.current) return
    didInitHomeUiRef.current = true

    const snapshot = readHomeReturnSnapshot()
    if (snapshot) {
      applyHomeSnapshot(snapshot)
      if (snapshot.whereMode.kind === 'nearby') {
        void requestLocation()
      }
      return
    }

    if (restoredOnInitRef.current) return
    restoredOnInitRef.current = true
    const pool = filterEvents(resolveCatalog(), { city: 'all' })
    setLocalTemporalTab(getFirstTemporalTabWithEvents(pool))
  }, [applyHomeSnapshot, requestLocation, resolveCatalog])

  useEffect(() => {
    if (nextPathname.startsWith('/event/')) return
    const snapshot = readHomeReturnSnapshot()
    if (!snapshot) return
    restoreHomeScroll(snapshot.scrollY)
    scheduleConsumeHomeReturnSnapshot()
  }, [nextPathname, restoreHomeScroll])

  useEffect(() => {
    return subscribeHomeReturn(() => {
      const snapshot = readHomeReturnSnapshot()
      if (!snapshot) return
      restoreHomeScroll(snapshot.scrollY)
      if (!nextPathname.startsWith('/event/')) {
        scheduleConsumeHomeReturnSnapshot()
      }
    })
  }, [nextPathname, restoreHomeScroll])

  useEffect(() => {
    return () => {
      clearLiveHomeUiState()
    }
  }, [])

  const filterYmd = useMemo(() => {
    if (pickedYmd) return pickedYmd
    if (temporalTab === 'today' || temporalTab === 'tomorrow') {
      return ymdForTemporalTab(temporalTab)
    }
    return null
  }, [pickedYmd, temporalTab])

  const events = useMemo(() => {
    const base = filterEvents(resolveCatalog(), {
      city: whereMode.kind === 'city' && whereMode.value !== 'all' ? whereMode.value : 'all',
      temporalTab: pickedYmd ? undefined : temporalTab,
    }).filter((event) => (pickedYmd ? eventMatchesPickedYmd(event, pickedYmd) : true))

    if (whereMode.kind === 'nearby' && coords) {
      return sortEventsByDistance(
        filterEventsByRadius(base, coords, NEARBY_RADIUS_MILES),
        coords,
      )
    }

    return sortEventsBySchedule(base, new Date(), { forYmd: filterYmd })
  }, [whereMode, temporalTab, pickedYmd, filterYmd, coords, resolveCatalog])

  const feedKey = useMemo(
    () =>
      `${whereMode.kind}|${whereMode.kind === 'city' ? whereMode.value : 'nearby'}|${temporalTab}|${pickedYmd ?? ''}|${coords?.lat ?? ''}|${coords?.lng ?? ''}`,
    [whereMode, temporalTab, pickedYmd, coords],
  )

  const requestNearbyLocation = useCallback(async () => {
    const nextCoords = await requestLocation()
    if (!nextCoords) {
      setWhereMode({ kind: 'city', value: 'all' })
      return false
    }
    return true
  }, [requestLocation])

  function pickFirstTabForCity(city: CityValue) {
    setPickedYmd(null)
    const pool = filterEvents(resolveCatalog(), { city: city === 'all' ? 'all' : city })
    setLocalTemporalTab(getFirstTemporalTabWithEvents(pool))
  }

  function handleNearbySelect() {
    if (whereMode.kind === 'nearby' && coords) return
    setWhereMode({ kind: 'nearby' })
    pickFirstTabForCity('all')
    trackCitySelected('nearby', 'home')
    void requestNearbyLocation()
  }

  function handleCitySelect(value: CityValue) {
    if (whereMode.kind === 'city' && whereMode.value === value) return
    setWhereMode({ kind: 'city', value })
    pickFirstTabForCity(value)
    trackCitySelected(value === 'all' ? 'all' : value, 'home')
  }

  function handleDayChange(day: TemporalTab) {
    setPickedYmd(null)
    if (day === temporalTab) return
    setLocalTemporalTab(day)
    trackDateFilterSelected(day, 'home')
  }

  function handlePickDate(ymd: string) {
    setPickedYmd(ymd)
  }

  const isRefinedLayout = layout === 'refined'

  const resultsSummary = useMemo(() => {
    if (isRequesting) return null

    if (isRefinedLayout) {
      return getHomeResultsSummaryRefined({
        whereMode,
        eventCount: events.length,
        hasNearbyCoords: whereMode.kind === 'nearby' && Boolean(coords),
      })
    }

    return getResultsSummary({
      whereMode,
      eventCount: events.length,
      hasNearbyCoords: whereMode.kind === 'nearby' && Boolean(coords),
    })
  }, [isRefinedLayout, whereMode, events.length, coords, isRequesting])

  const showEmpty = events.length === 0 && !isRequesting

  const emptyStateVariant = useMemo(() => {
    if (!isRefinedLayout) return 'default' as const
    if (whereMode.kind === 'nearby' && !coords) return 'nearby-denied' as const
    return 'refined-home' as const
  }, [isRefinedLayout, whereMode, coords])

  const handleNavigateToMap = useCallback(() => {
    setBrowseFilters(homeFiltersToBrowseFilters(whereMode, temporalTab, browseFilters))
  }, [browseFilters, setBrowseFilters, temporalTab, whereMode])

  const goBrowseWithCity = useCallback(
    (city: string) => {
      setBrowseFilters({
        ...browseFilters,
        city,
        day: temporalTab,
        cityLocked: city !== 'all',
      })
    },
    [browseFilters, setBrowseFilters, temporalTab],
  )

  const handleSeeMoreCurrent = useCallback(() => {
    setBrowseFilters(homeFiltersToBrowseFilters(whereMode, temporalTab, browseFilters))
  }, [browseFilters, setBrowseFilters, temporalTab, whereMode])

  const isAllCities =
    whereMode.kind === 'city' && whereMode.value === 'all'

  const groupedPreview = useMemo(() => {
    if (!isAllCities) return null
    const { peninsula, bay } = partitionHomeEvents(events)
    return allocateHomePreview(peninsula, bay)
  }, [isAllCities, events])

  const singlePreview = useMemo(() => {
    if (isAllCities) return null
    return allocateSingleListPreview(events)
  }, [isAllCities, events])

  const mapPreviewEvents = events

  const renderEventCard = (event: Event) => (
    <BrowseEventCard
      key={event.id}
      event={event}
      appendVenueToTitle={appendVenueToTitle}
      appendVenueToWhen={appendVenueToWhen}
      venueResponsive={venueResponsive}
      forYmd={filterYmd}
      onClick={() => openEvent(event, 'home', { viewMode: 'list' })}
    />
  )

  const renderSeeMoreLink = (label: string, onNavigate: () => void) => (
    <Link to="/browse" className="home-discovery-see-more" onClick={onNavigate}>
      {label}
    </Link>
  )

  const renderEventSection = ({
    title,
    sectionEvents,
    seeMoreLabel,
    onSeeMore,
    showSeeMore,
  }: {
    title?: string
    sectionEvents: Event[]
    seeMoreLabel?: string
    onSeeMore?: () => void
    showSeeMore?: boolean
  }) => {
    if (sectionEvents.length === 0) return null
    return (
      <div className="home-discovery-section">
        {title ? <h2 className="home-discovery-section__title">{title}</h2> : null}
        <div className="browse-event-grid">{sectionEvents.map(renderEventCard)}</div>
        {showSeeMore && seeMoreLabel && onSeeMore
          ? renderSeeMoreLink(seeMoreLabel, onSeeMore)
          : null}
      </div>
    )
  }

  const renderMapPreview = () => (
    <HomeMapPreview
      events={mapPreviewEvents}
      resetKey={feedKey}
      whereMode={whereMode}
      temporalTab={temporalTab}
      eventCount={mapPreviewEvents.length}
      hasNearbyCoords={whereMode.kind === 'nearby' && Boolean(coords)}
      userCoords={coords}
      isRequesting={isRequesting}
      onNavigateToMap={handleNavigateToMap}
      statusVariant={isRefinedLayout ? 'refined' : 'default'}
    />
  )

  const filterSection =
    filterVariant === 'where-when-pill' ? (
      <div
        className={[
          'home-experiment-filters home-experiment-filters--where-when-pill',
          isRefinedLayout ? '' : 'mt-8',
        ]
          .filter(Boolean)
          .join(' ')}
        aria-label="Quick filters"
      >
        <WhereWhenPillFilters
          surface="home"
          whereKey={
            whereMode.kind === 'nearby' ? 'nearby' : whereMode.value
          }
          dayKey={temporalTab}
          pickedYmd={pickedYmd}
          onWhereSelect={(key: WhereWhenCityValue) => {
            if (key === 'nearby') handleNearbySelect()
            else handleCitySelect(key)
          }}
          onDaySelect={(key) => handleDayChange(key as TemporalTab)}
          onPickDate={handlePickDate}
          onClearPickedDate={() => setPickedYmd(null)}
        />
      </div>
    ) : (
      <div
        className={[
          'home-experiment-filters discovery-filters home-experiment-filters--location-pill',
          isRefinedLayout ? '' : 'mt-8',
        ]
          .filter(Boolean)
          .join(' ')}
        aria-label="Quick filters"
      >
        <div className="discovery-filter-group home-experiment-filter-group relative">
          <span className="discovery-filter-label" id="home-experiment-where-label">
            Where
          </span>
          <div className="discovery-filter-chips home-experiment-where-control">
            <BrowseLocationPill label={locationLabel} onClick={openLocationFilter} />
          </div>
          <FilterPopover
            filters={locationFilters}
            onApply={(next) => {
              applyHomeLocation(next)
              setOpenPopover(null)
            }}
            open={openPopover}
            onClose={() => setOpenPopover(null)}
            hasNearbyCoords={Boolean(coords)}
            onRequestNearby={requestNearbyLocation}
          />
        </div>

        <div className="discovery-filter-group home-experiment-filter-group">
          <span className="discovery-filter-label" id="home-experiment-when-label">
            When
          </span>
          <div
            className="discovery-filter-chips"
            role="group"
            aria-labelledby="home-experiment-when-label"
          >
            {tabs.map((tab) => (
              <DiscoveryFilterChip
                key={tab.key}
                label={tab.label}
                active={temporalTab === tab.key && !pickedYmd}
                onClick={() => handleDayChange(tab.key)}
              />
            ))}
          </div>
        </div>

        <FilterSheet
          filters={locationFilters}
          onApply={(next) => {
            applyHomeLocation(next)
            setOpenSheet(null)
          }}
          open={openSheet}
          onClose={() => setOpenSheet(null)}
          hasNearbyCoords={Boolean(coords)}
          onRequestNearby={requestNearbyLocation}
          applyLabel="Done"
        />
      </div>
    )

  const showResultsSummaryWithResults =
    isRefinedLayout && refinedSummaryPlacement === 'with-results'
  const showResultsSummaryAfterHero =
    isRefinedLayout && refinedSummaryPlacement === 'after-hero' && resultsSummary

  const resultsSummaryLine = resultsSummary ? (
    <p
      className={[
        isRefinedLayout ? 'home-experiment-refined-results-summary' : 'browse-results-count',
        showResultsSummaryAfterHero ? 'home-experiment-refined-results-summary--after-hero' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {resultsSummary}
    </p>
  ) : null

  const resultsSection = (
    <section
      className={[
        'home-experiment-content w-full',
        isRefinedLayout ? '' : 'mt-16',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-label="Activity results"
    >
      {!isRequesting ? (
        <div className="home-experiment-results-feed browse-content">
          {showResultsSummaryWithResults ? resultsSummaryLine : null}

          {showEmpty ? (
            <DiscoveryEmptyState
              variant={emptyStateVariant}
              onRetryLocation={emptyStateVariant === 'nearby-denied' ? requestNearbyLocation : undefined}
            />
          ) : events.length > 0 ? (
            <div key={feedKey} className="home-discovery-feed motion-feed-in">
              {groupedPreview ? (
                <>
                  {renderEventSection({
                    title: 'Around the South Peninsula',
                    sectionEvents: groupedPreview.peninsula,
                    seeMoreLabel: 'See more nearby activities →',
                    onSeeMore: () => goBrowseWithCity(CORE_CITIES_FILTER),
                    showSeeMore: groupedPreview.peninsulaHasMore,
                  })}
                  {renderEventSection({
                    title: 'Around the Bay Area',
                    sectionEvents: groupedPreview.bay,
                    seeMoreLabel: 'See more around the Bay Area →',
                    onSeeMore: () => goBrowseWithCity(OTHER_CITIES_FILTER),
                    showSeeMore: groupedPreview.bayHasMore,
                  })}
                </>
              ) : singlePreview ? (
                renderEventSection({
                  sectionEvents: singlePreview.events,
                  seeMoreLabel: 'See more activities →',
                  onSeeMore: handleSeeMoreCurrent,
                  showSeeMore: singlePreview.hasMore,
                })
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  )

  const shareCta = (
    <div className="about-lower-section">
      <div className="about-cta-group">
        <PuddlesPicksCard />
      </div>
    </div>
  )

  return (
    <div className={['home-experiment-shell', shellClassName].filter(Boolean).join(' ')}>
      <AppHeader
        logoOnly={logoOnly}
        logoSrc={logoSrc}
        logoSrc2x={logoSrc2x}
        showBrandName={showBrandName}
        below={headerBelow}
      />

      {topBand}

      <PageContainer
        className={[
          'home-experiment-page',
          isRefinedLayout ? '' : 'pt-6 md:pt-10',
          pageClassName,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {leading}
        {isRefinedLayout ? (
          <div className="home-experiment-refined-layout">
            <section className="home-experiment-control w-full" aria-label="Find activities">
              <HomeExperimentHero variant={heroVariant} />
              {beforeFilters}
              {showResultsSummaryAfterHero ? resultsSummaryLine : null}
              {filterSection}
              <div className="home-experiment-refined-map home-experiment-refined-map--mobile home-experiment-refined-panel">
                {renderMapPreview()}
              </div>
            </section>

            {/* Sticky track ends with results so the aside parks on that grid line */}
            <div className="home-experiment-refined-sticky-track">
              <div className="home-experiment-refined-main">
                {beforeResults}
                <div data-picks-intro-end aria-hidden="true" />
                {resultsSection}
                {afterResults}
                <div className="home-experiment-refined-cta home-experiment-refined-cta--inline home-experiment-refined-panel">
                  {shareCta}
                </div>
              </div>

              <aside className="home-experiment-refined-aside" aria-label="Map preview">
                <div className="home-experiment-refined-map home-experiment-refined-map--desktop">
                  {renderMapPreview()}
                </div>
                <div className="home-experiment-refined-cta home-experiment-refined-cta--aside">
                  {shareCta}
                </div>
              </aside>
            </div>
          </div>
        ) : (
          <>
            <section className="home-experiment-control w-full" aria-label="Find activities">
              <HomeExperimentHero variant={heroVariant} />
              {beforeFilters}
              {filterSection}
            </section>
            {beforeResults}
            {resultsSection}
            {afterResults}
            {shareCta}
          </>
        )}
        {trailing}
      </PageContainer>

      <Footer fullBleed className="mt-0" />
    </div>
  )
}
