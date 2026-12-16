import React, { useMemo, useState } from 'react';
import { FileText, Link2, Tv, Upload, X } from 'lucide-react';
import { DEMO_M3U_CONTENT, DEMO_PLAYLIST_NAME, DEMO_PLAYLIST_URL } from '../lib/demoPlaylists';
import { parseImport, parseStreamUrl, singleStreamPlaylist } from '../lib/m3uParser';
import type { ParsedPlaylist } from '../types/swifttv';

interface ImportSourceModalProps {
  initialTab?: 'url' | 'file';
  onClose: () => void;
  onCommit: (payload: {
    id: string;
    name: string;
    url: string;
    parsed: ParsedPlaylist;
    blockedGroups: string[];
  }) => void;
}

function isDirectStreamUrl(raw: string): boolean {
  const clean = raw.trim().split('|')[0].split('$')[0].toLowerCase();
  if (/^(udp|rtp|rtsp|rtmp):\/\//.test(clean)) return true;
  if (/\.(m3u8|ts|flv|mp4|webm)(\?|$)/.test(clean)) return true;
  return false;
}

function inferSubscriptionName(url: string, explicit: string): string {
  if (explicit.trim()) return explicit.trim();
  try {
    const u = new URL(url);
    return u.hostname || '网络订阅源';
  } catch {
    return '自定义订阅';
  }
}

export const ImportSourceModal: React.FC<ImportSourceModalProps> = ({
  initialTab = 'url',
  onClose,
  onCommit,
}) => {
  const [tab, setTab] = useState<'url' | 'file'>(initialTab);
  const [urlInput, setUrlInput] = useState('');
  const [subName, setSubName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<{
    id: string;
    name: string;
    url: string;
    parsed: ParsedPlaylist;
  } | null>(null);
  const [blockedGroups, setBlockedGroups] = useState<string[]>([]);

  const previewGroups = useMemo(() => {
    if (!preview) return [];
    const map = new Map<string, Set<string>>();
    for (const entry of preview.parsed.entries) {
      const set = map.get(entry.group) || new Set<string>();
      set.add(entry.channelId);
      map.set(entry.group, set);
    }
    return Array.from(map.entries()).map(([name, chSet]) => ({
      name,
      channelCount: chSet.size,
    }));
  }, [preview]);

  const handlePreviewUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = urlInput.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
    if (!cleaned) {
      setError('请填写订阅或直播流地址');
      return;
    }

    setError('');
    setLoading(true);
    setPreview(null);
    setBlockedGroups([]);

    try {
      const parsedStream = parseStreamUrl(cleaned);
      if (parsedStream && isDirectStreamUrl(cleaned)) {
        const parsed = singleStreamPlaylist(cleaned, subName);
        const name = subName.trim() || parsed.entries[0]?.name || '单频道直连';
        setPreview({
          id: `sub-${Date.now()}`,
          name,
          url: cleaned,
          parsed,
        });
        return;
      }

      const resp = await fetch('/api/proxy-playlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: cleaned }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || '读取订阅失败');
      }
      const parsed = parseImport(data.content, cleaned, subName);
      setPreview({
        id: `sub-${Date.now()}`,
        name: inferSubscriptionName(cleaned, subName),
        url: cleaned,
        parsed,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : '无法解析该地址');
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setPreview(null);
    setBlockedGroups([]);

    if (file.size > 2 * 1024 * 1024) {
      setError('频道表文件不能超过 2 MB');
      return;
    }

    setLoading(true);
    try {
      const buf = await file.arrayBuffer();
      let text = '';
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
      } catch {
        try {
          text = new TextDecoder('gb18030', { fatal: true }).decode(buf);
        } catch {
          text = new TextDecoder('utf-8').decode(buf);
        }
      }
      const parsed = parseImport(text, '', subName || file.name);
      setPreview({
        id: `sub-${Date.now()}`,
        name: subName.trim() || file.name.replace(/\.[^.]+$/, ''),
        url: '',
        parsed,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : '解析文件失败');
    } finally {
      setLoading(false);
    }
  };

  const handleLoadDemo = () => {
    setError('');
    const parsed = parseImport(DEMO_M3U_CONTENT, DEMO_PLAYLIST_URL, DEMO_PLAYLIST_NAME);
    setPreview({
      id: 'sub-demo',
      name: DEMO_PLAYLIST_NAME,
      url: DEMO_PLAYLIST_URL,
      parsed,
    });
    setBlockedGroups([]);
  };

  const toggleGroupBlock = (groupName: string) => {
    setBlockedGroups((prev) =>
      prev.includes(groupName) ? prev.filter((g) => g !== groupName) : [...prev, groupName]
    );
  };

  const visibleChannelCount = useMemo(() => {
    if (!preview) return 0;
    const blocked = new Set(blockedGroups);
    const ids = new Set<string>();
    for (const e of preview.parsed.entries) {
      if (!blocked.has(e.group)) ids.add(e.channelId);
    }
    return ids.size;
  }, [preview, blockedGroups]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[86vh] rounded-[24px] border border-white/15 bg-[#0D111A]/95 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <p className="text-xs text-[#E4EBF6]/55">局域网配对与本地导入</p>
            <h2 className="text-lg font-semibold text-[#F6F8FC] mt-0.5">导入订阅源或单频道直播流</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="p-2 rounded-lg text-[#E4EBF6]/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto crystal-scroll p-6 space-y-5">
          {/* Tabs + Demo Quick Load */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.06]">
              <button
                type="button"
                onClick={() => {
                  setTab('url');
                  setError('');
                }}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'url'
                    ? 'bg-[#F3F6FB] text-[#0A0D13]'
                    : 'text-[#E4EBF6]/70 hover:text-white'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                订阅 / 单流地址
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('file');
                  setError('');
                }}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'file'
                    ? 'bg-[#F3F6FB] text-[#0A0D13]'
                    : 'text-[#E4EBF6]/70 hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                本地 M3U / TXT 文件
              </button>
            </div>

            <button
              type="button"
              onClick={handleLoadDemo}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 text-xs font-medium text-[#E4EBF6]/85 hover:bg-white/10 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Tv className="w-3.5 h-3.5 text-[#3EC482]" />
              加载示例多分组源
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handlePreviewUrl} className="space-y-4">
            {tab === 'url' ? (
              <div>
                <label className="block text-xs text-[#E4EBF6]/70 mb-1.5">
                  频道表或单频道直播流地址（M3U / TXT / .m3u8 / UDP / RTP / RTSP）
                </label>
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => {
                    setUrlInput(e.target.value);
                    setPreview(null);
                  }}
                  placeholder="https://example.com/channels.m3u"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/15 text-sm text-[#F6F8FC] placeholder:text-[#E4EBF6]/35 focus:outline-none focus:border-[#F3F6FB]"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs text-[#E4EBF6]/70 mb-1.5">
                  选择本地 M3U / TXT / JSON 频道表（自动识别 UTF-8 与 GB18030 编码，最大 2 MB）
                </label>
                <label className="flex items-center justify-center gap-2.5 w-full px-4 py-6 rounded-xl border border-dashed border-white/20 bg-white/[0.03] hover:bg-white/[0.06] transition-colors cursor-pointer">
                  <Upload className="w-4 h-4 text-[#E4EBF6]/70" />
                  <span className="text-sm text-[#E4EBF6]/85">点击选择 .m3u / .m3u8 / .txt / .json 文件</span>
                  <input
                    type="file"
                    accept=".m3u,.m3u8,.txt,.json,text/plain,application/json"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              </div>
            )}

            <div>
              <label className="block text-xs text-[#E4EBF6]/70 mb-1.5">
                订阅备注名称（可选）
              </label>
              <input
                type="text"
                maxLength={60}
                value={subName}
                onChange={(e) => setSubName(e.target.value)}
                placeholder="留空则自动识别或使用域名"
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/15 text-sm text-[#F6F8FC] placeholder:text-[#E4EBF6]/35 focus:outline-none focus:border-[#F3F6FB]"
              />
            </div>

            {tab === 'url' && (
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-[#F3F6FB] text-[#0A0D13] text-sm font-semibold hover:bg-white transition-colors disabled:opacity-50 cursor-pointer"
              >
                {loading ? '正在读取并解析频道…' : '预览频道与分组'}
              </button>
            )}
          </form>

          {error && (
            <div className="px-4 py-3 rounded-xl border border-[#F27474]/30 bg-[#F27474]/10 text-xs text-[#F27474]">
              {error}
            </div>
          )}

          {/* Preview + Pre-save Group Blocker */}
          {preview && (
            <div className="pt-4 border-t border-white/10 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-[#F6F8FC]">{preview.name}</h3>
                  <p className="text-xs text-[#E4EBF6]/65 mt-0.5 tabular-nums">
                    共解析 {preview.parsed.entries.length} 条线路 · 将保留 {visibleChannelCount} 个频道
                    {blockedGroups.length > 0 ? ` · 已屏蔽 ${blockedGroups.length} 个分组` : ''}
                  </p>
                </div>
                {blockedGroups.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setBlockedGroups([])}
                    className="text-xs text-[#E4EBF6]/70 hover:text-white underline cursor-pointer"
                  >
                    取消全部屏蔽
                  </button>
                )}
              </div>

              <div>
                <p className="text-xs text-[#E4EBF6]/65 mb-2">
                  点击下方分组可预设屏蔽（保存后仍可在「订阅管理」随时调整）：
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {previewGroups.map((grp) => {
                    const isBlocked = blockedGroups.includes(grp.name);
                    return (
                      <button
                        key={grp.name}
                        type="button"
                        onClick={() => toggleGroupBlock(grp.name)}
                        className={`flex items-center justify-between px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                          isBlocked
                            ? 'border-[#F27474]/40 bg-[#F27474]/10 text-[#F27474]'
                            : 'border-white/10 bg-white/[0.04] text-[#F6F8FC] hover:bg-white/[0.08]'
                        }`}
                      >
                        <span className="text-xs font-medium truncate pr-2">
                          {isBlocked ? `屏蔽 · ${grp.name}` : grp.name}
                        </span>
                        <span className="text-[11px] font-mono-tabular opacity-70 shrink-0">
                          {grp.channelCount}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                disabled={visibleChannelCount === 0}
                onClick={() =>
                  onCommit({
                    ...preview,
                    blockedGroups,
                  })
                }
                className="w-full py-2.5 px-4 rounded-xl bg-[#3EC482] text-[#07090D] text-sm font-semibold hover:brightness-105 transition-all disabled:opacity-40 cursor-pointer"
              >
                {visibleChannelCount === 0
                  ? '请至少保留一个未屏蔽的分组'
                  : `保存到播放列表（导入 ${visibleChannelCount} 个频道）`}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
