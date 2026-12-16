import { execFile } from 'child_process';
import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { promisify } from 'util';
import { createServer as createViteServer } from 'vite';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MAX_PLAYLIST_BYTES = 2 * 1024 * 1024;

function decodePlaylistBuffer(buffer: Buffer): string {
  try {
    const utf8 = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    return utf8.replace(/^\uFEFF/, '');
  } catch {
    try {
      const gb = new TextDecoder('gb18030', { fatal: true }).decode(buffer);
      return gb.replace(/^\uFEFF/, '');
    } catch {
      return new TextDecoder('utf-8').decode(buffer).replace(/^\uFEFF/, '');
    }
  }
}

function isSafePublicUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('只支持 HTTP 或 HTTPS 地址');
  }
  if (parsed.username || parsed.password) {
    throw new Error('请使用不含用户名和密码的订阅地址');
  }
  return parsed;
}

async function createAppServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'SwiftTV Web Server' });
  });

  // Server-side proxy to fetch remote M3U/TXT/JSON playlists without CORS barriers
  app.post('/api/proxy-playlist', async (req, res) => {
    try {
      const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      if (!rawUrl) {
        return res.status(400).json({ error: '请填写订阅或直播流地址' });
      }
      const targetUrl = isSafePublicUrl(rawUrl);

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      try {
        const response = await fetch(targetUrl.toString(), {
          method: 'GET',
          headers: {
            'User-Agent': 'SwiftTV/0.4.5 (AndroidTV; WebProxy)',
            Accept: '*/*',
          },
          signal: controller.signal,
        });

        if (!response.ok) {
          return res.status(400).json({
            error: `订阅源返回 HTTP ${response.status}，请检查链接是否有效`,
          });
        }

        const contentLength = Number(response.headers.get('content-length') || 0);
        if (contentLength > MAX_PLAYLIST_BYTES) {
          return res.status(400).json({ error: '频道表超过 2 MB 上限' });
        }

        const arrayBuf = await response.arrayBuffer();
        if (arrayBuf.byteLength > MAX_PLAYLIST_BYTES) {
          return res.status(400).json({ error: '频道表超过 2 MB 上限' });
        }

        const text = decodePlaylistBuffer(Buffer.from(arrayBuf));
        const trimmed = text.trimStart();
        if (!trimmed || /^<(?:!doctype|html|head|body)\b/i.test(trimmed)) {
          return res.status(400).json({
            error: '目标返回了网页或空内容，不是有效的频道列表',
          });
        }

        return res.json({
          ok: true,
          url: targetUrl.toString(),
          content: text,
          bytes: arrayBuf.byteLength,
        });
      } finally {
        clearTimeout(timer);
      }
    } catch (error) {
      const message =
        error instanceof Error && error.name === 'AbortError'
          ? '拉取订阅超时（15 秒），请检查网络或改用本地文件导入'
          : error instanceof Error
          ? error.message
          : '拉取订阅失败';
      return res.status(400).json({ error: message });
    }
  });

  // Server-side stream head probe for concurrent line speed testing
  app.post('/api/probe-stream', async (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (!rawUrl) {
      return res.status(400).json({ error: '缺少线路地址' });
    }
    if (rawUrl.startsWith('demo://')) {
      const fakeDelay = 28 + Math.floor(Math.random() * 65);
      await new Promise((r) => setTimeout(r, fakeDelay));
      return res.json({
        ok: true,
        latencyMs: fakeDelay,
        status: 200,
        contentType: 'application/vnd.apple.mpegurl',
      });
    }

    let targetUrl: URL;
    try {
      targetUrl = isSafePublicUrl(rawUrl);
    } catch (err) {
      return res.json({
        ok: false,
        latencyMs: 0,
        error: err instanceof Error ? err.message : '非 HTTP(S) 协议暂不支持浏览器测速',
      });
    }

    const start = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const response = await fetch(targetUrl.toString(), {
        method: 'GET',
        headers: {
          'User-Agent': 'SwiftTV/0.4.5',
          Range: 'bytes=0-2048',
        },
        signal: controller.signal,
      });
      const latencyMs = Date.now() - start;
      if (!response.ok) {
        return res.json({
          ok: false,
          latencyMs,
          status: response.status,
          error: `HTTP ${response.status}`,
        });
      }
      return res.json({
        ok: true,
        latencyMs,
        status: response.status,
        contentType: response.headers.get('content-type') || '',
      });
    } catch (err) {
      return res.json({
        ok: false,
        latencyMs: Date.now() - start,
        error:
          err instanceof Error && err.name === 'AbortError'
            ? '连接超时'
            : '节点不可达',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  app.get('/api/export-patch', (_req, res) => {
    const patchPath = path.resolve(__dirname, 'android-export', 'swifttv-modifications.patch');
    if (!fs.existsSync(patchPath)) {
      return res.status(404).json({ error: 'Patch file not found' });
    }
    res.setHeader('Content-Disposition', 'attachment; filename="swifttv-modifications.patch"');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.sendFile(patchPath);
  });

  app.get('/api/export-android-zip', async (_req, res) => {
    const workRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'swifttv-export-'));
    const repoDir = path.join(workRoot, 'SwiftTV');
    const zipPath = path.join(workRoot, 'SwiftTV-Modified-Android.zip');

    try {
      const patchPath = path.resolve(__dirname, 'android-export', 'swifttv-modifications.patch');
      const workflowPath = path.resolve(__dirname, 'android-export', 'build-apk.yml');
      if (!fs.existsSync(patchPath)) {
        return res.status(500).json({ error: '缺少 Android 修改补丁文件' });
      }

      const cachedRepo = '/tmp/SwiftTV';
      if (fs.existsSync(path.join(cachedRepo, '.git'))) {
        await execFileAsync('git', ['clone', '--local', '--no-hardlinks', cachedRepo, repoDir]);
        await execFileAsync('git', ['-C', repoDir, 'checkout', '--', '.']);
      } else {
        await execFileAsync('git', [
          'clone',
          '--depth',
          '1',
          'https://github.com/morangse/SwiftTV.git',
          repoDir,
        ]);
      }

      await execFileAsync('git', ['-C', repoDir, 'apply', patchPath]);

      const wfDir = path.join(repoDir, '.github', 'workflows');
      fs.mkdirSync(wfDir, { recursive: true });
      if (fs.existsSync(workflowPath)) {
        fs.copyFileSync(workflowPath, path.join(wfDir, 'build-apk.yml'));
      }

      const readmeBuild = `SwiftTV 修改版 Android TV 工程（含「订阅源屏蔽分组」与「画面比例切换」功能）
==========================================================================

本压缩包已应用针对 morangse/SwiftTV 的全部代码修改，并附带 GitHub Actions 云端打包配置。

方式一：免装 Android Studio，使用 GitHub 云端自动生成 APK（推荐）
1. 解压本压缩包，将全部文件上传到你自己的 GitHub 新仓库（需包含 .github/workflows/build-apk.yml）。
2. 打开仓库顶部的 Actions 标签页 -> 选择 "Build SwiftTV APK" -> 点击 "Run workflow"。
3. 等待约 3 分钟，在页面底部 Artifacts 中即可下载：
   - SwiftTV-Standard-APK（适用于 Android 6.0+ 智能电视 / 电视盒子）
   - SwiftTV-Lite-APK（适用于老旧 Android 4.4+ 电视 / 机顶盒）

方式二：在本机电脑直接编译 APK（需安装 JDK 17 与 Android SDK 36）
- macOS / Linux：
  chmod +x ./gradlew
  ./gradlew :app:assembleStandardDebug :app:assembleLiteDebug
- Windows PowerShell：
  .\\gradlew.bat :app:assembleStandardDebug :app:assembleLiteDebug

编译完成后，APK 文件位于：
- app/build/outputs/apk/standard/debug/
- app/build/outputs/apk/lite/debug/
`;
      fs.writeFileSync(path.join(repoDir, 'README-APK-BUILD.txt'), readmeBuild, 'utf-8');

      await execFileAsync('python3', [
        '-c',
        `import os, zipfile
root = ${JSON.stringify(repoDir)}
out = ${JSON.stringify(zipPath)}
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as zf:
    for base, dirs, files in os.walk(root):
        dirs[:] = [d for d in dirs if d != '.git']
        for fn in files:
            fp = os.path.join(base, fn)
            arc = os.path.join('SwiftTV', os.path.relpath(fp, root))
            zf.write(fp, arc)
`,
      ]);

      res.setHeader('Content-Disposition', 'attachment; filename="SwiftTV-Modified-Android.zip"');
      res.setHeader('Content-Type', 'application/zip');
      return res.sendFile(zipPath, () => {
        fs.rmSync(workRoot, { recursive: true, force: true });
      });
    } catch (error) {
      fs.rmSync(workRoot, { recursive: true, force: true });
      return res.status(500).json({
        error: error instanceof Error ? error.message : '打包 Android 工程失败',
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd || !fs.existsSync(distDir)) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`SwiftTV server listening on http://0.0.0.0:${port}`);
  });
}

createAppServer().catch((err) => {
  console.error('Failed to start SwiftTV server:', err);
  process.exit(1);
});
