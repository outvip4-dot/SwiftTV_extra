import type { Channel, Entry, GroupSummary, ParsedPlaylist, Subscription } from '../types/swifttv';

const MAX_BYTES = 2 * 1024 * 1024;
export const SINGLE_STREAM_GROUP = '单频道直连';

const ALIASES: Record<string, [string, string]> = {
  henantv: ['henan', '河南卫视'],
  henansatellitetv: ['henan', '河南卫视'],
  '河南卫视': ['henan', '河南卫视'],
  hunantv: ['hunan', '湖南卫视'],
  '湖南卫视': ['hunan', '湖南卫视'],
  zhejiangsatellitetv: ['zhejiang', '浙江卫视'],
  '浙江卫视': ['zhejiang', '浙江卫视'],
  jiangsusatellitetv: ['jiangsu', '江苏卫视'],
  '江苏卫视': ['jiangsu', '江苏卫视'],
  dragontv: ['dragon', '东方卫视'],
  '东方卫视': ['dragon', '东方卫视'],
  beijingsatellitetv: ['beijing', '北京卫视'],
  'brtv北京卫视': ['beijing', '北京卫视'],
  '北京卫视': ['beijing', '北京卫视'],
};

const CCTV_TITLES: Record<number, Set<string>> = {
  1: new Set(['综合']),
  2: new Set(['财经']),
  3: new Set(['综艺']),
  4: new Set(['中文国际']),
  5: new Set(['体育']),
  6: new Set(['电影']),
  7: new Set(['国防军事', '军事农业', '军事']),
  8: new Set(['电视剧']),
  9: new Set(['纪录', '记录']),
  10: new Set(['科教']),
  11: new Set(['戏曲']),
  12: new Set(['社会与法']),
  13: new Set(['新闻']),
  14: new Set(['少儿']),
  15: new Set(['音乐']),
  16: new Set(['奥林匹克']),
  17: new Set(['农业农村']),
};

const QUALITY_RE = /(?:fhd|hd|sd|1080[pi]|720p|576[pi]|高清|超清|标清)/gi;
const QUALITY_ONLY_RE = /^(?:fhd|fullhd|hd|sd|\d{3,4}[pi]|\d{3,4}\s*[x×]\s*\d{3,4}|高清|超清|标清)$/i;
const BRACKETS_RE = /\(([^)]*)\)|\[([^]]*)]|（([^）]*)）/g;
const CCTV_NUM_RE = /^cctv-?(\d{1,2})(plus|\+)?(.*)$/;
const ALLOWED_SCHEMES = new Set(['http', 'https', 'udp', 'rtp', 'rtsp', 'rtmp', 'demo']);

function cleanName(name: string): string {
  return name
    .replace(BRACKETS_RE, (full, a, b, c) => {
      const inner = (a || b || c || '').trim();
      return QUALITY_ONLY_RE.test(inner) ? '' : full;
    })
    .replace(/\s+(?:HD|SD|FHD)$/i, '')
    .trim();
}

function normKey(v: string): string {
  return v.toLowerCase().replace(/\s+/g, '').replace(/＋/g, '+');
}

function cctvIdentity(val: string): [string, string] | null {
  const candidate = val.replace(QUALITY_RE, '');
  const m = CCTV_NUM_RE.exec(candidate);
  if (!m) return null;
  const num = Number(m[1]);
  if (num < 1 || num > 17) return null;
  const plus = Boolean(m[2]);
  if (plus && num !== 5) return null;
  const title = m[3] || '';
  const known = plus ? new Set(['体育赛事', '体育']) : CCTV_TITLES[num];
  if (title && !known?.has(title)) return null;
  const suffix = plus ? '+' : '';
  return [`cctv-${num}${suffix}`, `CCTV-${num}${suffix}`];
}

export function resolveChannelIdentity(tvgId: string, name: string): [string, string] {
  const id = tvgId.split('@')[0].toLowerCase().replace(/\.cn$/, '');
  const cleanedName = cleanName(name) || name.trim() || '未命名频道';
  const candidates = [normKey(id), normKey(cleanedName)];
  const distinctEdition = candidates.some(
    (c) => c.startsWith('cgtn') || (c.startsWith('cctv') && !cctvIdentity(c))
  );
  if (!distinctEdition) {
    for (const c of candidates) {
      const hit = cctvIdentity(c);
      if (hit) return hit;
    }
  }
  for (const c of candidates) {
    if (ALIASES[c]) return ALIASES[c];
  }
  const unknownId = distinctEdition && cctvIdentity(normKey(id)) ? '' : id;
  return [
    unknownId ? `id:${unknownId}` : `name:${cleanedName.toLowerCase()}`,
    cleanedName,
  ];
}

function canonicalHeaderName(raw: string): string | null {
  switch (raw.toLowerCase().trim()) {
    case 'user-agent':
    case 'http-user-agent':
      return 'User-Agent';
    case 'referer':
    case 'referrer':
    case 'http-referer':
    case 'http-referrer':
      return 'Referer';
    case 'origin':
    case 'http-origin':
      return 'Origin';
    case 'cookie':
      return 'Cookie';
    default:
      return null;
  }
}

export function parseStreamUrl(rawToken: string): { url: string; headers: Record<string, string> } | null {
  const token = rawToken.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  if (!token) return null;
  const pipeIdx = token.indexOf('|');
  let urlPart = pipeIdx > 0 ? token.slice(0, pipeIdx).trim() : token;
  let headerPart = pipeIdx > 0 ? token.slice(pipeIdx + 1).trim() : '';

  const stripRouteTag = (input: string) => {
    const dollar = input.lastIndexOf('$');
    if (dollar <= 0) return input;
    const suffix = input.slice(dollar + 1);
    const before = input.slice(0, dollar);
    const hasQueryEq = (before.split('?')[1] || '').length > 0 && suffix.includes('=');
    if (!hasQueryEq && !suffix.includes('/') && suffix.length <= 48) {
      return before.trim();
    }
    return input;
  };

  if (headerPart) {
    headerPart = stripRouteTag(headerPart);
  } else {
    urlPart = stripRouteTag(urlPart);
  }

  urlPart = urlPart.replace(/^(udp|rtp):\/\/@/i, '$1://');
  const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//.exec(urlPart);
  if (!schemeMatch) return null;
  const scheme = schemeMatch[1].toLowerCase();
  if (!ALLOWED_SCHEMES.has(scheme)) return null;

  const headers: Record<string, string> = {};
  if (headerPart) {
    for (const pair of headerPart.split('&')) {
      const eq = pair.indexOf('=');
      if (eq > 0) {
        const key = canonicalHeaderName(pair.slice(0, eq).trim());
        const val = decodeURIComponent(pair.slice(eq + 1).trim().replace(/\+/g, '%20'));
        if (key && val.length < 2048) {
          headers[key] = val;
        }
      }
    }
  }
  return { url: urlPart, headers };
}

const HLS_TAGS = [
  '#EXT-X-TARGETDURATION',
  '#EXT-X-MEDIA-SEQUENCE',
  '#EXT-X-STREAM-INF',
  '#EXT-X-VERSION',
  '#EXT-X-PLAYLIST-TYPE',
  '#EXT-X-KEY',
  '#EXT-X-MAP',
  '#EXT-X-ENDLIST',
];

export function isHlsManifest(text: string): boolean {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((l) => l.trim());
  const first = lines.find((l) => l.length > 0);
  if (!first || !first.toUpperCase().startsWith('#EXTM3U')) return false;
  const hasListExtinf = lines.some(
    (l) =>
      l.toUpperCase().startsWith('#EXTINF:-1') ||
      /tvg-id=|tvg-name=|group-title=|http-user-agent=/i.test(l)
  );
  if (hasListExtinf) return false;
  return lines.some((l) => HLS_TAGS.some((t) => l.toUpperCase().startsWith(t)));
}

function inferChannelNameFromUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    const segs = u.pathname.split('/').filter(Boolean);
    const last = segs[segs.length - 1]?.split('.')[0]?.trim() || '';
    const generic = new Set(['index', 'live', 'playlist', 'stream', 'master', 'chunklist', 'manifest', '1', '2']);
    if (last && !generic.has(last.toLowerCase())) return last.slice(0, 40);
    const parent = segs[segs.length - 2]?.trim() || '';
    if (parent && !new Set(['live', 'hls', 'stream', 'tv', 'video']).has(parent.toLowerCase())) {
      return parent.slice(0, 40);
    }
    return u.host || '直播流';
  } catch {
    return '直播流';
  }
}

export function singleStreamPlaylist(streamUrl: string, explicitName = ''): ParsedPlaylist {
  const parsed = parseStreamUrl(streamUrl);
  if (!parsed) throw new Error('只支持 HTTP、HTTPS、UDP、RTP、RTSP 或 RTMP 直播流地址');
  const candidate = explicitName.trim().slice(0, 80) || inferChannelNameFromUrl(parsed.url);
  const [channelId, name] = resolveChannelIdentity('', candidate);
  return {
    entries: [
      {
        channelId,
        name,
        group: SINGLE_STREAM_GROUP,
        url: parsed.url,
        headers: parsed.headers,
        subscriptionId: '',
        profile: '',
        logoUrl: '',
      },
    ],
    skipped: 0,
    epgUrls: [],
  };
}

const ATTR_RE = /([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+))/g;

function parseAttrs(str: string): Record<string, string> {
  const out: Record<string, string> = {};
  ATTR_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = ATTR_RE.exec(str)) !== null) {
    out[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  }
  return out;
}

export function parseM3u(text: string): ParsedPlaylist {
  if (new Blob([text]).size > MAX_BYTES) throw new Error('频道表不能超过 2 MB');
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((l) => l.trim());
  const first = lines.find((l) => l.length > 0);
  const hasExtm3u = Boolean(first && first.toUpperCase().startsWith('#EXTM3U'));
  const hasExtinf = lines.some((l) => l.toUpperCase().startsWith('#EXTINF:'));
  if (!hasExtm3u && !hasExtinf) {
    throw new Error('不是有效的 M3U 频道表，需要包含 #EXTM3U 或 #EXTINF 条目');
  }
  if (isHlsManifest(text)) {
    throw new Error('这是单频道 HLS 清单，请使用单流地址导入');
  }

  const headerAttrs = hasExtm3u && first ? parseAttrs(first) : {};
  const epgUrls = [headerAttrs['x-tvg-url'], headerAttrs['url-tvg']]
    .filter(Boolean)
    .flatMap((v) => v.split(','))
    .map((v) => v.trim())
    .filter((v) => /^https?:\/\//i.test(v))
    .slice(0, 4);

  const result: Entry[] = [];
  let metadata: Record<string, string> | null = null;
  let name = '';
  let headers: Record<string, string> = {};
  let profile = '';
  let currentExtGrp = '';
  let skipped = 0;

  for (const line of lines) {
    if (line.toUpperCase().startsWith('#EXTINF:')) {
      if (metadata !== null) skipped++;
      let quoted = '';
      let comma = -1;
      for (let i = 0; i < line.length; i++) {
        const c = line[i];
        if (c === '"' || c === "'") {
          if (quoted === c) quoted = '';
          else if (!quoted) quoted = c;
        }
        if ((c === ',' || c === '，') && !quoted && i > 8) {
          comma = i;
          break;
        }
      }
      if (comma < 0) {
        metadata = null;
        skipped++;
        continue;
      }
      metadata = parseAttrs(line.slice(0, comma));
      name = line.slice(comma + 1).trim().slice(0, 200);
      headers = {};
      for (const [k, v] of Object.entries(metadata)) {
        const hk = canonicalHeaderName(k);
        if (hk && v) headers[hk] = v;
      }
      profile = '';
    } else if (line.toUpperCase().startsWith('#EXTGRP:')) {
      currentExtGrp = line.slice(line.indexOf(':') + 1).trim().slice(0, 80);
    } else if (line.toUpperCase().startsWith('#EXTVLCOPT:')) {
      const body = line.slice(line.indexOf(':') + 1);
      const eq = body.indexOf('=');
      if (eq > 0) {
        const k = body.slice(0, eq).toLowerCase().trim();
        const v = body.slice(eq + 1).trim();
        if (k === 'swifttv-profile') profile = v.slice(0, 64);
        else {
          const hk = canonicalHeaderName(k);
          if (hk && v) headers[hk] = v;
        }
      }
    } else if (!line || line.startsWith('#')) {
      continue;
    } else {
      if (!metadata || !name) {
        skipped++;
        continue;
      }
      const parsed = parseStreamUrl(line);
      if (!parsed) {
        skipped++;
      } else {
        const [channelId, resolvedName] = resolveChannelIdentity(
          metadata['tvg-id'] || '',
          metadata['tvg-name'] || name
        );
        const logoUrl = metadata['tvg-logo']?.trim() || '';
        const group = (metadata['group-title'] || currentExtGrp || '其他频道').trim();
        result.push({
          channelId,
          name: resolvedName,
          group,
          url: parsed.url,
          headers: { ...headers, ...parsed.headers },
          subscriptionId: '',
          profile,
          logoUrl: /^https?:\/\//i.test(logoUrl) ? logoUrl : '',
        });
      }
      metadata = null;
      profile = '';
    }
  }

  if (result.length === 0) {
    throw new Error('频道表中没有有效的可播线路');
  }
  const seen = new Set<string>();
  const deduped = result.filter((e) => {
    const k = `${e.channelId}::${e.url}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return { entries: deduped, skipped, epgUrls };
}

export function parseTxt(text: string): ParsedPlaylist {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((l) => l.trim());
  const result: Entry[] = [];
  let currentGroup = '其他频道';
  let skipped = 0;
  const multiSplit = /#(?=(?:https?|udp|rtp|rtsp|rtmp|demo):\/\/)/i;

  for (const line of lines) {
    if (!line || line.startsWith(';') || line.startsWith('//')) continue;
    const comma = line.indexOf(',');
    if (comma < 0) {
      skipped++;
      continue;
    }
    const left = line.slice(0, comma).trim();
    const right = line.slice(comma + 1).trim();
    if (!left || !right) {
      skipped++;
      continue;
    }
    if (right.toLowerCase().includes('#genre#')) {
      currentGroup = left.slice(0, 80) || '其他频道';
      continue;
    }
    const [channelId, resolvedName] = resolveChannelIdentity('', left.slice(0, 200));
    const urls = right.split(multiSplit).map((s) => s.trim()).filter(Boolean);
    for (const u of urls) {
      const parsed = parseStreamUrl(u);
      if (parsed) {
        result.push({
          channelId,
          name: resolvedName,
          group: currentGroup,
          url: parsed.url,
          headers: parsed.headers,
          subscriptionId: '',
          profile: '',
          logoUrl: '',
        });
      } else {
        skipped++;
      }
    }
  }
  if (result.length === 0) throw new Error('TXT 频道表中没有有效线路');
  return { entries: result, skipped, epgUrls: [] };
}

export function parseImport(text: string, sourceUrl = '', explicitName = ''): ParsedPlaylist {
  const clean = text.replace(/^\uFEFF/, '').trimStart();
  if (!clean) throw new Error('订阅内容为空');
  if (isHlsManifest(clean)) {
    if (sourceUrl.trim()) return singleStreamPlaylist(sourceUrl.trim(), explicitName);
    throw new Error('这是本地 HLS 分片清单，请直接粘贴该 .m3u8 的完整 HTTP/HTTPS 网址导入');
  }
  if (clean.startsWith('[') || clean.startsWith('{')) {
    const parsedJson = JSON.parse(clean);
    const items = Array.isArray(parsedJson) ? parsedJson : parsedJson.channels || parsedJson.list || [];
    const entries: Entry[] = [];
    for (const item of items) {
      const name = String(item.name || item.title || '').trim();
      const url = String(item.url || item.src || '').trim();
      const group = String(item.group || item.category || '其他频道').trim();
      const parsed = parseStreamUrl(url);
      if (name && parsed) {
        const [channelId, resolvedName] = resolveChannelIdentity(String(item.tvgId || ''), name);
        entries.push({
          channelId,
          name: resolvedName,
          group,
          url: parsed.url,
          headers: parsed.headers,
          subscriptionId: '',
          profile: '',
          logoUrl: String(item.logo || ''),
        });
      }
    }
    if (entries.length === 0) throw new Error('JSON 频道列表中没有有效线路');
    return { entries, skipped: 0, epgUrls: [] };
  }
  const lines = clean.split(/\r?\n/).map((l) => l.trim());
  const first = lines.find((l) => l.length > 0) || '';
  if (first.toUpperCase().startsWith('#EXTM3U') || lines.some((l) => l.toUpperCase().startsWith('#EXTINF:'))) {
    return parseM3u(clean);
  }
  if (lines.some((l) => l.includes(','))) {
    return parseTxt(clean);
  }
  throw new Error('不是有效的直播源订阅（支持 M3U / M3U8、TXT 频道表、JSON 或单频道直连流）');
}

/** Build ordered unblocked channels respecting per-subscription blockedGroups and hiddenChannels. */
export function buildAvailableChannels(
  entries: Entry[],
  subscriptions: Subscription[],
  hiddenChannels: string[] = []
): Channel[] {
  const hiddenSet = new Set(hiddenChannels);
  const blockedBySub = new Map<string, Set<string>>();
  for (const sub of subscriptions) {
    blockedBySub.set(sub.id, new Set(sub.blockedGroups || []));
  }

  const visibleEntries = entries.filter((entry) => {
    if (hiddenSet.has(entry.channelId)) return false;
    const blocked = blockedBySub.get(entry.subscriptionId);
    return !blocked || !blocked.has(entry.group);
  });

  const grouped = new Map<string, Entry[]>();
  for (const entry of visibleEntries) {
    const list = grouped.get(entry.channelId);
    if (list) list.push(entry);
    else grouped.set(entry.channelId, [entry]);
  }

  const channels: Channel[] = [];
  for (const [id, list] of grouped.entries()) {
    const uniqueSources: Entry[] = [];
    const seenUrls = new Set<string>();
    let logoUrl = '';
    for (const item of list) {
      if (!logoUrl && item.logoUrl) logoUrl = item.logoUrl;
      if (!seenUrls.has(item.url)) {
        seenUrls.add(item.url);
        uniqueSources.push(item);
      }
    }
    channels.push({
      id,
      name: list[0].name,
      group: list[0].group,
      sources: uniqueSources,
      logoUrl,
    });
  }

  // Sort CCTV channels numerically first, then group/name naturally (matching ChannelOrdering.kt)
  return channels.sort((a, b) => {
    const cctvA = /^cctv-(\d+)/i.exec(a.id);
    const cctvB = /^cctv-(\d+)/i.exec(b.id);
    if (cctvA && cctvB) return Number(cctvA[1]) - Number(cctvB[1]);
    if (cctvA) return -1;
    if (cctvB) return 1;
    return 0;
  });
}

/** Resolve hidden channel IDs into displayable Channel records for restoration UI. */
export function buildHiddenChannels(entries: Entry[], hiddenChannels: string[]): Channel[] {
  if (hiddenChannels.length === 0) return [];
  const hiddenSet = new Set(hiddenChannels);
  const grouped = new Map<string, Entry[]>();
  for (const entry of entries) {
    if (!hiddenSet.has(entry.channelId)) continue;
    const list = grouped.get(entry.channelId);
    if (list) list.push(entry);
    else grouped.set(entry.channelId, [entry]);
  }

  const out: Channel[] = [];
  for (const id of hiddenChannels) {
    const list = grouped.get(id);
    if (list && list.length > 0) {
      out.push({
        id,
        name: list[0].name,
        group: list[0].group,
        sources: list,
        logoUrl: list.find((i) => i.logoUrl)?.logoUrl || '',
      });
    } else {
      out.push({
        id,
        name: id.replace(/^id:|^name:/, ''),
        group: '已隐藏',
        sources: [],
        logoUrl: '',
      });
    }
  }
  return out;
}

/** Summarize all groups present in a given subscription alongside blocked status. */
export function summarizeSubscriptionGroups(
  subscription: Subscription,
  entries: Entry[]
): GroupSummary[] {
  const blockedSet = new Set(subscription.blockedGroups || []);
  const map = new Map<string, { channels: Set<string>; sources: number }>();

  for (const entry of entries) {
    if (entry.subscriptionId !== subscription.id) continue;
    const current = map.get(entry.group) || { channels: new Set<string>(), sources: 0 };
    current.channels.add(entry.channelId);
    current.sources += 1;
    map.set(entry.group, current);
  }

  // Include any blocked group even if 0 current entries
  for (const bg of blockedSet) {
    if (!map.has(bg)) {
      map.set(bg, { channels: new Set<string>(), sources: 0 });
    }
  }

  return Array.from(map.entries()).map(([name, info]) => ({
    name,
    channelCount: info.channels.size,
    sourceCount: info.sources,
    blocked: blockedSet.has(name),
  }));
}
