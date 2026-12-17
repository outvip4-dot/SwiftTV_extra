import React, { useMemo, useState } from 'react';
import {
  Activity,
  ChevronRight,
  Code2,
  EyeOff,
  FolderOpen,
  FolderLock,
  Link2,
  RefreshCw,
  Search,
  Settings,
  Star,
  Tv,
  Wifi,
} from 'lucide-react';
import { DEMO_EPG_MAP } from '../lib/demoPlaylists';
import {
  ASPECT_RATIO_OPTIONS,
  FONT_SCALE_OPTIONS,
  type AppPreferences,
  type AspectRatioMode,
  type Channel,
  type Entry,
  type FontScaleMode,
  type SourceStat,
  type Subscription,
} from '../types/swifttv';

interface ChannelDrawerProps {
  open: boolean;
  mode: 'channels' | 'inspector' | 'settings';
  channels: Channel[];
  hiddenChannelCount: number;
  subscriptions: Subscription[];
  favorites: string[];
  currentChannel: Channel | null;
  activeSource: Entry | null;
  selectedGroup: string;
  inspectedChannel: Channel | null;
  prefs: AppPreferences;
  stats: Record<string, SourceStat>;
  probingUrls: Record<string, boolean>;
  onSelectGroup: (group: string) => void;
  onSetMode: (mode: 'channels' | 'inspector' | 'settings') => void;
  onPlayChannel: (channel: Channel) => void;
  onInspectChannel: (channel: Channel) => void;
  onToggleFavorite: (channelId: string) => void;
  onHideChannel: (channel: Channel) => void;
  onSelectRoute: (channel: Channel, source: Entry) => void;
  onReconnectChannel: (channel: Channel) => void;
  onProbeChannel: (channel: Channel) => void;
  onProbeGroup: (channelsToProbe: Channel[]) => void;
  onUpdatePrefs: (patch: Partial<AppPreferences>) => void;
  onOpenImport: (tab: 'url' | 'file') => void;
  onOpenSubscriptions: () => void;
  onOpenHiddenChannels: () => void;
  onOpenAndroidPatch: () => void;
  onRefreshAll: () => void;
  onClose: () => void;
}

export const ChannelDrawer: React.FC<ChannelDrawerProps> = ({
  open,
  mode,
  channels,
  hiddenChannelCount,
  subscriptions,
  favorites,
  currentChannel,
  activeSource,
  selectedGroup,
  inspectedChannel,
  prefs,
  stats,
  probingUrls,
  onSelectGroup,
  onSetMode,
  onPlayChannel,
  onInspectChannel,
  onToggleFavorite,
  onHideChannel,
  onSelectRoute,
  onReconnectChannel,
  onProbeChannel,
  onProbeGroup,
  onUpdatePrefs,
  onOpenImport,
  onOpenSubscriptions,
  onOpenHiddenChannels,
  onOpenAndroidPatch,
  onRefreshAll,
  onClose,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const fontMultiplier =
    FONT_SCALE_OPTIONS.find((f) => f.id === prefs.fontScale)?.multiplier ?? 1;

  const groups = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ch of channels) {
      counts.set(ch.group, (counts.get(ch.group) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
  }, [channels]);

  const favSet = useMemo(() => new Set(favorites), [favorites]);

  const shownChannels = useMemo(() => {
    let base = channels;
    if (selectedGroup === '收藏') {
      base = channels.filter((c) => favSet.has(c.id));
    } else if (selectedGroup !== '全部') {
      base = channels.filter((c) => c.group === selectedGroup);
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (c) => c.name.toLowerCase().includes(q) || c.group.toLowerCase().includes(q)
    );
  }, [channels, selectedGroup, favSet, searchQuery]);

  const totalBlockedGroups = useMemo(
    () => subscriptions.reduce((sum, s) => sum + (s.blockedGroups?.length || 0), 0),
    [subscriptions]
  );

  if (!open) return null;

  const activeInspector = inspectedChannel || currentChannel;
  const routingLabels: Record<AppPreferences['routingMode'], string> = {
    auto: '自动',
    ipv6: 'IPv6 优先',
    ipv4: 'IPv4 优先',
    fastest: '历史最快',
  };

  const cycleRouting = () => {
    const order: AppPreferences['routingMode'][] = ['auto', 'ipv6', 'ipv4', 'fastest'];
    const next = order[(order.indexOf(prefs.routingMode) + 1) % order.length];
    onUpdatePrefs({ routingMode: next });
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-stretch p-6 pointer-events-auto"
      onClick={onClose}
    >
      {/* Obsidian Crystal Dual-Pane Drawer (keeps right ~50% of screen unobstructed) */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ fontSize: `${Math.round(14 * fontMultiplier)}px` }}
        className={`w-full max-w-[660px] h-full rounded-[24px] border border-white/15 shadow-2xl flex overflow-hidden transition-colors ${
          prefs.lightweight
            ? 'bg-[#07090D]'
            : 'bg-[#0B0F17]/82 backdrop-blur-2xl'
        }`}
      >
        {/* Left Navigation Rail */}
        <aside className="w-[176px] shrink-0 border-r border-white/10 p-3 flex flex-col">
          <button
            type="button"
            onClick={() => onSetMode('settings')}
            className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
              mode === 'settings'
                ? 'bg-[#F3F6FB] text-[#0A0D13] font-semibold'
                : 'text-[#E4EBF6]/80 hover:bg-white/[0.07]'
            }`}
          >
            <Settings className="w-4 h-4 shrink-0" />
            <span className="truncate">设置</span>
          </button>

          <div className="my-2.5 h-px bg-white/10 mx-1.5" />

          <div className="flex-1 overflow-y-auto crystal-scroll space-y-1">
            {[
              { key: '全部', count: channels.length },
              { key: '收藏', count: channels.filter((c) => favSet.has(c.id)).length },
              ...groups.map((g) => ({ key: g.name, count: g.count })),
            ].map((item) => {
              const selected = mode !== 'settings' && selectedGroup === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    onSelectGroup(item.key);
                    onSetMode('channels');
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#F3F6FB] text-[#0A0D13] font-semibold'
                      : 'text-[#E4EBF6]/75 hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  <span className="truncate text-[0.92em]">{item.key}</span>
                  <span
                    className={`text-[0.78em] font-mono-tabular shrink-0 ${
                      selected ? 'text-[#0A0D13]/70' : 'text-[#E4EBF6]/45'
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="pt-2.5 mt-2 border-t border-white/10 px-2 text-[11px] text-[#E4EBF6]/45 flex items-center justify-between">
            <span>SwiftTV</span>
            <span className="font-mono-tabular">Web</span>
          </div>
        </aside>

        {/* Right Column Body */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Header */}
          <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[1.15em] font-semibold text-[#F6F8FC] truncate">
                {mode === 'settings'
                  ? '设置'
                  : mode === 'inspector' && activeInspector
                  ? activeInspector.name
                  : selectedGroup}
              </h2>
              {mode === 'inspector' && activeInspector && (
                <p className="text-[0.78em] text-[#E4EBF6]/55 mt-0.5 tabular-nums">
                  {activeInspector.group} · {activeInspector.sources.length} 条信号线路
                </p>
              )}
            </div>

            {mode === 'channels' && (
              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white/[0.06] border border-white/10 w-44">
                <Search className="w-3.5 h-3.5 text-[#E4EBF6]/50 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜索频道…"
                  className="w-full bg-transparent text-xs text-[#F6F8FC] placeholder:text-[#E4EBF6]/40 focus:outline-none"
                />
              </div>
            )}

            {mode === 'inspector' && (
              <button
                type="button"
                onClick={() => onSetMode('channels')}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-[#F6F8FC] whitespace-nowrap cursor-pointer"
              >
                返回频道
              </button>
            )}
          </div>

          {/* Body Content */}
          <div className="flex-1 overflow-y-auto crystal-scroll p-4">
            {/* MODE 1: CHANNEL GALLERY */}
            {mode === 'channels' && (
              <div className="space-y-1.5">
                {shownChannels.length === 0 ? (
                  <div className="py-16 text-center space-y-3">
                    <p className="text-sm text-[#E4EBF6]/60">
                      {channels.length === 0
                        ? '当前没有可播频道（可能尚未导入订阅或全部分组已被屏蔽）'
                        : '当前分类下没有匹配的频道'}
                    </p>
                    <button
                      type="button"
                      onClick={() => onSetMode('settings')}
                      className="px-4 py-2 rounded-xl bg-[#F3F6FB] text-[#0A0D13] text-xs font-semibold hover:bg-white transition-colors cursor-pointer"
                    >
                      前往导入或管理屏蔽分组
                    </button>
                  </div>
                ) : (
                  shownChannels.map((ch, idx) => {
                    const isPlaying = currentChannel?.id === ch.id;
                    const isFav = favSet.has(ch.id);
                    const epg = DEMO_EPG_MAP[ch.id];

                    return (
                      <div
                        key={ch.id}
                        className={`group flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[13px] transition-colors ${
                          isPlaying
                            ? 'bg-[#F3F6FB] text-[#0A0D13]'
                            : 'bg-white/[0.03] hover:bg-white/[0.08] text-[#F6F8FC]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onPlayChannel(ch)}
                          className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
                        >
                          <span
                            className={`w-7 text-[0.82em] font-mono-tabular shrink-0 ${
                              isPlaying ? 'text-[#0A0D13]/70 font-semibold' : 'text-[#E4EBF6]/45'
                            }`}
                          >
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-medium truncate">{ch.name}</span>
                              {isFav && (
                                <Star
                                  className={`w-3.5 h-3.5 shrink-0 fill-current ${
                                    isPlaying ? 'text-[#0A0D13]' : 'text-[#3EC482]'
                                  }`}
                                />
                              )}
                            </div>
                            <p
                              className={`text-[0.78em] truncate mt-0.5 ${
                                isPlaying ? 'text-[#0A0D13]/65' : 'text-[#E4EBF6]/50'
                              }`}
                            >
                              {epg ? `${epg.title} · ${epg.time}` : `${ch.group} · ${ch.sources.length} 条线路`}
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => onInspectChannel(ch)}
                          title="线路与收藏"
                          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs transition-colors shrink-0 cursor-pointer ${
                            isPlaying
                              ? 'bg-[#0A0D13]/10 text-[#0A0D13] hover:bg-[#0A0D13]/20'
                              : 'bg-white/[0.06] text-[#E4EBF6]/75 hover:bg-white/[0.14] hover:text-white'
                          }`}
                        >
                          <span>线路 / 收藏</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* MODE 2: CHANNEL INSPECTOR (Routes, Favorites & Hide Channel) */}
            {mode === 'inspector' && activeInspector && (
              <div className="space-y-4">
                {/* Quick actions: Favorite, Reconnect & Hide */}
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(activeInspector.id)}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-xs font-medium text-[#F6F8FC] transition-colors cursor-pointer"
                  >
                    <Star
                      className={`w-4 h-4 shrink-0 ${
                        favSet.has(activeInspector.id)
                          ? 'text-[#3EC482] fill-current'
                          : 'text-[#E4EBF6]/70'
                      }`}
                    />
                    <span className="truncate">
                      {favSet.has(activeInspector.id) ? '已收藏' : '收藏频道'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onReconnectChannel(activeInspector)}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-xs font-medium text-[#F6F8FC] transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4 shrink-0 text-[#E4EBF6]/70" />
                    <span className="truncate">重连拉流</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onHideChannel(activeInspector)}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-2.5 rounded-xl bg-white/[0.05] hover:bg-[#F27474]/15 text-xs font-medium text-[#F6F8FC] hover:text-[#F27474] transition-colors cursor-pointer"
                  >
                    <EyeOff className="w-4 h-4 shrink-0 text-[#E4EBF6]/70" />
                    <span className="truncate">隐藏此频道</span>
                  </button>
                </div>

                {/* Signal Routes */}
                <div>
                  <div className="flex items-center justify-between mb-2 px-1">
                    <span className="text-xs text-[#E4EBF6]/60">
                      选择信号线路 ({activeInspector.sources.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => onProbeChannel(activeInspector)}
                      className="flex items-center gap-1 text-xs text-[#3EC482] hover:underline cursor-pointer"
                    >
                      <Activity className="w-3.5 h-3.5" />
                      检测所有线路
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    {activeInspector.sources.map((src, i) => {
                      const isCurrent = activeSource?.url === src.url;
                      const stat = stats[src.url];
                      const probing = probingUrls[src.url];
                      let hostLabel = '';
                      try {
                        hostLabel = new URL(src.url).host;
                      } catch {
                        hostLabel = src.url.slice(0, 32);
                      }

                      return (
                        <button
                          key={src.url}
                          type="button"
                          onClick={() => onSelectRoute(activeInspector, src)}
                          className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                            isCurrent
                              ? 'bg-[#F3F6FB] text-[#0A0D13]'
                              : 'bg-white/[0.04] hover:bg-white/[0.09] text-[#F6F8FC]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-medium flex items-center gap-2">
                              <span>线路 {i + 1}</span>
                              {isCurrent && <span className="text-xs opacity-75">· 当前在播</span>}
                            </div>
                            <p
                              className={`text-xs truncate mt-0.5 font-mono-tabular ${
                                isCurrent ? 'text-[#0A0D13]/65' : 'text-[#E4EBF6]/50'
                              }`}
                            >
                              {hostLabel}
                            </p>
                          </div>

                          <div className="text-xs font-mono-tabular shrink-0">
                            {probing ? (
                              <span className="opacity-70">测速中…</span>
                            ) : stat?.error ? (
                              <span className="text-[#F27474]">{stat.error}</span>
                            ) : stat?.firstFrameMs ? (
                              <span className={isCurrent ? 'text-[#0A0D13]' : 'text-[#3EC482]'}>
                                {stat.firstFrameMs} ms
                              </span>
                            ) : (
                              <span className="opacity-50">待测速</span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* MODE 3: SETTINGS WORKSPACE */}
            {mode === 'settings' && (
              <div className="space-y-5">
                {/* 1. Quick Import 3 Cards */}
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={onOpenSubscriptions}
                    className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl bg-white/[0.05] hover:bg-[#F3F6FB] hover:text-[#0A0D13] transition-colors cursor-pointer"
                  >
                    <FolderLock className="w-4 h-4" />
                    <span className="text-xs font-medium">屏蔽分组</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenImport('url')}
                    className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl bg-white/[0.05] hover:bg-[#F3F6FB] hover:text-[#0A0D13] transition-colors cursor-pointer"
                  >
                    <Link2 className="w-4 h-4" />
                    <span className="text-xs font-medium">输入链接</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenImport('file')}
                    className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl bg-white/[0.05] hover:bg-[#F3F6FB] hover:text-[#0A0D13] transition-colors cursor-pointer"
                  >
                    <FolderOpen className="w-4 h-4" />
                    <span className="text-xs font-medium">本地文件</span>
                  </button>
                </div>

                {/* 2. Aspect Ratio Section (New Feature!) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-medium text-[#E4EBF6]/55">画面比例与显示</span>
                    <span className="text-xs text-[#3EC482]">
                      {ASPECT_RATIO_OPTIONS.find((a) => a.id === prefs.aspectRatio)?.description}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {ASPECT_RATIO_OPTIONS.map((opt: { id: AspectRatioMode; shortLabel: string; label: string }) => {
                      const selected = prefs.aspectRatio === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onUpdatePrefs({ aspectRatio: opt.id })}
                          className={`py-2.5 px-3 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                            selected
                              ? 'bg-[#F3F6FB] text-[#0A0D13] font-semibold'
                              : 'bg-white/[0.05] text-[#E4EBF6]/80 hover:bg-white/[0.1]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Font Scale (4-tier) */}
                <div className="space-y-2">
                  <span className="block text-xs font-medium text-[#E4EBF6]/55 px-1">
                    显示与长辈大字
                  </span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {FONT_SCALE_OPTIONS.map((f: { id: FontScaleMode; shortLabel: string }) => {
                      const selected = prefs.fontScale === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => onUpdatePrefs({ fontScale: f.id })}
                          className={`py-2 px-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                            selected
                              ? 'bg-[#F3F6FB] text-[#0A0D13] font-semibold'
                              : 'bg-white/[0.05] text-[#E4EBF6]/80 hover:bg-white/[0.1]'
                          }`}
                        >
                          {f.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 4. Playback & Sources Settings Rows */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-[#E4EBF6]/55 px-1 mb-1">
                    频道源与播放控制
                  </span>

                  <button
                    type="button"
                    onClick={onOpenSubscriptions}
                    className="w-full flex items-center justify-between px-3.5 py-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Tv className="w-4 h-4 text-[#3EC482] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#F6F8FC]">管理已保存订阅与屏蔽分组</div>
                        <div className="text-xs text-[#E4EBF6]/55 tabular-nums">
                          共 {subscriptions.length} 个订阅 · 已屏蔽 {totalBlockedGroups} 个分组 · {channels.length} 个可见频道
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#E4EBF6]/45 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={onOpenHiddenChannels}
                    className="w-full flex items-center justify-between px-3.5 py-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <EyeOff className="w-4 h-4 text-[#E4EBF6]/70 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#F6F8FC]">已隐藏频道</div>
                        <div className="text-xs text-[#E4EBF6]/55 tabular-nums">
                          {hiddenChannelCount === 0
                            ? '暂无单独隐藏的频道'
                            : `已隐藏 ${hiddenChannelCount} 个频道 · 点击恢复显示`}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#E4EBF6]/45 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={cycleRouting}
                    className="w-full flex items-center justify-between px-3.5 py-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <Wifi className="w-4 h-4 text-[#E4EBF6]/70 shrink-0" />
                      <div>
                        <div className="text-sm font-medium text-[#F6F8FC]">优先路由策略</div>
                        <div className="text-xs text-[#E4EBF6]/55">IPv4 / IPv6 与并发择优</div>
                      </div>
                    </div>
                    <span className="text-xs font-medium text-[#F6F8FC] bg-white/10 px-2.5 py-1 rounded-lg">
                      {routingLabels[prefs.routingMode]}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdatePrefs({
                        switchDirection: prefs.switchDirection === 'natural' ? 'reversed' : 'natural',
                      })
                    }
                    className="w-full flex items-center justify-between px-3.5 py-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] transition-colors text-left cursor-pointer"
                  >
                    <div>
                      <div className="text-sm font-medium text-[#F6F8FC]">上下键换台方向</div>
                      <div className="text-xs text-[#E4EBF6]/55">切换全屏上下方向键换台顺序</div>
                    </div>
                    <span className="text-xs font-medium text-[#F6F8FC] bg-white/10 px-2.5 py-1 rounded-lg">
                      {prefs.switchDirection === 'natural' ? '自然' : '反转'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onUpdatePrefs({ lightweight: !prefs.lightweight })}
                    className="w-full flex items-center justify-between px-3.5 py-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] transition-colors text-left cursor-pointer"
                  >
                    <div>
                      <div className="text-sm font-medium text-[#F6F8FC]">轻量纯黑背景</div>
                      <div className="text-xs text-[#E4EBF6]/55">关闭实时毛玻璃模糊效果</div>
                    </div>
                    <div
                      className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                        prefs.lightweight ? 'bg-[#3EC482]' : 'bg-white/20'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white transition-transform duration-150 ${
                          prefs.lightweight ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </div>
                  </button>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={onRefreshAll}
                      className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-xs font-medium text-[#F6F8FC] transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      刷新远程订阅
                    </button>
                    <button
                      type="button"
                      onClick={() => onProbeGroup(shownChannels.slice(0, 12))}
                      className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-xs font-medium text-[#F6F8FC] transition-colors cursor-pointer"
                    >
                      <Activity className="w-3.5 h-3.5 text-[#3EC482]" />
                      批量测速当前分类
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={onOpenAndroidPatch}
                    className="w-full flex items-center justify-between px-3.5 py-3 rounded-xl border border-white/15 bg-white/[0.03] hover:bg-white/[0.08] transition-colors text-left cursor-pointer mt-2"
                  >
                    <div className="flex items-center gap-3">
                      <Code2 className="w-4 h-4 text-[#3EC482] shrink-0" />
                      <div>
                        <div className="text-sm font-medium text-[#F6F8FC]">
                          查看 Android 源码修改补丁
                        </div>
                        <div className="text-xs text-[#E4EBF6]/55">
                          导出 morangse/SwiftTV Kotlin 修改文件与 .patch
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#E4EBF6]/45 shrink-0" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Footer Hints (matching CinemaRibbonView.kt) */}
          <div className="px-5 py-3 border-t border-white/10 flex items-center justify-between text-xs text-[#E4EBF6]/55">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5">
                <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-[#F6F8FC] font-mono-tabular text-[11px]">
                  OK
                </kbd>
                <span>打开 / 播放</span>
              </span>
              <span className="flex items-center gap-1.5">
                <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-[#F6F8FC] font-mono-tabular text-[11px]">
                  A
                </kbd>
                <span>切换比例</span>
              </span>
              <span className="flex items-center gap-1.5">
                <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-[#F6F8FC] font-mono-tabular text-[11px]">
                  →
                </kbd>
                <span>线路详情</span>
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[#F6F8FC] text-xs font-medium cursor-pointer"
            >
              关闭
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
