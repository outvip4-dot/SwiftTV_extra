import React, { useMemo, useState } from 'react';
import { Eye, EyeOff, FolderLock, Plus, RefreshCw, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { summarizeSubscriptionGroups } from '../lib/m3uParser';
import type { Channel, Entry, Subscription } from '../types/swifttv';

interface SubscriptionManagerModalProps {
  initialTab?: 'subscriptions' | 'hidden';
  subscriptions: Subscription[];
  entries: Entry[];
  hiddenChannels: Channel[];
  customEpgUrl: string;
  onClose: () => void;
  onUpdateBlockedGroups: (subscriptionId: string, blockedGroups: string[]) => void;
  onDeleteSubscription: (subscriptionId: string) => void;
  onRefreshSubscription: (subscription: Subscription) => Promise<void>;
  onUnhideChannel: (channelId: string) => void;
  onClearHiddenChannels: () => void;
  onSaveEpgUrl: (url: string) => void;
  onOpenImport: () => void;
}

export const SubscriptionManagerModal: React.FC<SubscriptionManagerModalProps> = ({
  initialTab = 'subscriptions',
  subscriptions,
  entries,
  hiddenChannels,
  customEpgUrl,
  onClose,
  onUpdateBlockedGroups,
  onDeleteSubscription,
  onRefreshSubscription,
  onUnhideChannel,
  onClearHiddenChannels,
  onSaveEpgUrl,
  onOpenImport,
}) => {
  const [activeTab, setActiveTab] = useState<'subscriptions' | 'hidden'>(initialTab);
  const [selectedSubId, setSelectedSubId] = useState<string>(subscriptions[0]?.id || '');
  const [groupFilterText, setGroupFilterText] = useState('');
  const [epgInput, setEpgInput] = useState(customEpgUrl);
  const [refreshingId, setRefreshingId] = useState('');
  const [statusNote, setStatusNote] = useState('');

  const activeSub =
    subscriptions.find((s) => s.id === selectedSubId) || subscriptions[0] || null;

  const groups = useMemo(() => {
    if (!activeSub) return [];
    return summarizeSubscriptionGroups(activeSub, entries);
  }, [activeSub, entries]);

  const filteredGroups = useMemo(() => {
    const q = groupFilterText.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter((g) => g.name.toLowerCase().includes(q));
  }, [groups, groupFilterText]);

  const handleToggleGroup = (groupName: string) => {
    if (!activeSub) return;
    const current = new Set(activeSub.blockedGroups || []);
    if (current.has(groupName)) current.delete(groupName);
    else current.add(groupName);
    onUpdateBlockedGroups(activeSub.id, Array.from(current));
  };

  const handleRefresh = async (sub: Subscription) => {
    setRefreshingId(sub.id);
    setStatusNote('');
    try {
      await onRefreshSubscription(sub);
      setStatusNote(`已同步「${sub.name}」，并保留了原有屏蔽分组设置`);
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : '刷新失败');
    } finally {
      setRefreshingId('');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl h-[82vh] rounded-[24px] border border-white/15 bg-[#0D111A]/95 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-5 min-w-0">
            <div>
              <p className="text-xs text-[#E4EBF6]/55">频道源与维护 · 屏蔽与隐藏管理</p>
              <h2 className="text-lg font-semibold text-[#F6F8FC] mt-0.5">
                {activeTab === 'subscriptions' ? '已保存订阅与分组屏蔽设置' : '已隐藏单个频道'}
              </h2>
            </div>

            <div className="flex items-center p-1 rounded-xl bg-white/[0.06] border border-white/10 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('subscriptions')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  activeTab === 'subscriptions'
                    ? 'bg-[#F3F6FB] text-[#0A0D13] font-semibold'
                    : 'text-[#E4EBF6]/75 hover:text-white'
                }`}
              >
                分组屏蔽 ({subscriptions.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('hidden')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  activeTab === 'hidden'
                    ? 'bg-[#F3F6FB] text-[#0A0D13] font-semibold'
                    : 'text-[#E4EBF6]/75 hover:text-white'
                }`}
              >
                已隐藏频道 ({hiddenChannels.length})
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenImport();
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F3F6FB] text-[#0A0D13] text-xs font-semibold hover:bg-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              添加新订阅
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭"
              className="p-2 rounded-lg text-[#E4EBF6]/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        {activeTab === 'hidden' ? (
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="px-6 py-3.5 border-b border-white/10 flex items-center justify-between gap-3">
              <p className="text-xs text-[#E4EBF6]/65">
                在频道「线路与收藏」中点击「隐藏此频道」后，对应频道会从列表移除并保存在此处。
              </p>
              {hiddenChannels.length > 0 && (
                <button
                  type="button"
                  onClick={onClearHiddenChannels}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 bg-white/[0.06] hover:bg-white/15 text-xs font-medium text-[#F6F8FC] whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#3EC482]" />
                  恢复全部 ({hiddenChannels.length})
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto crystal-scroll p-6">
              {hiddenChannels.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-[#E4EBF6]/55 space-y-2 py-16">
                  <EyeOff className="w-8 h-8 opacity-45" />
                  <p className="text-sm">当前没有单独隐藏的频道</p>
                  <p className="text-xs text-[#E4EBF6]/40">
                    在频道列表点击右侧「线路 / 收藏」或播放时按 → 键即可隐藏单个频道
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {hiddenChannels.map((ch) => (
                    <div
                      key={ch.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-white/[0.04] border border-white/10"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#F6F8FC] truncate">{ch.name}</div>
                        <div className="text-xs text-[#E4EBF6]/50 mt-0.5 truncate">{ch.group}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onUnhideChannel(ch.id)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F3F6FB] text-[#0A0D13] text-xs font-semibold hover:bg-white transition-colors shrink-0 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        恢复显示
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
        <div className="flex-1 min-h-0 grid grid-cols-12">
          {/* Left: Subscriptions List */}
          <div className="col-span-5 border-r border-white/10 flex flex-col min-h-0 bg-black/20">
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
              <span className="text-xs font-medium text-[#E4EBF6]/70">
                订阅源列表 ({subscriptions.length})
              </span>
              <span className="text-[11px] text-[#E4EBF6]/45">选择订阅以设置屏蔽分组</span>
            </div>

            <div className="flex-1 overflow-y-auto crystal-scroll p-2.5 space-y-1.5">
              {subscriptions.length === 0 ? (
                <div className="p-6 text-center text-sm text-[#E4EBF6]/55">
                  暂无已保存的订阅，点击右上角添加。
                </div>
              ) : (
                subscriptions.map((sub) => {
                  const isSelected = activeSub?.id === sub.id;
                  const subGroups = summarizeSubscriptionGroups(sub, entries);
                  const blockedCount = sub.blockedGroups?.length || 0;
                  const totalChannels = subGroups.reduce((sum, g) => sum + g.channelCount, 0);

                  return (
                    <div
                      key={sub.id}
                      onClick={() => setSelectedSubId(sub.id)}
                      className={`px-3.5 py-3 rounded-xl transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#F3F6FB] text-[#0A0D13]'
                          : 'bg-white/[0.03] text-[#F6F8FC] hover:bg-white/[0.07]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold truncate">{sub.name}</div>
                          <div
                            className={`text-xs mt-1 tabular-nums ${
                              isSelected ? 'text-[#0A0D13]/70' : 'text-[#E4EBF6]/55'
                            }`}
                          >
                            {totalChannels} 个频道 · {subGroups.length} 个分组
                            {blockedCount > 0 ? ` · 已屏蔽 ${blockedCount} 个` : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {sub.url && !sub.url.startsWith('https://demo.') && (
                            <button
                              type="button"
                              title="刷新订阅"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRefresh(sub);
                              }}
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                isSelected
                                  ? 'hover:bg-black/10 text-[#0A0D13]/80'
                                  : 'hover:bg-white/10 text-[#E4EBF6]/70'
                              }`}
                            >
                              <RefreshCw
                                className={`w-3.5 h-3.5 ${
                                  refreshingId === sub.id ? 'animate-spin' : ''
                                }`}
                              />
                            </button>
                          )}
                          <button
                            type="button"
                            title="删除订阅"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteSubscription(sub.id);
                            }}
                            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                              isSelected
                                ? 'hover:bg-[#F27474]/20 text-[#C93B3B]'
                                : 'hover:bg-[#F27474]/15 text-[#F27474]'
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* EPG config strip */}
            <div className="p-3.5 border-t border-white/10 space-y-2">
              <label className="block text-[11px] text-[#E4EBF6]/55">
                自定义 XMLTV 节目单地址
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="url"
                  value={epgInput}
                  onChange={(e) => setEpgInput(e.target.value)}
                  placeholder="https://example.com/epg.xml"
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/15 text-xs text-[#F6F8FC] placeholder:text-[#E4EBF6]/30 focus:outline-none focus:border-[#F3F6FB]"
                />
                <button
                  type="button"
                  onClick={() => {
                    onSaveEpgUrl(epgInput.trim());
                    setStatusNote('节目单设置已保存');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-[#F6F8FC] whitespace-nowrap cursor-pointer"
                >
                  保存
                </button>
              </div>
            </div>
          </div>

          {/* Right: Blocked Groups Editor for Selected Subscription */}
          <div className="col-span-7 flex flex-col min-h-0">
            {!activeSub ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-[#E4EBF6]/55">
                <FolderLock className="w-8 h-8 mb-3 opacity-50" />
                <p className="text-sm">请先在左侧选择或添加一个订阅源</p>
              </div>
            ) : (
              <>
                <div className="px-5 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[#F6F8FC]">
                      「{activeSub.name}」分组屏蔽设置
                    </h3>
                    <p className="text-xs text-[#E4EBF6]/60 mt-0.5 tabular-nums">
                      开启屏蔽后，该分组下的频道将立即从播放列表和分类栏中隐藏
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onUpdateBlockedGroups(activeSub.id, [])}
                      className="px-2.5 py-1.5 rounded-lg border border-white/15 text-xs text-[#E4EBF6]/85 hover:bg-white/10 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      全部显示
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateBlockedGroups(
                          activeSub.id,
                          groups.map((g) => g.name)
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-[#F27474]/30 text-xs text-[#F27474] hover:bg-[#F27474]/10 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      全部屏蔽
                    </button>
                  </div>
                </div>

                {/* Filter bar */}
                <div className="px-5 py-2.5 border-b border-white/10 flex items-center gap-2">
                  <Search className="w-3.5 h-3.5 text-[#E4EBF6]/45 shrink-0" />
                  <input
                    type="text"
                    value={groupFilterText}
                    onChange={(e) => setGroupFilterText(e.target.value)}
                    placeholder="筛选分组名称…"
                    className="flex-1 bg-transparent text-xs text-[#F6F8FC] placeholder:text-[#E4EBF6]/40 focus:outline-none"
                  />
                  {statusNote && (
                    <span className="text-xs text-[#3EC482] whitespace-nowrap">{statusNote}</span>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto crystal-scroll p-4 space-y-1.5">
                  {filteredGroups.map((grp) => (
                    <button
                      key={grp.name}
                      type="button"
                      onClick={() => handleToggleGroup(grp.name)}
                      className={`w-full flex items-center justify-between px-4 py-3 rounded-xl transition-colors text-left cursor-pointer ${
                        grp.blocked
                          ? 'bg-[#F27474]/[0.08] hover:bg-[#F27474]/[0.13]'
                          : 'bg-white/[0.04] hover:bg-white/[0.08]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {grp.blocked ? (
                          <EyeOff className="w-4 h-4 text-[#F27474] shrink-0" />
                        ) : (
                          <Eye className="w-4 h-4 text-[#3EC482] shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div
                            className={`text-sm font-medium truncate ${
                              grp.blocked ? 'text-[#E4EBF6]/55 line-through' : 'text-[#F6F8FC]'
                            }`}
                          >
                            {grp.name}
                          </div>
                          <div className="text-xs text-[#E4EBF6]/50 tabular-nums">
                            {grp.channelCount} 个频道 · {grp.sourceCount} 条线路
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span
                          className={`text-xs font-medium ${
                            grp.blocked ? 'text-[#F27474]' : 'text-[#3EC482]'
                          }`}
                        >
                          {grp.blocked ? '已屏蔽' : '显示中'}
                        </span>
                        {/* Custom tvOS switch matching CinemaSwitchView */}
                        <div
                          className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                            grp.blocked ? 'bg-[#F27474]' : 'bg-white/20'
                          }`}
                        >
                          <div
                            className={`w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-150 ${
                              grp.blocked ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
        )}
      </div>
    </div>
  );
};
