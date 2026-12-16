import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import type { AspectRatioMode, Channel, Entry } from '../types/swifttv';

interface BroadcastPlayerProps {
  channel: Channel | null;
  activeSource: Entry | null;
  aspectRatio: AspectRatioMode;
  muted: boolean;
  onStreamMeta?: (meta: { width: number; height: number; codec: string; latencyMs: number }) => void;
  onPlaybackError?: (message: string) => void;
  onViewportClick?: () => void;
}

function parseDemoMeta(url: string): { naturalRatio: number; resLabel: string; ratioLabel: string } {
  try {
    const u = new URL(url.replace('demo://', 'https://demo.local/'));
    const ratioParam = u.searchParams.get('ratio') || '16:9';
    const resParam = u.searchParams.get('res') || '1080p';
    const naturalRatio =
      ratioParam === '4:3' ? 4 / 3 : ratioParam === '21:9' ? 21 / 9 : 16 / 9;
    return { naturalRatio, resLabel: resParam, ratioLabel: ratioParam };
  } catch {
    return { naturalRatio: 16 / 9, resLabel: '1080p', ratioLabel: '16:9' };
  }
}

export const BroadcastPlayer: React.FC<BroadcastPlayerProps> = ({
  channel,
  activeSource,
  aspectRatio,
  muted,
  onStreamMeta,
  onPlaybackError,
  onViewportClick,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hlsRef = useRef<Hls | null>(null);

  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 1920, h: 1080 });
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 1440, h: 900 });
  const [fallbackReason, setFallbackReason] = useState<string>('');

  const isDemo = Boolean(activeSource?.url.startsWith('demo://'));
  const isUnsupportedBrowserScheme = Boolean(
    activeSource?.url && /^(udp|rtp|rtsp|rtmp):\/\//i.test(activeSource.url)
  );
  const useCanvasMode = !activeSource || isDemo || isUnsupportedBrowserScheme || Boolean(fallbackReason);

  // Track container dimensions for accurate aspect-ratio frame computation
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      setViewportSize({
        w: Math.max(1, el.clientWidth),
        h: Math.max(1, el.clientHeight),
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Real HLS / HTML5 video playback
  useEffect(() => {
    setFallbackReason('');
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const video = videoRef.current;
    if (!activeSource) return;

    if (activeSource.url.startsWith('demo://')) {
      const meta = parseDemoMeta(activeSource.url);
      const w = meta.ratioLabel === '4:3' ? 768 : meta.ratioLabel === '21:9' ? 2560 : 1920;
      const h = meta.ratioLabel === '4:3' ? 576 : 1080;
      setNaturalSize({ w, h });
      onStreamMeta?.({
        width: w,
        height: h,
        codec: meta.ratioLabel === '21:9' ? 'HEVC' : 'H.264',
        latencyMs: 36,
      });
      return;
    }

    if (/^(udp|rtp|rtsp|rtmp):\/\//i.test(activeSource.url)) {
      setFallbackReason('浏览器沙盒不支持直接解码 UDP/RTP/RTSP 组播流（Android TV 原生端可正常播放）');
      return;
    }

    if (!video) return;
    const startedAt = performance.now();

    const handleLoadedMeta = () => {
      const w = video.videoWidth || 1920;
      const h = video.videoHeight || 1080;
      setNaturalSize({ w, h });
      onStreamMeta?.({
        width: w,
        height: h,
        codec: 'HLS/H.264',
        latencyMs: Math.max(12, Math.round(performance.now() - startedAt)),
      });
    };

    video.addEventListener('loadedmetadata', handleLoadedMeta);

    const isHls = /\.m3u8(\?|$)/i.test(activeSource.url) || !/\.(mp4|webm|ogg)(\?|$)/i.test(activeSource.url);
    if (isHls && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
      });
      hlsRef.current = hls;
      hls.loadSource(activeSource.url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        video.play().catch(() => {});
      });
      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data.fatal) {
          const msg = '直播流在当前浏览器无法跨域或解码播放（已切换为测试画面以便预览比例变换）';
          setFallbackReason(msg);
          onPlaybackError?.(msg);
        }
      });
    } else {
      video.src = activeSource.url;
      video.play().catch(() => {});
      video.onerror = () => {
        const msg = '当前浏览器无法加载该视频流（已切换为比例测试信号）';
        setFallbackReason(msg);
        onPlaybackError?.(msg);
      };
    }

    return () => {
      video.removeEventListener('loadedmetadata', handleLoadedMeta);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [activeSource?.url]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = muted;
    }
  }, [muted]);

  // Animated Broadcast Signal Simulator Canvas for demo:// or fallback streams
  useEffect(() => {
    if (!useCanvasMode || !channel || !activeSource) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const demoMeta = parseDemoMeta(activeSource.url);
    const w = demoMeta.ratioLabel === '4:3' ? 960 : demoMeta.ratioLabel === '21:9' ? 1680 : 1280;
    const h = 720;
    canvas.width = w;
    canvas.height = h;

    const bars = ['#E8ECF2', '#E5C64B', '#4DC4D9', '#3EC482', '#C564D9', '#E05B5B', '#4B78E5'];

    const renderFrame = (ts: number) => {
      // Deep studio gradient background
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#0C111B');
      grad.addColorStop(0.55, '#121A29');
      grad.addColorStop(1, '#080B12');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle motion wave
      const phase = ts * 0.0011;
      ctx.save();
      ctx.strokeStyle = 'rgba(243, 246, 251, 0.08)';
      ctx.lineWidth = 1.5;
      for (let row = 0; row < 5; row++) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 24) {
          const y = h * 0.52 + Math.sin(x * 0.006 + phase + row * 0.7) * (28 + row * 12);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();

      // Safe-area and aspect frame calibration grid (visibly demonstrates crop/stretch/pillarbox)
      const pad = 28;
      ctx.strokeStyle = 'rgba(243, 246, 251, 0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

      // Corner calibration ticks
      const tick = 22;
      ctx.strokeStyle = '#3EC482';
      ctx.lineWidth = 3;
      const corners = [
        [pad, pad, 1, 1],
        [w - pad, pad, -1, 1],
        [pad, h - pad, 1, -1],
        [w - pad, h - pad, -1, -1],
      ];
      for (const [cx, cy, dx, dy] of corners) {
        ctx.beginPath();
        ctx.moveTo(cx, cy + dy * tick);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx + dx * tick, cy);
        ctx.stroke();
      }

      // Top SMPTE-inspired calibration strip
      const barW = Math.min(420, w * 0.44) / bars.length;
      const barStartX = w / 2 - (barW * bars.length) / 2;
      bars.forEach((color, idx) => {
        ctx.fillStyle = color;
        ctx.fillRect(barStartX + idx * barW, 54, barW - 2, 14);
      });

      // Center circle target (proves circle roundness vs stretch distortion!)
      const radius = Math.min(w, h) * 0.16;
      ctx.save();
      ctx.strokeStyle = 'rgba(243, 246, 251, 0.32)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, radius, 0, Math.PI * 2);
      ctx.stroke();

      // Rotating radar sweep inside circle
      ctx.strokeStyle = 'rgba(62, 196, 130, 0.75)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(w / 2, h / 2);
      ctx.lineTo(
        w / 2 + Math.cos(phase * 1.4) * radius,
        h / 2 + Math.sin(phase * 1.4) * radius
      );
      ctx.stroke();
      ctx.restore();

      // Channel Call Sign & Source Metadata
      ctx.fillStyle = '#F6F8FC';
      ctx.font = '600 42px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(channel.name, w / 2, h / 2 - 8);

      ctx.fillStyle = 'rgba(228, 235, 246, 0.72)';
      ctx.font = '500 18px "JetBrains Mono", monospace';
      const now = new Date();
      const clock = now.toTimeString().slice(0, 8);
      ctx.fillText(
        `${channel.group}  ·  原始 ${demoMeta.ratioLabel} (${demoMeta.resLabel})  ·  ${clock}`,
        w / 2,
        h / 2 + 34
      );

      if (fallbackReason) {
        ctx.fillStyle = 'rgba(242, 116, 116, 0.85)';
        ctx.font = '500 15px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(fallbackReason, w / 2, h - 62);
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [useCanvasMode, channel?.id, activeSource?.url, fallbackReason]);

  // Compute exact CSS dimensions & object-fit for the chosen AspectRatioMode
  const computeFrameStyle = (): {
    frameStyle: React.CSSProperties;
    mediaClass: string;
  } => {
    const vw = viewportSize.w;
    const vh = viewportSize.h;
    const viewRatio = vw / vh;
    const srcRatio =
      naturalSize.w > 0 && naturalSize.h > 0 ? naturalSize.w / naturalSize.h : 16 / 9;

    const fitRect = (targetRatio: number): React.CSSProperties => {
      if (targetRatio > viewRatio) {
        return { width: `${vw}px`, height: `${Math.round(vw / targetRatio)}px` };
      }
      return { width: `${Math.round(vh * targetRatio)}px`, height: `${vh}px` };
    };

    switch (aspectRatio) {
      case 'fit':
        return {
          frameStyle: fitRect(srcRatio),
          mediaClass: 'w-full h-full object-contain',
        };
      case 'fill':
        return {
          frameStyle: { width: '100%', height: '100%' },
          mediaClass: 'w-full h-full object-cover',
        };
      case 'stretch':
        return {
          frameStyle: { width: '100%', height: '100%' },
          mediaClass: 'w-full h-full object-fill',
        };
      case '16_9':
        return {
          frameStyle: fitRect(16 / 9),
          mediaClass: 'w-full h-full object-fill',
        };
      case '4_3':
        return {
          frameStyle: fitRect(4 / 3),
          mediaClass: 'w-full h-full object-fill',
        };
      case '21_9':
        return {
          frameStyle: fitRect(21 / 9),
          mediaClass: 'w-full h-full object-fill',
        };
    }
  };

  const { frameStyle, mediaClass } = computeFrameStyle();

  return (
    <div
      ref={containerRef}
      onClick={onViewportClick}
      className="relative w-full h-full bg-[#07090D] flex items-center justify-center overflow-hidden select-none cursor-pointer"
    >
      <div
        style={frameStyle}
        className="relative flex items-center justify-center transition-[width,height] duration-200 ease-out overflow-hidden bg-black"
      >
        <video
          ref={videoRef}
          playsInline
          autoPlay
          muted={muted}
          className={`${mediaClass} ${useCanvasMode ? 'hidden' : 'block'}`}
        />
        {useCanvasMode && (
          <canvas
            ref={canvasRef}
            className={mediaClass}
          />
        )}
      </div>
    </div>
  );
};
