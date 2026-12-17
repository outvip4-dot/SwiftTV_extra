import type {
  AppPreferences,
  AspectRatioMode,
  CatalogState,
  FontScaleMode,
  ParsedPlaylist,
  RoutingMode,
  SourceStat,
  Subscription,
  SwitchDirection,
} from '../types/swifttv';

const CATALOG_KEY = 'swifttv.catalog.v1';
const PREFS_KEY = 'swifttv.prefs.v1';

const DEFAULT_CATALOG: CatalogState = {
  entries: [],
  subscriptions: [],
  favorites: [],
  hiddenChannels: [],
  lastChannel: '',
  stats: {},
  customEpgUrl: '',
};

const DEFAULT_PREFS: AppPreferences = {
  aspectRatio: 'fit',
  fontScale: 'standard',
  routingMode: 'auto',
  switchDirection: 'natural',
  autoRefreshSubscriptions: true,
  smartLogoLookup: true,
  lightweight: false,
};

export function loadCatalogState(): CatalogState {
  try {
    const raw = localStorage.getItem(CATALOG_KEY);
    if (!raw) return DEFAULT_CATALOG;
    const parsed = JSON.parse(raw) as Partial<CatalogState>;
    return {
      entries: Array.isArray(parsed.entries) ? parsed.entries : [],
      subscriptions: Array.isArray(parsed.subscriptions)
        ? parsed.subscriptions.map((s) => ({
            ...s,
            blockedGroups: Array.isArray(s.blockedGroups) ? s.blockedGroups : [],
          }))
        : [],
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
      hiddenChannels: Array.isArray(parsed.hiddenChannels) ? parsed.hiddenChannels : [],
      lastChannel: typeof parsed.lastChannel === 'string' ? parsed.lastChannel : '',
      stats: parsed.stats && typeof parsed.stats === 'object' ? parsed.stats : {},
      customEpgUrl: typeof parsed.customEpgUrl === 'string' ? parsed.customEpgUrl : '',
    };
  } catch {
    return DEFAULT_CATALOG;
  }
}

export function saveCatalogState(state: CatalogState): void {
  try {
    localStorage.setItem(CATALOG_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPreferences(): AppPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<AppPreferences>;
    return {
      aspectRatio: (parsed.aspectRatio as AspectRatioMode) || 'fit',
      fontScale: (parsed.fontScale as FontScaleMode) || 'standard',
      routingMode: (parsed.routingMode as RoutingMode) || 'auto',
      switchDirection: (parsed.switchDirection as SwitchDirection) || 'natural',
      autoRefreshSubscriptions: parsed.autoRefreshSubscriptions ?? true,
      smartLogoLookup: parsed.smartLogoLookup ?? true,
      lightweight: parsed.lightweight ?? false,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePreferences(prefs: AppPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function upsertSubscriptionInState(
  state: CatalogState,
  subscription: Subscription,
  parsed: ParsedPlaylist
): CatalogState {
  const existing = state.subscriptions.find((s) => s.id === subscription.id);
  const resolvedSub: Subscription = {
    ...subscription,
    epgUrl: subscription.epgUrl || parsed.epgUrls[0] || '',
    blockedGroups:
      subscription.blockedGroups.length > 0
        ? subscription.blockedGroups
        : existing?.blockedGroups || [],
  };
  const freshEntries = parsed.entries.map((e) => ({
    ...e,
    subscriptionId: resolvedSub.id,
  }));
  return {
    ...state,
    entries: state.entries.filter((e) => e.subscriptionId !== resolvedSub.id).concat(freshEntries),
    subscriptions: state.subscriptions
      .filter((s) => s.id !== resolvedSub.id)
      .concat(resolvedSub),
  };
}

export function removeSubscriptionInState(state: CatalogState, id: string): CatalogState {
  return {
    ...state,
    entries: state.entries.filter((e) => e.subscriptionId !== id),
    subscriptions: state.subscriptions.filter((s) => s.id !== id),
  };
}

export function setBlockedGroupsInState(
  state: CatalogState,
  subscriptionId: string,
  blockedGroups: string[]
): CatalogState {
  const normalized = Array.from(new Set(blockedGroups.map((g) => g.trim()).filter(Boolean)));
  return {
    ...state,
    subscriptions: state.subscriptions.map((sub) =>
      sub.id === subscriptionId ? { ...sub, blockedGroups: normalized } : sub
    ),
  };
}

export function toggleFavoriteInState(state: CatalogState, channelId: string): CatalogState {
  const exists = state.favorites.includes(channelId);
  return {
    ...state,
    favorites: exists
      ? state.favorites.filter((f) => f !== channelId)
      : [...state.favorites, channelId],
  };
}

export function hideChannelInState(state: CatalogState, channelId: string): CatalogState {
  const clean = channelId.trim();
  if (!clean || state.hiddenChannels.includes(clean)) return state;
  return {
    ...state,
    hiddenChannels: [...state.hiddenChannels, clean],
  };
}

export function unhideChannelInState(state: CatalogState, channelId: string): CatalogState {
  if (!state.hiddenChannels.includes(channelId)) return state;
  return {
    ...state,
    hiddenChannels: state.hiddenChannels.filter((id) => id !== channelId),
  };
}

export function clearHiddenChannelsInState(state: CatalogState): CatalogState {
  if (state.hiddenChannels.length === 0) return state;
  return {
    ...state,
    hiddenChannels: [],
  };
}

export function updateSourceStatInState(
  state: CatalogState,
  url: string,
  patch: Partial<SourceStat>
): CatalogState {
  const prev = state.stats[url] || {
    attempts: 0,
    successes: 0,
    firstFrameMs: 0,
    error: '',
    width: 0,
    height: 0,
    codec: '',
    checkedAt: 0,
    lastOutcome: '',
  };
  return {
    ...state,
    stats: {
      ...state.stats,
      [url]: { ...prev, ...patch },
    },
  };
}
