export type AspectRatioMode = 'fit' | 'fill' | 'stretch' | '16_9' | '4_3' | '21_9';

export interface AspectRatioOption {
  id: AspectRatioMode;
  label: string;
  shortLabel: string;
  description: string;
  cssRatio?: string;
}

export const ASPECT_RATIO_OPTIONS: AspectRatioOption[] = [
  {
    id: 'fit',
    label: '适应屏幕',
    shortLabel: '适应',
    description: '保持片源原始比例完整显示',
  },
  {
    id: 'fill',
    label: '铺满裁剪',
    shortLabel: '铺满',
    description: '等比放大填满屏幕，裁去黑边',
  },
  {
    id: 'stretch',
    label: '拉伸全屏',
    shortLabel: '拉伸',
    description: '铺满屏幕宽高，不留黑边',
  },
  {
    id: '16_9',
    label: '16:9 宽屏',
    shortLabel: '16:9',
    description: '强制以 16:9 比例渲染画面',
    cssRatio: '16 / 9',
  },
  {
    id: '4_3',
    label: '4:3 传统',
    shortLabel: '4:3',
    description: '经典标清电视 4:3 画面比例',
    cssRatio: '4 / 3',
  },
  {
    id: '21_9',
    label: '21:9 影院',
    shortLabel: '21:9',
    description: '超宽银幕影院比例裁切',
    cssRatio: '21 / 9',
  },
];

export type FontScaleMode = 'standard' | 'large' | 'elderly' | 'xlarge';

export const FONT_SCALE_OPTIONS: { id: FontScaleMode; label: string; shortLabel: string; multiplier: number }[] = [
  { id: 'standard', label: '标准', shortLabel: '标准', multiplier: 1.0 },
  { id: 'large', label: '大号', shortLabel: '大号', multiplier: 1.12 },
  { id: 'elderly', label: '长辈大字', shortLabel: '长辈', multiplier: 1.24 },
  { id: 'xlarge', label: '超大字', shortLabel: '超大', multiplier: 1.36 },
];

export type RoutingMode = 'auto' | 'ipv6' | 'ipv4' | 'fastest';
export type SwitchDirection = 'natural' | 'reversed';

export interface Entry {
  channelId: string;
  name: string;
  group: string;
  url: string;
  headers: Record<string, string>;
  subscriptionId: string;
  profile: string;
  logoUrl: string;
}

export interface Subscription {
  id: string;
  name: string;
  url: string;
  updatedAt: number;
  epgUrl: string;
  blockedGroups: string[];
}

export interface SourceStat {
  attempts: number;
  successes: number;
  firstFrameMs: number;
  error: string;
  width: number;
  height: number;
  codec: string;
  checkedAt: number;
  lastOutcome: string;
}

export interface Channel {
  id: string;
  name: string;
  group: string;
  sources: Entry[];
  logoUrl: string;
  unavailableReason?: string;
}

export interface ParsedPlaylist {
  entries: Entry[];
  skipped: number;
  epgUrls: string[];
}

export interface CatalogState {
  entries: Entry[];
  subscriptions: Subscription[];
  favorites: string[];
  hiddenChannels: string[];
  lastChannel: string;
  stats: Record<string, SourceStat>;
  customEpgUrl: string;
}

export interface AppPreferences {
  aspectRatio: AspectRatioMode;
  fontScale: FontScaleMode;
  routingMode: RoutingMode;
  switchDirection: SwitchDirection;
  autoRefreshSubscriptions: boolean;
  smartLogoLookup: boolean;
  lightweight: boolean;
}

export interface GroupSummary {
  name: string;
  channelCount: number;
  sourceCount: number;
  blocked: boolean;
}
