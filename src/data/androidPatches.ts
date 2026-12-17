export interface AndroidPatchFile {
  path: string;
  title: string;
  feature: 'blocked_groups' | 'aspect_ratio' | 'both';
  summary: string;
  diff: string;
  fullSnippet: string;
}

export const ANDROID_PATCH_FILES: AndroidPatchFile[] = [
  {
    path: 'app/src/main/java/app/swifttv/player/Catalog.kt',
    title: 'Catalog.kt — 订阅屏蔽分组模型与过滤逻辑',
    feature: 'blocked_groups',
    summary:
      '在 Subscription 数据类中新增 blockedGroups: Set<String> 字段，并在 CatalogState.channels() 中自动过滤所属订阅已被屏蔽分组的频道条目。',
    diff: `--- a/app/src/main/java/app/swifttv/player/Catalog.kt
+++ b/app/src/main/java/app/swifttv/player/Catalog.kt
@@ -56,14 +56,22 @@ object SubscriptionRefreshPolicy {
 data class Subscription(
     val id: String, val name: String, val url: String, val updatedAt: Long,
-    val etag: String = "", val lastModified: String = "", val epgUrl: String = "")
+    val etag: String = "", val lastModified: String = "", val epgUrl: String = "",
+    val blockedGroups: Set<String> = emptySet())
 
 data class CatalogState(
     val entries: List<Entry> = emptyList(),
     val subscriptions: List<Subscription> = emptyList(),
     val favorites: Set<String> = emptySet(),
     val lastChannel: String = "",
     val stats: Map<String, SourceStat> = emptyMap(),
     val customEpgUrl: String = "") {
-    fun channels(): List<Channel> = ChannelOrdering.order(entries.groupBy { it.channelId }.map { (id, list) ->
-        val logo = list.firstNotNullOfOrNull { it.logoUrl.takeIf(String::isNotBlank) }.orEmpty()
-        Channel(id, list.first().name, list.first().group, list.distinctBy { it.url }, logoUrl = logo)
-    })
+    fun channels(): List<Channel> {
+        val blockedBySub = subscriptions.associate { it.id to it.blockedGroups }
+        val visibleEntries = entries.filter { entry ->
+            entry.group !in (blockedBySub[entry.subscriptionId] ?: emptySet())
+        }
+        return ChannelOrdering.order(visibleEntries.groupBy { it.channelId }.map { (id, list) ->
+            val logo = list.firstNotNullOfOrNull { it.logoUrl.takeIf(String::isNotBlank) }.orEmpty()
+            Channel(id, list.first().name, list.first().group, list.distinctBy { it.url }, logoUrl = logo)
+        })
+    }
+
+    fun groupsForSubscription(subscriptionId: String): List<Pair<String, Int>> =
+        entries.filter { it.subscriptionId == subscriptionId }
+            .groupBy { it.group }
+            .map { (group, list) -> group to list.map { it.channelId }.distinct().size }`,
    fullSnippet: `data class Subscription(
    val id: String,
    val name: String,
    val url: String,
    val updatedAt: Long,
    val etag: String = "",
    val lastModified: String = "",
    val epgUrl: String = "",
    val blockedGroups: Set<String> = emptySet()
)

data class CatalogState(
    val entries: List<Entry> = emptyList(),
    val subscriptions: List<Subscription> = emptyList(),
    val favorites: Set<String> = emptySet(),
    val lastChannel: String = "",
    val stats: Map<String, SourceStat> = emptyMap(),
    val customEpgUrl: String = ""
) {
    fun channels(): List<Channel> {
        val blockedBySub = subscriptions.associate { it.id to it.blockedGroups }
        val visibleEntries = entries.filter { entry ->
            entry.group !in (blockedBySub[entry.subscriptionId] ?: emptySet())
        }
        return ChannelOrdering.order(visibleEntries.groupBy { it.channelId }.map { (id, list) ->
            val logo = list.firstNotNullOfOrNull { it.logoUrl.takeIf(String::isNotBlank) }.orEmpty()
            Channel(id, list.first().name, list.first().group, list.distinctBy { it.url }, logoUrl = logo)
        })
    }

    fun groupsForSubscription(subscriptionId: String): List<Pair<String, Int>> =
        entries.filter { it.subscriptionId == subscriptionId }
            .groupBy { it.group }
            .map { (group, list) -> group to list.map { it.channelId }.distinct().size }
}`,
  },
  {
    path: 'app/src/main/java/app/swifttv/player/CatalogStore.kt',
    title: 'CatalogStore.kt — 持久化屏蔽分组并保留历史设置',
    feature: 'blocked_groups',
    summary:
      '新增 setBlockedGroups(subscriptionId, blockedGroups) 方法，并在刷新/替换订阅时自动保留原有 blockedGroups，同时兼容旧版 catalog-v1.json 序列化格式。',
    diff: `--- a/app/src/main/java/app/swifttv/player/CatalogStore.kt
+++ b/app/src/main/java/app/swifttv/player/CatalogStore.kt
@@ -13,11 +13,20 @@ class CatalogStore(context: Context) {
     @Synchronized fun replaceSubscription(subscription: Subscription, parsed: ParsedPlaylist) {
+        val existingBlocked = state.subscriptions.firstOrNull { it.id == subscription.id }?.blockedGroups ?: emptySet()
+        val mergedBlocked = if (subscription.blockedGroups.isNotEmpty()) subscription.blockedGroups else existingBlocked
         val resolvedSub = if (subscription.epgUrl.isNotBlank() || parsed.epgUrls.isEmpty()) subscription
             else subscription.copy(epgUrl = parsed.epgUrls.first())
+        val finalSub = resolvedSub.copy(blockedGroups = mergedBlocked)
         val fresh = parsed.entries.map { it.copy(subscriptionId = finalSub.id) }
         val next = state.copy(
             entries = state.entries.filterNot { it.subscriptionId == finalSub.id } + fresh,
-            subscriptions = state.subscriptions.filterNot { it.id == resolvedSub.id } + resolvedSub
+            subscriptions = state.subscriptions.filterNot { it.id == finalSub.id } + finalSub
         )
         persist(next)
     }
+    @Synchronized fun setBlockedGroups(subscriptionId: String, blockedGroups: Set<String>) {
+        val clean = blockedGroups.map { it.trim() }.filter { it.isNotEmpty() }.toSet()
+        persist(state.copy(subscriptions = state.subscriptions.map {
+            if (it.id == subscriptionId) it.copy(blockedGroups = clean) else it
+        }))
+    }
@@ -66,7 +75,8 @@ class CatalogStore(context: Context) {
             .put("subscriptions", JSONArray(s.subscriptions.map { sub -> JSONObject().put("id", sub.id)
                 .put("name", sub.name).put("url", sub.url).put("updatedAt", sub.updatedAt)
-                .put("etag", sub.etag).put("lastModified", sub.lastModified).put("epgUrl", sub.epgUrl) }))
+                .put("etag", sub.etag).put("lastModified", sub.lastModified).put("epgUrl", sub.epgUrl)
+                .put("blockedGroups", JSONArray(sub.blockedGroups.toList())) }))
@@ -82,7 +92,9 @@ class CatalogStore(context: Context) {
             val subs = root.getJSONArray("subscriptions").objects().map { e ->
+                val blocked = e.optJSONArray("blockedGroups")?.let { arr ->
+                    (0 until arr.length()).map { arr.getString(it) }.toSet()
+                } ?: emptySet()
                 Subscription(e.getString("id"), e.getString("name"), e.getString("url"), e.getLong("updatedAt"),
-                    e.optString("etag"), e.optString("lastModified"), e.optString("epgUrl"))
+                    e.optString("etag"), e.optString("lastModified"), e.optString("epgUrl"), blocked)
             }`,
    fullSnippet: `@Synchronized fun setBlockedGroups(subscriptionId: String, blockedGroups: Set<String>) {
    val clean = blockedGroups.map { it.trim() }.filter { it.isNotEmpty() }.toSet()
    persist(state.copy(subscriptions = state.subscriptions.map {
        if (it.id == subscriptionId) it.copy(blockedGroups = clean) else it
    }))
}`,
  },
  {
    path: 'app/src/main/java/app/swifttv/player/TvStyle.kt',
    title: 'TvStyle.kt — 画面比例模式枚举与偏好存储',
    feature: 'aspect_ratio',
    summary:
      '定义 AspectRatioMode（适应屏幕、铺满裁剪、拉伸全屏、16:9 宽屏、4:3 传统、21:9 影院），并持久化保存到 SharedPreferences("appearance")。',
    diff: `--- a/app/src/main/java/app/swifttv/player/TvStyle.kt
+++ b/app/src/main/java/app/swifttv/player/TvStyle.kt
@@ -26,6 +26,20 @@ enum class FontScaleMode(val key: String, val title: String, val multiplier: Flo
     }
 }
 
+enum class AspectRatioMode(val key: String, val title: String, val shortTitle: String, val fixedRatio: Float?) {
+    FIT("fit", "适应屏幕", "适应", null),
+    FILL("fill", "铺满裁剪", "铺满", null),
+    STRETCH("stretch", "拉伸全屏", "拉伸", null),
+    RATIO_16_9("16_9", "16:9 宽屏", "16:9", 16f / 9f),
+    RATIO_4_3("4_3", "4:3 传统", "4:3", 4f / 3f),
+    RATIO_21_9("21_9", "21:9 影院", "21:9", 21f / 9f);
+    fun next(): AspectRatioMode = entries[(ordinal + 1) % entries.size]
+    companion object {
+        fun resolve(saved: String?): AspectRatioMode =
+            entries.firstOrNull { it.key == saved } ?: FIT
+    }
+}
+
 object TvStyle {
+    fun aspectRatioMode(c: Context): AspectRatioMode =
+        AspectRatioMode.resolve(c.getSharedPreferences("appearance", Context.MODE_PRIVATE).getString("aspectRatioMode", null))
+    fun setAspectRatioMode(c: Context, mode: AspectRatioMode) {
+        c.getSharedPreferences("appearance", Context.MODE_PRIVATE).edit { putString("aspectRatioMode", mode.key) }
+    }`,
    fullSnippet: `enum class AspectRatioMode(
    val key: String,
    val title: String,
    val shortTitle: String,
    val fixedRatio: Float?
) {
    FIT("fit", "适应屏幕", "适应", null),
    FILL("fill", "铺满裁剪", "铺满", null),
    STRETCH("stretch", "拉伸全屏", "拉伸", null),
    RATIO_16_9("16_9", "16:9 宽屏", "16:9", 16f / 9f),
    RATIO_4_3("4_3", "4:3 传统", "4:3", 4f / 3f),
    RATIO_21_9("21_9", "21:9 影院", "21:9", 21f / 9f);

    fun next(): AspectRatioMode = entries[(ordinal + 1) % entries.size]

    companion object {
        fun resolve(saved: String?): AspectRatioMode =
            entries.firstOrNull { it.key == saved } ?: FIT
    }
}`,
  },
  {
    path: 'app/src/main/java/app/swifttv/player/PlaybackController.kt',
    title: 'PlaybackController.kt — Media3 PlayerView 动态画面比例应用',
    feature: 'aspect_ratio',
    summary:
      '为 PlaybackController 新增 applyAspectRatio(mode: AspectRatioMode) 方法，支持原生 AspectRatioFrameLayout 缩放模式与 16:9 / 4:3 / 21:9 强制比例锁定。',
    diff: `--- a/app/src/main/java/app/swifttv/player/PlaybackController.kt
+++ b/app/src/main/java/app/swifttv/player/PlaybackController.kt
@@ -26,6 +26,7 @@ import androidx.media3.exoplayer.trackselection.DefaultTrackSelector
 import androidx.media3.extractor.DefaultExtractorsFactory
 import androidx.media3.extractor.ts.DefaultTsPayloadReaderFactory
 import androidx.media3.extractor.ts.TsExtractor
+import androidx.media3.ui.AspectRatioFrameLayout
 import androidx.media3.ui.PlayerView
+
+    fun applyAspectRatio(mode: AspectRatioMode) {
+        val contentFrame = view.findViewById<AspectRatioFrameLayout>(androidx.media3.ui.R.id.exo_content_frame)
+        when (mode) {
+            AspectRatioMode.FIT -> {
+                view.resizeMode = AspectRatioFrameLayout.RESIZE_MODE_FIT
+                contentFrame?.setAspectRatio(currentVideoRatio())
+            }
+            AspectRatioMode.FILL -> {
+                view.resizeMode = AspectRatioFrameLayout.RESIZE_MODE_ZOOM
+                contentFrame?.setAspectRatio(currentVideoRatio())
+            }
+            AspectRatioMode.STRETCH -> {
+                view.resizeMode = AspectRatioFrameLayout.RESIZE_MODE_FILL
+            }
+            AspectRatioMode.RATIO_16_9, AspectRatioMode.RATIO_4_3, AspectRatioMode.RATIO_21_9 -> {
+                view.resizeMode = AspectRatioFrameLayout.RESIZE_MODE_FILL
+                contentFrame?.setAspectRatio(mode.fixedRatio ?: (16f / 9f))
+            }
+        }
+    }`,
    fullSnippet: `fun applyAspectRatio(mode: AspectRatioMode) {
    val contentFrame = view.findViewById<AspectRatioFrameLayout>(
        androidx.media3.ui.R.id.exo_content_frame
    )
    val videoSize = player.videoSize
    val naturalRatio = if (videoSize.width > 0 && videoSize.height > 0) {
        (videoSize.width * videoSize.pixelWidthHeightRatio) / videoSize.height.toFloat()
    } else 16f / 9f

    when (mode) {
        AspectRatioMode.FIT -> {
            view.resizeMode = AspectRatioFrameLayout.RESIZE_MODE_FIT
            contentFrame?.setAspectRatio(naturalRatio)
        }
        AspectRatioMode.FILL -> {
            view.resizeMode = AspectRatioFrameLayout.RESIZE_MODE_ZOOM
            contentFrame?.setAspectRatio(naturalRatio)
        }
        AspectRatioMode.STRETCH -> {
            view.resizeMode = AspectRatioFrameLayout.RESIZE_MODE_FILL
            val parentW = view.width.toFloat().coerceAtLeast(1f)
            val parentH = view.height.toFloat().coerceAtLeast(1f)
            contentFrame?.setAspectRatio(parentW / parentH)
        }
        AspectRatioMode.RATIO_16_9, AspectRatioMode.RATIO_4_3, AspectRatioMode.RATIO_21_9 -> {
            view.resizeMode = AspectRatioFrameLayout.RESIZE_MODE_FILL
            contentFrame?.setAspectRatio(mode.fixedRatio ?: naturalRatio)
        }
    }
}`,
  },
  {
    path: 'app/src/main/java/app/swifttv/player/CinemaRibbonView.kt',
    title: 'CinemaRibbonView.kt — 设置面板画面比例与频道详情单台隐藏',
    feature: 'both',
    summary:
      '在设置面板「播放与解码」提供画面比例调节，并在「频道源与维护」提供「已隐藏频道」恢复入口；在右键「线路与收藏」子菜单中移除冗余画面比例按钮并新增「隐藏此频道」功能。',
    diff: `--- a/app/src/main/java/app/swifttv/player/CinemaRibbonView.kt
+++ b/app/src/main/java/app/swifttv/player/CinemaRibbonView.kt
@@ -66,6 +66,8 @@ class CinemaRibbonView(
         val currentGroup: String = "全部",
         val routingLabel: String = "自动",
         val switchDirectionLabel: String = "自然",
+        val aspectRatioMode: AspectRatioMode = AspectRatioMode.FIT,
+        val hiddenChannelCount: Int = 0,
         val startupLabel: String = "关闭",
@@ -85,6 +87,8 @@ class CinemaRibbonView(
         fun onCycleRouting(): String
         fun onCycleSwitchDirection(): String
+        fun onCycleAspectRatio(): AspectRatioMode
+        fun onOpenHiddenChannels()
         fun onOpenStartupSettings()
@@ -818,6 +822,10 @@ class CinemaRibbonView(
         // 3. Playback & Hardware
         addSettingsSectionLabel("播放与解码")
+        addSettingsRow(settingsSegmentRow(TvGlyph.CONTRAST, "画面比例", "适应屏幕 / 铺满裁剪 / 拉伸 / 16:9 / 4:3 / 21:9", m.aspectRatioMode.title, focusKey = "aspect_ratio") {
+            settingsActions.onCycleAspectRatio().title
+        }, backOnLeft = false)
@@ -985,6 +993,14 @@ class CinemaRibbonView(
+        val hideRow = settingsActionRow(
+            TvGlyph.SWEEP,
+            "隐藏此频道",
+            "从频道列表中隐藏，可在设置中恢复显示",
+            focusKey = "hide"
+        ) { _, _ -> inspectorActions.onHideChannel(model.channel) }
+        attachInspectorBackToChannelsOnLeft(hideRow)
+        inspectorContent.addView(hideRow)`,
    fullSnippet: `// 1. 设置「播放与解码」中的画面比例开关：
addSettingsRow(settingsSegmentRow(
    TvGlyph.CONTRAST,
    "画面比例",
    "适应屏幕 / 铺满裁剪 / 拉伸 / 16:9 / 4:3 / 21:9",
    m.aspectRatioMode.title,
    focusKey = "aspect_ratio"
) {
    settingsActions.onCycleAspectRatio().title
}, backOnLeft = false)

// 2. 频道「线路与收藏」子菜单中的隐藏单个频道按钮：
val hideRow = settingsActionRow(
    TvGlyph.SWEEP,
    "隐藏此频道",
    "从频道列表中隐藏，可在设置中恢复显示",
    focusKey = "hide",
    focusMap = inspectorFocusViews,
    onFocusedKey = { lastInspectorFocusKey = it }
) { _, _ -> inspectorActions.onHideChannel(model.channel) }`,
  },
  {
    path: 'app/src/main/java/app/swifttv/player/MainActivity.kt',
    title: 'MainActivity.kt — 订阅分组屏蔽界面、画面比例绑定与局域网接口扩展',
    feature: 'both',
    summary:
      '在 showSubscriptions() 中点击订阅后进入分组屏蔽面板，实时勾选屏蔽分组并自动切换受影响的在播频道；同时在 /api/state 与 /api/manage 中支持远程设置 blockedGroups。',
    diff: `--- a/app/src/main/java/app/swifttv/player/MainActivity.kt
+++ b/app/src/main/java/app/swifttv/player/MainActivity.kt
@@ -820,25 +820,52 @@ class MainActivity : AppCompatActivity(), PlaybackController.Callback {
     private fun showSubscriptions() {
-        val panel = sheet("", "订阅管理", "删除单个订阅不会影响其他订阅或收藏记录", "subscriptions")
+        val panel = sheet("", "订阅管理", "点击订阅可配置屏蔽分组，或管理已保存的订阅源", "subscriptions")
         val subs = store.snapshot().subscriptions
         if (subs.isEmpty()) {
             panel.addInfoBlock("当前没有已保存的订阅。")
         } else {
             subs.forEach { sub ->
+                val blockedNote = if (sub.blockedGroups.isEmpty()) "" else " · 已屏蔽 \${sub.blockedGroups.size} 个分组"
                 panel.addActionRow(
                     title = sub.name,
-                    subtitle = baseOrigin + epgTag,
-                    accessory = "删除",
+                    subtitle = baseOrigin + epgTag + blockedNote,
+                    accessory = "屏蔽分组",
                     glyph = TvGlyph.SOURCES,
-                    accessoryColor = TvStyle.danger
                 ) { _, _ ->
-                    showModal(...)
+                    showSubscriptionGroupFilter(sub.id)
                 }
             }
         }
         panel.focusFirstRow()
     }
+
+    private fun showSubscriptionGroupFilter(subscriptionId: String) {
+        val snap = store.snapshot()
+        val sub = snap.subscriptions.firstOrNull { it.id == subscriptionId } ?: return
+        val groups = snap.groupsForSubscription(subscriptionId)
+        val panel = sheet(sub.name, "屏蔽分组设置", "勾选需要隐藏的分组，保存后立即从频道列表移除", "sub_groups")
+            groups.forEach { (groupName, count) ->
+                val initialBlocked = groupName in sub.blockedGroups
+                panel.addSwitchRow(
+                    title = groupName,
+                    subtitle = "\$count 个频道",
+                    initial = initialBlocked
+                ) {
+                    val latest = store.snapshot().subscriptions.firstOrNull { it.id == subscriptionId } ?: return@addSwitchRow false
+                    val nextBlocked = groupName !in latest.blockedGroups
+                    val updated = latest.blockedGroups.toMutableSet().apply {
+                        if (nextBlocked) add(groupName) else remove(groupName)
+                    }
+                    store.setBlockedGroups(subscriptionId, updated)
+                    syncCatalogAfterFilterChange()
+                    nextBlocked
+                }
+            }
+        panel.focusFirstRow()
+    }`,
    fullSnippet: `private fun syncCatalogAfterFilterChange() {
    val channels = availableChannels()
    ribbon?.updateCatalog(channels, store.snapshot().favorites)
    val currentId = controller?.current?.id
    val stillPlayable = channels.firstOrNull { it.id == currentId && it.sources.isNotEmpty() }
    if (stillPlayable == null) {
        controller?.stop()
        val fallback = CatalogSelection.chooseStart(channels, "", store.snapshot().stats)
        fallback?.let { controller?.tune(it) }
    }
}`,
  },
  {
    path: 'app/src/main/assets/import.html',
    title: 'import.html — 手机扫码配对页支持设置屏蔽分组',
    feature: 'blocked_groups',
    summary:
      '扩展局域网配对网页的「订阅与节目单」管理页，为每个订阅源展示所有分组复选框，手机端勾选后实时通过 POST /api/manage (action: "setBlockedGroups") 同步至电视。',
    diff: `--- a/app/src/main/assets/import.html
+++ b/app/src/main/assets/import.html
@@ -162,6 +162,18 @@
    info.appendChild(title);info.appendChild(meta);li.appendChild(info);
+   if(sub.groups&&sub.groups.length){
+    const grpWrap=document.createElement('div');
+    grpWrap.className='group-filter-row';
+    sub.groups.forEach(function(g){
+     const lbl=document.createElement('label');
+     const cb=document.createElement('input');cb.type='checkbox';
+     cb.checked=(sub.blockedGroups||[]).includes(g.name);
+     cb.onchange=async function(){ /* POST /api/manage setBlockedGroups */ };
+     lbl.appendChild(cb);lbl.append(' 屏蔽 '+g.name+' ('+g.count+')');
+     grpWrap.appendChild(lbl);
+    });
+    info.appendChild(grpWrap);
+   }
    const del=document.createElement('button');`,
    fullSnippet: `// 在 /api/state 返回 subscriptions[].groups 与 blockedGroups，
// 用户在手机浏览器勾选任意分组即刻触发：
await request('POST', '/api/manage', {
  action: 'setBlockedGroups',
  id: sub.id,
  blockedGroups: nextBlockedList
});`,
  },
];
