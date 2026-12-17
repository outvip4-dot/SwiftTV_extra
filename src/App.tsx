import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Code2,
  FolderLock,
  ListVideo,
  Maximize2,
  Play,
  Plus,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AndroidPatchModal } from './components/AndroidPatchModal';
import { BroadcastPlayer } from './components/BroadcastPlayer';
import { ChannelDrawer } from './components/ChannelDrawer';
import { ImportSourceModal } from './components/ImportSourceModal';
import { SubscriptionManagerModal } from './components/SubscriptionManagerModal';
import {
  clearHiddenChannelsInState,
  hideChannelInState,
  loadCatalogState,
  loadPreferences,
  removeSubscriptionInState,
  saveCatalogState,
  savePreferences,
  setBlockedGroupsInState,
  toggleFavoriteInState,
  unhideChannelInState,
  updateSourceStatInState,
  upsertSubscriptionInState,
} from './lib/catalogStore';
import { DEMO_EPG_MAP, DEMO_M3U_CONTENT, DEMO_PLAYLIST_NAME, DEMO_PLAYLIST_URL } from './lib/demoPlaylists';
import { buildAvailableChannels, buildHiddenChannels, parseImport } from './lib/m3uParser';
import {
  ASPECT_RATIO_OPTIONS,
  type AppPreferences,
  type CatalogState,
  type Channel,
  type Entry,
  type ParsedPlaylist,
  type Subscription,
} from './types/swifttv';

export default function App() {
  const [catalog, setCatalog] = useState<CatalogState>(() => loadCatalogState());
  const [prefs, setPrefs] = useState<AppPreferences>(() => loadPreferences());

  const [selectedGroup, setSelectedGroup] = useState<string>('全部');
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [drawerMode, setDrawerMode] = useState<'channels' | 'inspector' | 'settings'>('channels');
  const [inspectedChannelId, setInspectedChannelId] = useState<string | null>(null);

  const [currentChannelId, setCurrentChannelId] = useState<string>(() => loadCatalogState().lastChannel);
  const [selectedRouteByChannel, setSelectedRouteByChannel] = useState<Record<string, string>>({});
  const [streamSpec, setStreamSpec] = useState<{
    width: number;
    height: number;
    codec: string;
    latencyMs: number;
  } | null>(null);
  const [muted, setMuted] = useState<boolean>(true);
  const [hudVisible, setHudVisible] = useState<boolean>(true);
  const [toast, setToast] = useState<string>('');
  const [probingUrls, setProbingUrls] = useState<Record<string, boolean>>({});

  const [importModalTab, setImportModalTab] = useState<'url' | 'file' | null>(null);
  const [subsModalTab, setSubsModalTab] = useState<'subscriptions' | 'hidden' | null>(null);
  const [patchModalOpen, setPatchModalOpen] = useState<boolean>(false);

  const toastTimerRef = useRef<number | null>(null);
  const hudTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(''), 2600);
  }, []);

  const flashHud = useCallback(() => {
    setHudVisible(true);
    if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
    hudTimerRef.current = window.setTimeout(() => setHudVisible(false), 4500);
  }, []);

  useEffect(() => {
    saveCatalogState(catalog);
  }, [catalog]);

  useEffect(() => {
    savePreferences(prefs);
  }, [prefs]);

  const availableChannels = useMemo(
    () => buildAvailableChannels(catalog.entries, catalog.subscriptions, catalog.hiddenChannels),
    [catalog.entries, catalog.subscriptions, catalog.hiddenChannels]
  );

  const hiddenChannelsList = useMemo(
    () => buildHiddenChannels(catalog.entries, catalog.hiddenChannels),
    [catalog.entries, catalog.hiddenChannels]
  );

  // Ensure selectedGroup remains valid when groups are blocked/unblocked
  useEffect(() => {
    if (selectedGroup === '全部' || selectedGroup === '收藏') return;
    if (!availableChannels.some((c) => c.group === selectedGroup)) {
      setSelectedGroup('全部');
    }
  }, [availableChannels, selectedGroup]);

  // Resolve current playing channel & fallback if blocked
  const currentChannel = useMemo<Channel | null>(() => {
    if (availableChannels.length === 0) return null;
    return (
      availableChannels.find((c) => c.id === currentChannelId) || availableChannels[0]
    );
  }, [availableChannels, currentChannelId]);

  useEffect(() => {
    if (currentChannel && currentChannel.id !== currentChannelId) {
      setCurrentChannelId(currentChannel.id);
      setCatalog((prev) => ({ ...prev, lastChannel: currentChannel.id }));
      flashHud();
    }
  }, [currentChannel, currentChannelId, flashHud]);

  const activeSource = useMemo<Entry | null>(() => {
    if (!currentChannel || currentChannel.sources.length === 0) return null;
    const chosenUrl = selectedRouteByChannel[currentChannel.id];
    return (
      currentChannel.sources.find((s) => s.url === chosenUrl) || currentChannel.sources[0]
    );
  }, [currentChannel, selectedRouteByChannel]);

  const inspectedChannel = useMemo<Channel | null>(() => {
    if (!inspectedChannelId) return currentChannel;
    return availableChannels.find((c) => c.id === inspectedChannelId) || currentChannel;
  }, [availableChannels, inspectedChannelId, currentChannel]);

  const handleUpdatePrefs = useCallback(
    (patch: Partial<AppPreferences>) => {
      setPrefs((prev) => {
        const next = { ...prev, ...patch };
        if (patch.aspectRatio && patch.aspectRatio !== prev.aspectRatio) {
          const opt = ASPECT_RATIO_OPTIONS.find((o) => o.id === patch.aspectRatio);
          if (opt) showToast(`画面比例 · ${opt.label}`);
        }
        return next;
      });
    },
    [showToast]
  );

  const cycleAspectRatio = useCallback(() => {
    const idx = ASPECT_RATIO_OPTIONS.findIndex((o) => o.id === prefs.aspectRatio);
    const next = ASPECT_RATIO_OPTIONS[(idx + 1) % ASPECT_RATIO_OPTIONS.length];
    handleUpdatePrefs({ aspectRatio: next.id });
    flashHud();
  }, [prefs.aspectRatio, handleUpdatePrefs, flashHud]);

  const playChannel = useCallback(
    (ch: Channel) => {
      setCurrentChannelId(ch.id);
      setCatalog((prev) => ({ ...prev, lastChannel: ch.id }));
      setDrawerOpen(false);
      flashHud();
    },
    [flashHud]
  );

  const stepChannel = useCallback(
    (delta: number) => {
      if (availableChannels.length === 0) return;
      const effectiveDelta = prefs.switchDirection === 'reversed' ? -delta : delta;
      const curIdx = availableChannels.findIndex((c) => c.id === currentChannel?.id);
      const nextIdx =
        curIdx < 0
          ? 0
          : (curIdx + effectiveDelta + availableChannels.length) % availableChannels.length;
      playChannel(availableChannels[nextIdx]);
    },
    [availableChannels, currentChannel?.id, prefs.switchDirection, playChannel]
  );

  // Remote-control keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        if (e.key === 'Escape') {
          target.blur();
        }
        return;
      }

      if (importModalTab || subsModalTab || patchModalOpen) {
        if (e.key === 'Escape') {
          setImportModalTab(null);
          setSubsModalTab(null);
          setPatchModalOpen(false);
        }
        return;
      }

      if (e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        cycleAspectRatio();
        return;
      }

      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        setDrawerMode('settings');
        setDrawerOpen(true);
        return;
      }

      if (e.key === 'Escape') {
        if (drawerOpen) {
          e.preventDefault();
          setDrawerOpen(false);
        }
        return;
      }

      if (!drawerOpen) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          stepChannel(1);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          stepChannel(-1);
        } else if (e.key === 'Enter' || e.key === 'ArrowLeft') {
          e.preventDefault();
          setDrawerMode('channels');
          setDrawerOpen(true);
        } else if (e.key === 'ArrowRight' && currentChannel) {
          e.preventDefault();
          setInspectedChannelId(currentChannel.id);
          setDrawerMode('inspector');
          setDrawerOpen(true);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    drawerOpen,
    importModalTab,
    subsModalTab,
    patchModalOpen,
    currentChannel,
    cycleAspectRatio,
    stepChannel,
  ]);

  const handleCommitImport = (payload: {
    id: string;
    name: string;
    url: string;
    parsed: ParsedPlaylist;
    blockedGroups: string[];
  }) => {
    const sub: Subscription = {
      id: payload.id,
      name: payload.name,
      url: payload.url,
      updatedAt: Date.now(),
      epgUrl: payload.parsed.epgUrls[0] || '',
      blockedGroups: payload.blockedGroups,
    };

    setCatalog((prev) => {
      const next = upsertSubscriptionInState(prev, sub, payload.parsed);
      const nextChannels = buildAvailableChannels(
        next.entries,
        next.subscriptions,
        next.hiddenChannels
      );
      if (nextChannels.length > 0 && !nextChannels.some((c) => c.id === next.lastChannel)) {
        next.lastChannel = nextChannels[0].id;
        setCurrentChannelId(nextChannels[0].id);
      }
      return next;
    });

    setImportModalTab(null);
    setDrawerOpen(false);
    flashHud();
    showToast(
      payload.blockedGroups.length > 0
        ? `已导入「${payload.name}」，并屏蔽 ${payload.blockedGroups.length} 个分组`
        : `已导入「${payload.name}」`
    );
  };

  const handleLoadDemoQuick = () => {
    const parsed = parseImport(DEMO_M3U_CONTENT, DEMO_PLAYLIST_URL, DEMO_PLAYLIST_NAME);
    handleCommitImport({
      id: 'sub-demo',
      name: DEMO_PLAYLIST_NAME,
      url: DEMO_PLAYLIST_URL,
      parsed,
      blockedGroups: [],
    });
  };

  const handleUpdateBlockedGroups = (subscriptionId: string, blockedGroups: string[]) => {
    setCatalog((prev) => setBlockedGroupsInState(prev, subscriptionId, blockedGroups));
    showToast(
      blockedGroups.length > 0
        ? `已屏蔽 ${blockedGroups.length} 个分组，频道列表已更新`
        : '已取消该订阅的分组屏蔽'
    );
  };

  const handleDeleteSubscription = (subscriptionId: string) => {
    setCatalog((prev) => removeSubscriptionInState(prev, subscriptionId));
    showToast('已删除订阅源');
  };

  const handleHideChannel = (channel: Channel) => {
    setCatalog((prev) => hideChannelInState(prev, channel.id));
    setDrawerMode('channels');
    showToast(`已隐藏「${channel.name}」，可在设置 → 已隐藏频道恢复`);
  };

  const handleUnhideChannel = (channelId: string) => {
    setCatalog((prev) => unhideChannelInState(prev, channelId));
    showToast('已恢复频道显示');
  };

  const handleClearHiddenChannels = () => {
    setCatalog((prev) => clearHiddenChannelsInState(prev));
    showToast('已恢复全部隐藏频道');
  };

  const handleRefreshSubscription = async (sub: Subscription) => {
    if (!sub.url || sub.url.startsWith('https://demo.')) return;
    const resp = await fetch('/api/proxy-playlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: sub.url }),
    });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.error || '同步失败');
    const parsed = parseImport(data.content, sub.url, sub.name);
    setCatalog((prev) =>
      upsertSubscriptionInState(prev, { ...sub, updatedAt: Date.now() }, parsed)
    );
  };

  const handleRefreshAll = async () => {
    const remoteSubs = catalog.subscriptions.filter(
      (s) => s.url && !s.url.startsWith('https://demo.')
    );
    if (remoteSubs.length === 0) {
      showToast('当前没有需要网络同步的远程订阅');
      return;
    }
    showToast(`正在后台刷新 ${remoteSubs.length} 个远程订阅…`);
    let ok = 0;
    for (const sub of remoteSubs) {
      try {
        await handleRefreshSubscription(sub);
        ok++;
      } catch {
        // Continue others
      }
    }
    showToast(`已同步 ${ok}/${remoteSubs.length} 个远程订阅`);
  };

  const probeUrls = async (entries: Entry[]) => {
    const unique = Array.from(new Set(entries.map((e) => e.url)));
    if (unique.length === 0) return;
    setProbingUrls((prev) => {
      const next = { ...prev };
      unique.forEach((u) => (next[u] = true));
      return next;
    });

    await Promise.all(
      unique.map(async (url) => {
        try {
          const resp = await fetch('/api/probe-stream', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url }),
          });
          const result = await resp.json();
          setCatalog((prev) =>
            updateSourceStatInState(prev, url, {
              attempts: (prev.stats[url]?.attempts || 0) + 1,
              successes: (prev.stats[url]?.successes || 0) + (result.ok ? 1 : 0),
              firstFrameMs: result.ok ? result.latencyMs : 0,
              error: result.ok ? '' : result.error || '不可用',
              checkedAt: Date.now(),
              lastOutcome: result.ok ? 'ok' : 'failed',
            })
          );
        } catch {
          setCatalog((prev) =>
            updateSourceStatInState(prev, url, {
              error: '测速失败',
              checkedAt: Date.now(),
            })
          );
        } finally {
          setProbingUrls((prev) => ({ ...prev, [url]: false }));
        }
      })
    );
    showToast('线路测速完成');
  };

  const currentAspectOption =
    ASPECT_RATIO_OPTIONS.find((a) => a.id === prefs.aspectRatio) || ASPECT_RATIO_OPTIONS[0];
  const currentEpg = currentChannel ? DEMO_EPG_MAP[currentChannel.id] : undefined;
  const totalBlockedCount = catalog.subscriptions.reduce(
    (sum, s) => sum + (s.blockedGroups?.length || 0),
    0
  );

  return (
    <div
      className="relative w-screen h-screen bg-[#07090D] text-[#F6F8FC] overflow-hidden select-none"
      onMouseMove={flashHud}
    >
      {/* Full-Screen Live Video Player or Onboarding */}
      {availableChannels.length > 0 && currentChannel ? (
        <BroadcastPlayer
          channel={currentChannel}
          activeSource={activeSource}
          aspectRatio={prefs.aspectRatio}
          muted={muted}
          onStreamMeta={(meta) => setStreamSpec(meta)}
          onViewportClick={() => {
            setDrawerMode('channels');
            setDrawerOpen(true);
          }}
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center p-6 bg-[radial-gradient(ellipse_at_top,_rgba(243,246,251,0.06),_transparent_60%)]">
          <div className="w-full max-w-lg rounded-[26px] border border-white/15 bg-[#0D111A]/90 backdrop-blur-2xl p-10 text-center shadow-2xl space-y-6">
            <div className="space-y-2">
              <p className="text-xs text-[#E4EBF6]/50 tracking-wide">SwiftTV</p>
              <h1 className="text-3xl font-bold tracking-tight text-[#F6F8FC] text-balance">
                静享此刻直播。
              </h1>
              <p className="text-sm text-[#E4EBF6]/65 leading-relaxed">
                {catalog.subscriptions.length > 0
                  ? '当前订阅的所有分组已被屏蔽或频道已全部隐藏，请调整设置或导入新源。'
                  : '纯本地播放器 · 支持 M3U / TXT 订阅导入、按订阅源屏蔽分组、单频道隐藏与实时画面比例调节。'}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setImportModalTab('url')}
                className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#F3F6FB] text-[#0A0D13] text-sm font-semibold hover:bg-white transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                导入订阅源 / 直播流
              </button>

              {catalog.subscriptions.length > 0 ? (
                <button
                  type="button"
                  onClick={() =>
                    setSubsModalTab(
                      hiddenChannelsList.length > 0 && totalBlockedCount === 0
                        ? 'hidden'
                        : 'subscriptions'
                    )
                  }
                  className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-3 rounded-full border border-white/15 bg-white/[0.05] text-[#F6F8FC] text-sm font-medium hover:bg-white/[0.1] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <FolderLock className="w-4 h-4 text-[#3EC482]" />
                  管理屏蔽与隐藏
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleLoadDemoQuick}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-3 rounded-full border border-white/15 bg-white/[0.05] text-[#F6F8FC] text-sm font-medium hover:bg-white/[0.1] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-4 h-4 text-[#3EC482]" />
                  加载多分组演示源
                </button>
              )}
            </div>

            <div className="pt-2 border-t border-white/10 flex items-center justify-center gap-6 text-xs text-[#E4EBF6]/55">
              <button
                type="button"
                onClick={() => setImportModalTab('file')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                上传本地 M3U / TXT 文件
              </button>
              <button
                type="button"
                onClick={() => setPatchModalOpen(true)}
                className="hover:text-white transition-colors cursor-pointer"
              >
                查看 Android 源码修改补丁
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Floating Control Strip (clean, single-line controls) */}
      <div
        className={`fixed top-5 left-6 right-6 z-20 flex items-center justify-between gap-4 pointer-events-none transition-opacity duration-200 ${
          hudVisible || drawerOpen || availableChannels.length === 0 ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className="pointer-events-auto flex items-center gap-2.5 px-3.5 py-2 rounded-2xl border border-white/10 bg-[#0B0F17]/75 backdrop-blur-xl">
          <Tv className="w-4 h-4 text-[#3EC482] shrink-0" />
          <span className="text-sm font-semibold tracking-tight text-[#F6F8FC] whitespace-nowrap">
            SwiftTV
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2 flex-wrap justify-end">
          {availableChannels.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => {
                  setDrawerMode('channels');
                  setDrawerOpen(true);
                }}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-white/12 bg-[#0B0F17]/80 backdrop-blur-xl text-xs font-medium text-[#F6F8FC] hover:bg-[#F3F6FB] hover:text-[#0A0D13] transition-colors whitespace-nowrap cursor-pointer"
              >
                <ListVideo className="w-3.5 h-3.5" />
                频道列表 ({availableChannels.length})
              </button>

              <button
                type="button"
                onClick={cycleAspectRatio}
                title="点击或按 A 键切换画面比例"
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-white/12 bg-[#0B0F17]/80 backdrop-blur-xl text-xs font-medium text-[#F6F8FC] hover:bg-[#F3F6FB] hover:text-[#0A0D13] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5 text-[#3EC482]" />
                <span>画面比例 · {currentAspectOption.shortLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => setSubsModalTab('subscriptions')}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-white/12 bg-[#0B0F17]/80 backdrop-blur-xl text-xs font-medium text-[#F6F8FC] hover:bg-[#F3F6FB] hover:text-[#0A0D13] transition-colors whitespace-nowrap cursor-pointer"
              >
                <FolderLock className="w-3.5 h-3.5" />
                <span>
                  屏蔽分组{totalBlockedCount > 0 ? ` (${totalBlockedCount})` : ''}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? '取消静音' : '静音'}
                className="p-2 rounded-xl border border-white/12 bg-[#0B0F17]/80 backdrop-blur-xl text-[#F6F8FC] hover:bg-white/15 transition-colors cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setPatchModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-white/12 bg-[#0B0F17]/80 backdrop-blur-xl text-xs font-medium text-[#E4EBF6] hover:bg-[#F3F6FB] hover:text-[#0A0D13] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5 text-[#3EC482]" />
            Android 修改源码
          </button>
        </div>
      </div>

      {/* Bottom-Left Live HUD (matches LiveHudView.kt) */}
      {currentChannel && !drawerOpen && (
        <div
          className={`fixed bottom-7 left-8 z-20 pointer-events-none transition-all duration-200 ${
            hudVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
          }`}
        >
          <div className="px-5 py-4 rounded-[20px] border border-white/12 bg-[#0B0F17]/80 backdrop-blur-2xl shadow-2xl max-w-md space-y-1.5">
            <div className="flex items-center gap-2.5 text-xs text-[#E4EBF6]/60">
              <span>{currentChannel.group}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                {streamSpec
                  ? `${streamSpec.height >= 1080 ? '1080p' : `${streamSpec.height}p`} ${streamSpec.codec}`
                  : '1080p'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{currentAspectOption.label}</span>
            </div>

            <div className="text-xl font-bold text-[#F6F8FC] tracking-tight">
              {currentChannel.name}
            </div>

            {currentEpg && (
              <div className="text-xs text-[#E4EBF6]/70">
                正在播放：{currentEpg.title} · 稍后：{currentEpg.next}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Top-Right Cinema Toast Banner */}
      {toast && (
        <div className="fixed top-20 right-6 z-40 px-4 py-2.5 rounded-2xl border border-white/15 bg-[#0D111A]/90 backdrop-blur-xl shadow-xl text-xs font-medium text-[#F6F8FC] pointer-events-none">
          {toast}
        </div>
      )}

      {/* Left Obsidian Crystal Dual-Pane Drawer */}
      <ChannelDrawer
        open={drawerOpen}
        mode={drawerMode}
        channels={availableChannels}
        hiddenChannelCount={hiddenChannelsList.length}
        subscriptions={catalog.subscriptions}
        favorites={catalog.favorites}
        currentChannel={currentChannel}
        activeSource={activeSource}
        selectedGroup={selectedGroup}
        inspectedChannel={inspectedChannel}
        prefs={prefs}
        stats={catalog.stats}
        probingUrls={probingUrls}
        onSelectGroup={setSelectedGroup}
        onSetMode={setDrawerMode}
        onPlayChannel={playChannel}
        onInspectChannel={(ch) => {
          setInspectedChannelId(ch.id);
          setDrawerMode('inspector');
        }}
        onToggleFavorite={(id) => setCatalog((prev) => toggleFavoriteInState(prev, id))}
        onHideChannel={handleHideChannel}
        onSelectRoute={(ch, src) => {
          setSelectedRouteByChannel((prev) => ({ ...prev, [ch.id]: src.url }));
          playChannel(ch);
          showToast(`已切换至「${ch.name}」备用线路`);
        }}
        onReconnectChannel={(ch) => {
          playChannel(ch);
          showToast(`正在重新连接「${ch.name}」…`);
        }}
        onProbeChannel={(ch) => probeUrls(ch.sources)}
        onProbeGroup={(list) => probeUrls(list.flatMap((c) => c.sources))}
        onUpdatePrefs={handleUpdatePrefs}
        onOpenImport={(tab) => setImportModalTab(tab)}
        onOpenSubscriptions={() => setSubsModalTab('subscriptions')}
        onOpenHiddenChannels={() => setSubsModalTab('hidden')}
        onOpenAndroidPatch={() => setPatchModalOpen(true)}
        onRefreshAll={handleRefreshAll}
        onClose={() => setDrawerOpen(false)}
      />

      {/* Modals */}
      {importModalTab && (
        <ImportSourceModal
          initialTab={importModalTab}
          onClose={() => setImportModalTab(null)}
          onCommit={handleCommitImport}
        />
      )}

      {subsModalTab && (
        <SubscriptionManagerModal
          key={subsModalTab}
          initialTab={subsModalTab}
          subscriptions={catalog.subscriptions}
          entries={catalog.entries}
          hiddenChannels={hiddenChannelsList}
          customEpgUrl={catalog.customEpgUrl}
          onClose={() => setSubsModalTab(null)}
          onUpdateBlockedGroups={handleUpdateBlockedGroups}
          onDeleteSubscription={handleDeleteSubscription}
          onRefreshSubscription={handleRefreshSubscription}
          onUnhideChannel={handleUnhideChannel}
          onClearHiddenChannels={handleClearHiddenChannels}
          onSaveEpgUrl={(url) => setCatalog((prev) => ({ ...prev, customEpgUrl: url }))}
          onOpenImport={() => setImportModalTab('url')}
        />
      )}

      {patchModalOpen && <AndroidPatchModal onClose={() => setPatchModalOpen(false)} />}
    </div>
  );
}
