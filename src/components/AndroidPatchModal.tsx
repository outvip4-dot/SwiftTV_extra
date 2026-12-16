import React, { useState } from 'react';
import { Check, Copy, Download, FileCode2, Package, X } from 'lucide-react';
import { ANDROID_PATCH_FILES, type AndroidPatchFile } from '../data/androidPatches';

interface AndroidPatchModalProps {
  onClose: () => void;
}

export const AndroidPatchModal: React.FC<AndroidPatchModalProps> = ({ onClose }) => {
  const [filter, setFilter] = useState<'all' | 'blocked_groups' | 'aspect_ratio'>('all');
  const [selectedPath, setSelectedPath] = useState<string>(ANDROID_PATCH_FILES[0].path);
  const [viewMode, setViewMode] = useState<'diff' | 'snippet'>('diff');
  const [copiedPath, setCopiedPath] = useState<string>('');
  const [exportingZip, setExportingZip] = useState(false);
  const [exportError, setExportError] = useState('');

  const filtered = ANDROID_PATCH_FILES.filter((f) =>
    filter === 'all' ? true : f.feature === filter || f.feature === 'both'
  );

  const activeFile: AndroidPatchFile =
    filtered.find((f) => f.path === selectedPath) || filtered[0] || ANDROID_PATCH_FILES[0];

  const activeContent = viewMode === 'diff' ? activeFile.diff : activeFile.fullSnippet;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeContent);
      setCopiedPath(activeFile.path + viewMode);
      setTimeout(() => setCopiedPath(''), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleDownloadPatch = () => {
    window.location.href = '/api/export-patch';
  };

  const handleDownloadZip = async () => {
    setExportingZip(true);
    setExportError('');
    try {
      const resp = await fetch('/api/export-android-zip');
      if (!resp.ok) {
        const data = await resp.json().catch(() => ({}));
        throw new Error(data.error || '打包工程失败');
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'SwiftTV-Modified-Android.zip';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : '打包工程失败');
    } finally {
      setExportingZip(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl h-[86vh] rounded-[24px] border border-white/15 bg-[#0D111A]/95 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/10">
          <div>
            <p className="text-xs text-[#E4EBF6]/55">morangse/SwiftTV · Android TV (Kotlin)</p>
            <h2 className="text-lg font-semibold text-[#F6F8FC] mt-0.5">
              导出修改版 Android TV 工程与 APK 编译指南
            </h2>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleDownloadPatch}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/15 text-[#F6F8FC] text-xs font-medium hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              仅下载 .patch
            </button>
            <button
              type="button"
              disabled={exportingZip}
              onClick={handleDownloadZip}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#3EC482] text-[#07090D] text-xs font-semibold hover:brightness-105 transition-all disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Package className="w-3.5 h-3.5" />
              {exportingZip ? '正在打包源码工程…' : '下载完整 Android 工程 (.zip)'}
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

        {/* APK Export Notice & Two-Path Build Strip */}
        <div className="px-6 py-3 border-b border-white/10 bg-white/[0.03] flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#E4EBF6]/85">
              当前 Web 容器未安装 Android SDK / JDK，无法直接生成二进制 <span className="font-mono-tabular text-[#F6F8FC]">.apk</span>；点击右上角绿色按钮可下载<strong>已打好补丁的完整 Android 工程压缩包</strong>（内置云端编译工作流）。
            </span>
            {exportError && <span className="text-[#F27474]">{exportError}</span>}
          </div>
          <div className="text-[11px] text-[#E4EBF6]/60 flex flex-wrap gap-x-6 gap-y-1">
            <span>
              <strong className="text-[#F6F8FC]">方法 1（免安装环境，GitHub 云端出 APK）：</strong>
              解压上传到 GitHub → 打开 <span className="font-mono-tabular">Actions</span> 运行 <span className="font-mono-tabular">Build SwiftTV APK</span> → 直接下载 Standard / Lite APK
            </span>
            <span>
              <strong className="text-[#F6F8FC]">方法 2（本地编译）：</strong>
              解压后运行 <span className="font-mono-tabular">./gradlew :app:assembleStandardDebug :app:assembleLiteDebug</span>
            </span>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 grid grid-cols-12">
          {/* Left File Rail */}
          <div className="col-span-4 border-r border-white/10 flex flex-col min-h-0 bg-black/20">
            <div className="p-3 border-b border-white/10 flex items-center gap-1">
              {[
                { id: 'all', label: '全部修改' },
                { id: 'blocked_groups', label: '屏蔽分组' },
                { id: 'aspect_ratio', label: '画面比例' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id as typeof filter)}
                  className={`flex-1 py-1.5 px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    filter === tab.id
                      ? 'bg-[#F3F6FB] text-[#0A0D13]'
                      : 'text-[#E4EBF6]/65 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto crystal-scroll p-2 space-y-1">
              {filtered.map((file) => {
                const isSelected = file.path === activeFile.path;
                return (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => setSelectedPath(file.path)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#F3F6FB] text-[#0A0D13]'
                        : 'text-[#F6F8FC] hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <FileCode2
                        className={`w-4 h-4 shrink-0 ${
                          isSelected ? 'text-[#0A0D13]' : 'text-[#3EC482]'
                        }`}
                      />
                      <span className="text-sm font-medium truncate">{file.title.split(' — ')[0]}</span>
                    </div>
                    <p
                      className={`text-xs mt-1 line-clamp-2 ${
                        isSelected ? 'text-[#0A0D13]/70' : 'text-[#E4EBF6]/60'
                      }`}
                    >
                      {file.title.split(' — ')[1] || file.summary}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Code Viewer */}
          <div className="col-span-8 flex flex-col min-h-0">
            <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-xs font-mono-tabular text-[#3EC482] truncate">
                  {activeFile.path}
                </div>
                <p className="text-xs text-[#E4EBF6]/70 mt-1">{activeFile.summary}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div className="flex items-center bg-white/[0.06] p-0.5 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setViewMode('diff')}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      viewMode === 'diff'
                        ? 'bg-[#F3F6FB] text-[#0A0D13]'
                        : 'text-[#E4EBF6]/70 hover:text-white'
                    }`}
                  >
                    Diff 差异
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('snippet')}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      viewMode === 'snippet'
                        ? 'bg-[#F3F6FB] text-[#0A0D13]'
                        : 'text-[#E4EBF6]/70 hover:text-white'
                    }`}
                  >
                    关键代码
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleCopy}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 text-xs font-medium text-[#F6F8FC] hover:bg-white/10 transition-colors whitespace-nowrap cursor-pointer"
                >
                  {copiedPath === activeFile.path + viewMode ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#3EC482]" />
                      已复制
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      复制代码
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto crystal-scroll p-5 bg-[#07090D]">
              <pre className="text-xs leading-relaxed font-mono-tabular text-[#E4EBF6]/90 whitespace-pre">
                {activeContent}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
