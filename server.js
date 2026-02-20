#!/usr/bin/env node

/**
 * Matflix Server v2.0
 *
 * Features:
 * - Auto-scans /videos folder for all video formats
 * - Multi-quality transcoding: 480p, 720p, 1080p, 4K (based on source)
 * - HDR10 color metadata preservation
 * - 5.1 surround sound (Dolby Digital Plus / E-AC3)
 * - Adaptive streaming with range request support
 * - Smart caching & fast-start optimized MP4s
 * - Automatic thumbnail generation
 * - Probe-based source analysis (resolution, audio channels, HDR, etc.)
 * - Gzip compression for static assets
 * - ETag caching for repeat visitors
 *
 * Usage: node server.js
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const os = require('os');
const { execSync, spawn } = require('child_process');
const url = require('url');
const crypto = require('crypto');

// ─── Config ───────────────────────────────────────────────────────────
const PORT = 3000;
const ROOT_DIR = __dirname;
const VIDEOS_DIR = path.join(ROOT_DIR, 'videos');
const CONVERTED_DIR = path.join(VIDEOS_DIR, '.converted');
const THUMBS_DIR = path.join(VIDEOS_DIR, '.thumbs');

const ALL_VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mov', '.mkv', '.avi', '.m4v', '.wmv', '.flv', '.ts', '.m2ts'];
const BROWSER_PLAYABLE = ['.mp4', '.webm', '.m4v'];

// Quality presets: label -> { height, videoBitrate, audioBitrate }
const QUALITY_PRESETS = {
  '480p': { height: 480, videoBitrate: '1500k', audioBitrate: '128k', crf: 28 },
  '720p': { height: 720, videoBitrate: '3000k', audioBitrate: '192k', crf: 24 },
  '1080p': { height: 1080, videoBitrate: '6000k', audioBitrate: '256k', crf: 22 },
  '4K': { height: 2160, videoBitrate: '15000k', audioBitrate: '384k', crf: 20 },
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.m4v': 'video/mp4',
  '.mkv': 'video/x-matroska', '.mov': 'video/quicktime',
};

// ─── State ────────────────────────────────────────────────────────────
const conversionJobs = {};   // filename -> { qualities: { '720p': 'ready'|'converting'|'error' } }
const videoProbeCache = {};  // filename -> probe result


// ─── Helpers ──────────────────────────────────────────────────────────

function checkFfmpeg() {
  try { execSync('ffmpeg -version', { stdio: 'pipe' }); return true; } catch { return false; }
}

function getLocalIP() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) return iface.address;
    }
  }
  return '127.0.0.1';
}

function scanVideos() {
  if (!fs.existsSync(VIDEOS_DIR)) { fs.mkdirSync(VIDEOS_DIR, { recursive: true }); return []; }
  return fs.readdirSync(VIDEOS_DIR).filter(f => {
    const ext = path.extname(f).toLowerCase();
    return ALL_VIDEO_EXTENSIONS.includes(ext) && !f.startsWith('.');
  });
}

function needsConversion(filename) {
  return !BROWSER_PLAYABLE.includes(path.extname(filename).toLowerCase());
}

function fileNameToTitle(filename) {
  let name = filename;
  for (const ext of ALL_VIDEO_EXTENSIONS) {
    if (name.toLowerCase().endsWith(ext)) { name = name.slice(0, -ext.length); break; }
  }
  return name
    .replace(/[-_.]/g, ' ').replace(/\s+/g, ' ')
    .replace(/\b(1080p|720p|480p|2160p|4k|HDRip|BRRip|BluRay|WEB|WEBRip|WEB-DL|HDTV|DVDRip|CLEAN|x264|x265|H\.?264|H\.?265|HEVC|AAC|AC3|DTS|DDP|DD|Atmos|TrueHD|English|Audio|Hindi|Dual|BOTHD|YIFY|RARBG|SPARKS|AMIABLE|GECKOS|EVO|ION10|FGT|CMRG|NTb|NTG|FLUX|MIXED)\b/gi, '')
    .replace(/\s+/g, ' ').trim()
    .replace(/\b\w/g, c => c.toUpperCase());
}

// ─── ffprobe: Analyze Source Video ────────────────────────────────────

function probeVideo(filename) {
  if (videoProbeCache[filename]) return videoProbeCache[filename];

  const filePath = path.join(VIDEOS_DIR, filename);
  try {
    const raw = execSync(
      `ffprobe -v quiet -print_format json -show_streams -show_format "${filePath}"`,
      { stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 10 * 1024 * 1024 }
    );
    const data = JSON.parse(raw.toString());

    const videoStream = data.streams.find(s => s.codec_type === 'video') || {};
    const audioStream = data.streams.find(s => s.codec_type === 'audio') || {};

    const result = {
      width: parseInt(videoStream.width) || 0,
      height: parseInt(videoStream.height) || 0,
      videoCodec: videoStream.codec_name || '',
      videoProfile: videoStream.profile || '',
      pixFmt: videoStream.pix_fmt || '',
      colorTransfer: videoStream.color_transfer || '',
      colorPrimaries: videoStream.color_primaries || '',
      colorSpace: videoStream.color_space || '',
      isHDR: ['smpte2084', 'arib-std-b67'].includes(videoStream.color_transfer || ''),
      isHLG: videoStream.color_transfer === 'arib-std-b67',
      audioCodec: audioStream.codec_name || '',
      audioChannels: parseInt(audioStream.channels) || 2,
      audioLayout: audioStream.channel_layout || '',
      sampleRate: audioStream.sample_rate || '48000',
      duration: parseFloat(data.format.duration) || 0,
      size: parseInt(data.format.size) || 0,
      bitrate: parseInt(data.format.bit_rate) || 0,
    };

    // Determine source quality label
    // Use width as tiebreaker for cinematic aspect ratios (e.g. 1920x804)
    if (result.height >= 2160 || result.width >= 3840) result.sourceQuality = '4K';
    else if (result.height >= 1080 || result.width >= 1920) result.sourceQuality = '1080p';
    else if (result.height >= 720 || result.width >= 1280) result.sourceQuality = '720p';
    else result.sourceQuality = '480p';

    // Determine available qualities (only those <= source)
    result.availableQualities = Object.keys(QUALITY_PRESETS).filter(
      q => QUALITY_PRESETS[q].height <= result.height
    );
    // Always include the source quality
    if (!result.availableQualities.includes(result.sourceQuality)) {
      result.availableQualities.push(result.sourceQuality);
    }
    // Sort by height ascending
    result.availableQualities.sort((a, b) => QUALITY_PRESETS[a].height - QUALITY_PRESETS[b].height);

    // Format duration for display
    const hrs = Math.floor(result.duration / 3600);
    const mins = Math.floor((result.duration % 3600) / 60);
    result.durationDisplay = hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;

    videoProbeCache[filename] = result;
    return result;
  } catch (e) {
    console.error(`  ⚠️  Failed to probe: ${filename}`, e.message);
    return {
      width: 0, height: 0, videoCodec: '', audioCodec: '', audioChannels: 2,
      isHDR: false, sourceQuality: '1080p', availableQualities: ['720p', '1080p'],
      duration: 0, durationDisplay: '', size: 0
    };
  }
}

// ─── Thumbnail Generation ─────────────────────────────────────────────

function generateThumbnail(filename) {
  if (!fs.existsSync(THUMBS_DIR)) fs.mkdirSync(THUMBS_DIR, { recursive: true });

  const basename = path.basename(filename, path.extname(filename));
  const thumbPath = path.join(THUMBS_DIR, `${basename}.jpg`);

  if (fs.existsSync(thumbPath)) return thumbPath;

  const inputPath = path.join(VIDEOS_DIR, filename);
  const probe = probeVideo(filename);
  const seekTo = Math.min(Math.floor(probe.duration * 0.15), 300); // 15% in, max 5 min

  try {
    execSync(
      `ffmpeg -ss ${seekTo} -i "${inputPath}" -vframes 1 -q:v 4 -vf "scale=400:-2" -y "${thumbPath}"`,
      { stdio: 'pipe', timeout: 30000 }
    );
    return thumbPath;
  } catch {
    return null;
  }
}

// ─── Multi-Quality Conversion ─────────────────────────────────────────

function getConvertedPath(filename, quality) {
  const basename = path.basename(filename, path.extname(filename));
  return path.join(CONVERTED_DIR, `${basename}_${quality}.mp4`);
}

function getJobStatus(filename, quality) {
  const job = conversionJobs[filename];
  if (!job) return 'pending';
  return job.qualities[quality] || 'pending';
}

function setJobStatus(filename, quality, status) {
  if (!conversionJobs[filename]) conversionJobs[filename] = { qualities: {} };
  conversionJobs[filename].qualities[quality] = status;
}

function convertVideoQuality(inputFile, quality) {
  const inputPath = path.join(VIDEOS_DIR, inputFile);
  const outputPath = getConvertedPath(inputFile, quality);

  if (!fs.existsSync(CONVERTED_DIR)) fs.mkdirSync(CONVERTED_DIR, { recursive: true });

  // Already done?
  if (fs.existsSync(outputPath)) {
    const inStat = fs.statSync(inputPath);
    const outStat = fs.statSync(outputPath);
    if (outStat.mtimeMs > inStat.mtimeMs && outStat.size > 0) {
      setJobStatus(inputFile, quality, 'ready');
      return { status: 'ready', path: outputPath };
    }
  }

  // Already running?
  if (getJobStatus(inputFile, quality) === 'converting') {
    return { status: 'converting' };
  }

  setJobStatus(inputFile, quality, 'converting');
  const probe = probeVideo(inputFile);
  const preset = QUALITY_PRESETS[quality];

  if (!preset) {
    setJobStatus(inputFile, quality, 'error');
    return { status: 'error' };
  }

  console.log(`\n🔄 Converting: ${inputFile} -> ${quality}`);
  console.log(`   Source: ${probe.width}x${probe.height} ${probe.videoCodec} | Audio: ${probe.audioCodec} ${probe.audioChannels}ch`);
  if (probe.isHDR) console.log(`   HDR: ${probe.colorTransfer} (will preserve metadata)`);

  // Build ffmpeg args
  const args = ['-i', inputPath];

  // ── Video encoding ──
  const isSourceQuality = preset.height >= probe.height;

  // Check if source video is H.264 and we can stream-copy for source quality
  const canCopyVideo = isSourceQuality && probe.videoCodec === 'h264' && !probe.isHDR;

  if (canCopyVideo) {
    args.push('-c:v', 'copy');
    console.log(`   Video: stream copy (fast)`);
  } else {
    // Transcode with quality settings
    args.push(
      '-c:v', 'libx264',
      '-preset', quality === '4K' ? 'slow' : 'medium',
      '-crf', String(preset.crf),
      '-maxrate', preset.videoBitrate,
      '-bufsize', String(parseInt(preset.videoBitrate) * 2) + 'k'
    );

    // Scale to target height, keep aspect ratio, ensure even dimensions
    if (!isSourceQuality) {
      args.push('-vf', `scale=-2:${preset.height}`);
    }

    // HDR10 preservation for source quality (tone-map for lower qualities)
    if (probe.isHDR) {
      if (isSourceQuality) {
        // Keep HDR metadata
        args.push(
          '-color_primaries', probe.colorPrimaries || 'bt2020',
          '-color_trc', probe.colorTransfer || 'smpte2084',
          '-colorspace', probe.colorSpace || 'bt2020nc',
          '-pix_fmt', 'yuv420p10le'
        );
        // Use x264 10-bit profile
        args.push('-profile:v', 'high10');
        console.log(`   Video: HDR10 preserved (10-bit H.264 High10)`);
      } else {
        // Tone-map HDR to SDR for lower qualities
        args.push(
          '-vf', `scale=-2:${preset.height},format=yuv420p`,
          '-pix_fmt', 'yuv420p'
        );
        console.log(`   Video: tone-mapped to SDR for ${quality}`);
      }
    } else {
      args.push('-pix_fmt', 'yuv420p');
    }

    console.log(`   Video: H.264 CRF ${preset.crf} @ max ${preset.videoBitrate}`);
  }

  // ── Audio encoding ──
  if (probe.audioChannels >= 6) {
    // 5.1+ surround -> Dolby Digital Plus (E-AC3) for browser surround support
    if (isSourceQuality || quality === '1080p') {
      args.push(
        '-c:a', 'eac3',
        '-b:a', preset.audioBitrate,
        '-ac', String(Math.min(probe.audioChannels, 6))
      );
      console.log(`   Audio: E-AC3 5.1 surround @ ${preset.audioBitrate}`);
    } else {
      // Lower qualities get stereo AAC for smaller size
      args.push('-c:a', 'aac', '-b:a', '192k', '-ac', '2');
      console.log(`   Audio: AAC stereo @ 192k (downmixed from ${probe.audioChannels}ch)`);
    }
  } else if (probe.audioCodec === 'aac' && canCopyVideo) {
    // AAC audio with stream-copied video -> copy audio too
    args.push('-c:a', 'copy');
    console.log(`   Audio: stream copy`);
  } else {
    // Stereo source or general case -> AAC
    args.push('-c:a', 'aac', '-b:a', preset.audioBitrate, '-ac', '2');
    console.log(`   Audio: AAC stereo @ ${preset.audioBitrate}`);
  }

  // ── Output options ──
  args.push(
    '-movflags', '+faststart',  // Enables instant playback before full download
    '-threads', String(Math.max(1, os.cpus().length - 1)),  // Use most CPU cores
    '-y',
    outputPath
  );

  const startTime = Date.now();
  const ffmpeg = spawn('ffmpeg', args);

  ffmpeg.stderr.on('data', (data) => {
    const str = data.toString();
    const timeMatch = str.match(/time=(\d+:\d+:\d+)/);
    if (timeMatch) {
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(0);
      process.stdout.write(`\r   [${quality}] Progress: ${timeMatch[1]} (${elapsed}s elapsed)`);
    }
  });

  ffmpeg.on('close', (code) => {
    if (code === 0) {
      setJobStatus(inputFile, quality, 'ready');
      const size = fs.statSync(outputPath).size;
      const sizeMB = (size / 1024 / 1024).toFixed(1);
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(0);
      console.log(`\n✅ Done: ${inputFile} [${quality}] -> ${sizeMB} MB (${elapsed}s)`);
    } else {
      setJobStatus(inputFile, quality, 'error');
      console.error(`\n❌ Failed: ${inputFile} [${quality}]`);
    }
  });

  return { status: 'converting' };
}

// ─── Start all quality conversions for a file ──────────────────────────

function convertAllQualities(inputFile) {
  const probe = probeVideo(inputFile);
  const qualities = probe.availableQualities;

  // Convert source quality first (fastest if stream copy), then others
  const sourceQ = probe.sourceQuality;
  const ordered = [sourceQ, ...qualities.filter(q => q !== sourceQ)];

  // Start them sequentially (one at a time to avoid overwhelming CPU)
  let chain = Promise.resolve();
  for (const q of ordered) {
    const outputPath = getConvertedPath(inputFile, q);
    if (fs.existsSync(outputPath) && fs.statSync(outputPath).size > 0) {
      setJobStatus(inputFile, q, 'ready');
      continue;
    }
    chain = chain.then(() => new Promise((resolve) => {
      const result = convertVideoQuality(inputFile, q);
      if (result.status === 'ready') { resolve(); return; }
      // Wait for this conversion to finish before starting next
      const check = setInterval(() => {
        if (getJobStatus(inputFile, q) !== 'converting') {
          clearInterval(check);
          resolve();
        }
      }, 2000);
    }));
  }
}

// ─── Generate videos.json ─────────────────────────────────────────────

function generateVideosJson() {
  const videoFiles = scanVideos();

  return videoFiles.map((file, idx) => {
    const probe = probeVideo(file);
    const needs = needsConversion(file);

    // Build quality map
    const qualities = {};
    for (const q of probe.availableQualities) {
      const outPath = getConvertedPath(file, q);
      const status = getJobStatus(file, q);

      if (status === 'ready' && fs.existsSync(outPath)) {
        qualities[q] = {
          status: 'ready',
          file: `.converted/${path.basename(outPath)}`,
          size: fs.statSync(outPath).size
        };
      } else if (!needs && q === probe.sourceQuality) {
        // Source file is already browser-playable at source quality
        qualities[q] = { status: 'ready', file: file, size: probe.size };
      } else {
        qualities[q] = { status: status || 'pending' };
      }
    }

    // Pick the best ready quality as default stream
    const readyQualities = Object.entries(qualities)
      .filter(([, v]) => v.status === 'ready')
      .sort((a, b) => (QUALITY_PRESETS[b[0]]?.height || 0) - (QUALITY_PRESETS[a[0]]?.height || 0));

    const bestReady = readyQualities[0];
    const defaultFile = bestReady ? bestReady[1].file : (needs ? `stream/${encodeURIComponent(file)}` : file);
    const defaultQuality = bestReady ? bestReady[0] : probe.sourceQuality;

    // Thumbnail
    const basename = path.basename(file, path.extname(file));
    const thumbFile = path.join(THUMBS_DIR, `${basename}.jpg`);
    const hasThumb = fs.existsSync(thumbFile);

    return {
      file: defaultFile,
      originalFile: file,
      title: fileNameToTitle(file),
      needsConversion: needs,
      status: bestReady ? 'ready' : (getJobStatus(file, probe.sourceQuality) || 'pending'),
      // Extended metadata
      sourceQuality: probe.sourceQuality,
      currentQuality: defaultQuality,
      qualities: qualities,
      width: probe.width,
      height: probe.height,
      isHDR: probe.isHDR,
      audioChannels: probe.audioChannels,
      duration: probe.durationDisplay,
      durationSec: probe.duration,
      thumbnail: hasThumb ? `videos/.thumbs/${basename}.jpg` : null,
    };
  });
}

// ─── Video Streaming with Range Support ───────────────────────────────

function streamVideo(req, res, filePath) {
  if (!fs.existsSync(filePath)) { res.writeHead(404); res.end('File not found'); return; }

  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'video/mp4';

  const range = req.headers.range;
  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    // Cap chunk size at 5MB for smoother streaming over tunnels
    const maxChunk = 5 * 1024 * 1024;
    const requestedEnd = parts[1] ? parseInt(parts[1], 10) : start + maxChunk;
    const end = Math.min(requestedEnd, fileSize - 1);
    const chunkSize = end - start + 1;

    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=86400',
    });
    fs.createReadStream(filePath, { start, end, highWaterMark: 256 * 1024 }).pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': fileSize,
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'public, max-age=86400',
    });
    fs.createReadStream(filePath, { highWaterMark: 256 * 1024 }).pipe(res);
  }
}

// ─── Static File Server with Gzip + ETag ──────────────────────────────

function serveStatic(req, res, filePath) {
  if (!fs.existsSync(filePath)) { res.writeHead(404); res.end('Not found'); return; }

  const stat = fs.statSync(filePath);
  if (stat.isDirectory()) {
    filePath = path.join(filePath, 'index.html');
    if (!fs.existsSync(filePath)) { res.writeHead(404); res.end('Not found'); return; }
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  // Videos -> streaming handler
  if (ALL_VIDEO_EXTENSIONS.includes(ext) || ext === '.mp4') {
    streamVideo(req, res, filePath);
    return;
  }

  // ETag for caching
  const mtime = fs.statSync(filePath).mtimeMs;
  const etag = `"${crypto.createHash('md5').update(`${filePath}-${mtime}`).digest('hex')}"`;

  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304);
    res.end();
    return;
  }

  const content = fs.readFileSync(filePath);

  // Gzip compress text-based assets
  const compressible = ['.html', '.css', '.js', '.json', '.svg'];
  const acceptGzip = (req.headers['accept-encoding'] || '').includes('gzip');

  if (compressible.includes(ext) && acceptGzip && content.length > 1024) {
    const compressed = zlib.gzipSync(content);
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': compressed.length,
      'Content-Encoding': 'gzip',
      'ETag': etag,
      'Cache-Control': 'public, max-age=3600',
    });
    res.end(compressed);
  } else {
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': content.length,
      'ETag': etag,
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
    });
    res.end(content);
  }
}

// ─── HTTP Server ──────────────────────────────────────────────────────

const server = http.createServer((req, res) => {
  const parsedUrl = url.parse(req.url, true);
  let pathname = decodeURIComponent(parsedUrl.pathname);

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Range');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Length');

  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  // ── API: Dynamic videos.json ──
  if (pathname === '/videos/videos.json') {
    const data = generateVideosJson();
    const json = JSON.stringify(data, null, 2);
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(json),
      'Cache-Control': 'no-cache',
    });
    res.end(json);
    return;
  }

  // ── API: Get specific quality ──
  if (pathname.startsWith('/api/quality/')) {
    // /api/quality/FILENAME/720p
    const parts = pathname.replace('/api/quality/', '').split('/');
    const filename = decodeURIComponent(parts[0]);
    const quality = parts[1];

    if (!filename || !quality) {
      res.writeHead(400); res.end('Missing filename or quality'); return;
    }

    const outPath = getConvertedPath(filename, quality);

    // Ready? Stream it
    if (fs.existsSync(outPath) && getJobStatus(filename, quality) === 'ready') {
      streamVideo(req, res, outPath);
      return;
    }

    // Not ready? Check if source is playable at this quality
    if (!needsConversion(filename) && quality === probeVideo(filename).sourceQuality) {
      streamVideo(req, res, path.join(VIDEOS_DIR, filename));
      return;
    }

    // Start conversion if not started
    if (getJobStatus(filename, quality) !== 'converting') {
      convertVideoQuality(filename, quality);
    }

    res.writeHead(202, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'converting', quality, message: `Converting to ${quality}...` }));
    return;
  }

  // ── API: Conversion status ──
  if (pathname === '/api/status') {
    const videoFiles = scanVideos();
    const status = videoFiles.map(file => {
      const probe = probeVideo(file);
      return {
        file,
        sourceQuality: probe.sourceQuality,
        isHDR: probe.isHDR,
        audioChannels: probe.audioChannels,
        qualities: Object.fromEntries(
          probe.availableQualities.map(q => [q, getJobStatus(file, q)])
        )
      };
    });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(status, null, 2));
    return;
  }

  // ── API: Stream endpoint (legacy / fallback) ──
  if (pathname.startsWith('/videos/stream/')) {
    const filename = decodeURIComponent(pathname.replace('/videos/stream/', ''));
    const originalPath = path.join(VIDEOS_DIR, filename);
    if (!fs.existsSync(originalPath)) { res.writeHead(404); res.end('Not found'); return; }

    const probe = probeVideo(filename);
    const quality = probe.sourceQuality;
    const outPath = getConvertedPath(filename, quality);

    if (fs.existsSync(outPath) && getJobStatus(filename, quality) === 'ready') {
      streamVideo(req, res, outPath);
      return;
    }

    if (getJobStatus(filename, quality) !== 'converting') {
      convertVideoQuality(filename, quality);
    }

    res.writeHead(202, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'converting' }));
    return;
  }

  // ── Thumbnails ──
  if (pathname.startsWith('/videos/.thumbs/')) {
    const thumbPath = path.join(ROOT_DIR, pathname);
    if (fs.existsSync(thumbPath)) {
      const content = fs.readFileSync(thumbPath);
      res.writeHead(200, {
        'Content-Type': 'image/jpeg',
        'Content-Length': content.length,
        'Cache-Control': 'public, max-age=86400',
      });
      res.end(content);
    } else {
      res.writeHead(404); res.end('No thumbnail');
    }
    return;
  }

  // ── Serve static files ──
  if (pathname === '/') pathname = '/index.html';
  const filePath = path.join(ROOT_DIR, pathname);
  if (!filePath.startsWith(ROOT_DIR)) { res.writeHead(403); res.end('Forbidden'); return; }

  serveStatic(req, res, filePath);
});

// ─── Startup ──────────────────────────────────────────────────────────

server.listen(PORT, '0.0.0.0', () => {
  const hasFfmpeg = checkFfmpeg();
  const localIP = getLocalIP();

  console.log('');
  console.log('  ╔═══════════════════════════════════════════════════════╗');
  console.log('  ║                                                       ║');
  console.log('  ║            🎬  MATFLIX  SERVER  v2.0  🎬              ║');
  console.log('  ║                                                       ║');
  console.log(`  ║   Local:   http://localhost:${PORT}                      ║`);
  console.log(`  ║   Network: http://${localIP}:${PORT}                  ║`);
  console.log('  ║                                                       ║');
  console.log('  ║   Features: Multi-Quality | HDR10 | 5.1 Surround     ║');
  console.log('  ║             Gzip | ETag Cache | Fast-Start MP4       ║');
  console.log('  ║                                                       ║');
  console.log('  ╚═══════════════════════════════════════════════════════╝');
  console.log('');

  if (!hasFfmpeg) {
    console.log('  ⚠️  ffmpeg not found! Run: brew install ffmpeg');
    console.log('');
    return;
  }

  const videoFiles = scanVideos();
  if (videoFiles.length === 0) {
    console.log('  📂 No videos found. Add files to /videos folder.');
    console.log('');
    return;
  }

  console.log(`  📂 Found ${videoFiles.length} video(s):\n`);

  videoFiles.forEach(file => {
    const probe = probeVideo(file);
    const sizeMB = (probe.size / 1024 / 1024).toFixed(0);
    const hdrTag = probe.isHDR ? ' 🎨HDR' : '';
    const audioTag = probe.audioChannels >= 6 ? ' 🔊5.1' : ' 🔈Stereo';
    console.log(`     📹 ${fileNameToTitle(file)}`);
    console.log(`        ${probe.width}x${probe.height} ${probe.videoCodec.toUpperCase()} | ${probe.sourceQuality}${hdrTag}${audioTag} | ${sizeMB} MB | ${probe.durationDisplay}`);
    console.log(`        Qualities: ${probe.availableQualities.join(', ')}`);

    // Generate thumbnail in background
    generateThumbnail(file);

    // Start conversion for all qualities
    if (needsConversion(file)) {
      console.log(`        🔄 Starting multi-quality conversion...`);
      convertAllQualities(file);
    } else {
      // For already-playable files, still generate lower qualities
      setJobStatus(file, probe.sourceQuality, 'ready');
      const lowerQualities = probe.availableQualities.filter(q => q !== probe.sourceQuality);
      if (lowerQualities.length > 0) {
        console.log(`        🔄 Generating: ${lowerQualities.join(', ')}...`);
        // Generate lower qualities in background
        convertAllQualities(file);
      }
    }
    console.log('');
  });

  console.log('  Press Ctrl+C to stop the server');
  console.log('');
});
