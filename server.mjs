import { createServer } from 'node:http';
import { randomUUID, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile, writeFile, rename, mkdir, rm, access, copyFile, cp, stat } from 'node:fs/promises';
import { createReadStream, createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import Busboy from 'busboy';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const ENV_PATH = path.join(ROOT, '.env');

function readEnvFile(source) {
  const values = {};
  for (const line of source.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (match && !match[1].startsWith('#')) values[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return values;
}

let envFile = {};
try { envFile = readEnvFile(await readFile(ENV_PATH, 'utf8')); } catch {}
const DATA_DIR = path.resolve(process.env.DATA_DIR || envFile.DATA_DIR || path.join(ROOT, 'data'));
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || envFile.UPLOAD_DIR || path.join(ROOT, 'uploads'));
const PROJECTS_PATH = path.join(DATA_DIR, 'projects.json');
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || envFile.ADMIN_PASSWORD;
const PORT = Number(process.env.PORT || envFile.PORT || 4173);
const MAX_UPLOAD_BYTES = Number(process.env.MAX_UPLOAD_BYTES || envFile.MAX_UPLOAD_BYTES || 350 * 1024 * 1024);
if (!ADMIN_PASSWORD) {
  console.error('Admin paroli topilmadi. Render Environment yoki lokal .env ichida ADMIN_PASSWORD ni sozlang.');
  process.exit(1);
}

await mkdir(DATA_DIR, { recursive: true });
try { await access(PROJECTS_PATH); }
catch {
  try { await copyFile(path.join(ROOT, 'data', 'projects.json'), PROJECTS_PATH); }
  catch { await writeFile(PROJECTS_PATH, '[]\n', 'utf8'); }
}
try { await access(UPLOAD_DIR); }
catch {
  try { await cp(path.join(ROOT, 'uploads'), UPLOAD_DIR, { recursive: true }); }
  catch { await mkdir(UPLOAD_DIR, { recursive: true }); }
}

const sessions = new Map();
const loginAttempts = new Map();
const SESSION_TTL = 8 * 60 * 60 * 1000;
const MAX_SCREENSHOTS = 12;
const MAX_SCREENSHOT_BYTES = 20 * 1024 * 1024;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon'
};

async function loadProjects() {
  try {
    const parsed = JSON.parse(await readFile(PROJECTS_PATH, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function saveProjects(projects) {
  const temporary = `${PROJECTS_PATH}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(projects, null, 2)}\n`, 'utf8');
  await rename(temporary, PROJECTS_PATH);
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = Buffer.from(JSON.stringify(payload));
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(body);
}

function sendError(res, status, message) {
  sendJson(res, status, { error: message });
}

function parseCookies(header = '') {
  return Object.fromEntries(header.split(';').map((part) => part.trim()).filter(Boolean).map((part) => {
    const index = part.indexOf('=');
    return index < 0 ? [part, ''] : [part.slice(0, index), decodeURIComponent(part.slice(index + 1))];
  }));
}

function getSession(req) {
  const token = parseCookies(req.headers.cookie).bytex_admin;
  if (!token) return false;
  const expiry = sessions.get(token);
  if (!expiry || expiry < Date.now()) { sessions.delete(token); return false; }
  sessions.set(token, Date.now() + SESSION_TTL);
  return true;
}

function checkSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}

function safeFilename(original, fallback) {
  const name = path.basename(String(original || fallback).replaceAll('\\', '/'));
  return name.replace(/[^\p{L}\p{N}_. ()-]/gu, '_').slice(0, 128) || fallback;
}

function extensionOf(name) {
  return path.extname(String(name || '')).toLowerCase();
}

function normalizeDriveFileUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.hostname !== 'drive.google.com') return null;
    const pathMatch = url.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]+)/);
    const id = pathMatch?.[1] || url.searchParams.get('id');
    if (!id || !/^[A-Za-z0-9_-]+$/.test(id)) return null;
    return `https://drive.google.com/file/d/${id}/view?usp=sharing`;
  } catch {
    return null;
  }
}

function driveFileId(value) {
  const normalized = normalizeDriveFileUrl(value);
  return normalized?.match(/^https:\/\/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/)?.[1] || null;
}

function publicProject(project, { admin = false } = {}) {
  const screenshots = Array.isArray(project.screenshots) ? project.screenshots : [];
  const hasDownload = Boolean(project.file || driveFileId(project.downloadUrl));
  return {
    id: project.id,
    title: project.title,
    type: project.type,
    description: project.description,
    siteUrl: project.siteUrl || null,
    createdAt: project.createdAt,
    hasDownload,
    ...(admin ? { downloadSource: project.downloadUrl ? 'google-drive' : project.file ? 'server' : null } : {}),
    downloadName: project.file?.downloadName || null,
    screenshots: screenshots.map((_, index) => `/api/files/${project.id}/screenshots/${index}`),
    actionUrl: hasDownload ? `/api/files/${project.id}/download` : (project.siteUrl || null),
  };
}

function readRequest(req, limit = MAX_UPLOAD_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error('Yuklangan fayllar ruxsat etilgan hajmdan katta.'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks, size)));
    req.on('error', reject);
  });
}

function parseMultipartToDisk(req, contentType, destination) {
  const declaredSize = Number(req.headers['content-length'] || 0);
  if (declaredSize > MAX_UPLOAD_BYTES) {
    req.resume();
    return Promise.reject(Object.assign(new Error('Yuklangan fayllar ruxsat etilgan hajmdan katta.'), { status: 413 }));
  }

  return new Promise((resolve, reject) => {
    let parser;
    try {
      parser = Busboy({
        headers: { ...req.headers, 'content-type': contentType },
        limits: { fieldNameSize: 100, fieldSize: 5000, fields: 12, fileSize: MAX_UPLOAD_BYTES, files: MAX_SCREENSHOTS + 1, parts: 24 },
      });
    } catch (error) {
      reject(Object.assign(error, { status: 400 }));
      return;
    }

    const fields = new Map();
    const files = [];
    const pendingWrites = [];
    let parseError = null;
    let finished = false;
    const rememberError = (error) => { parseError ||= error; };

    parser.on('field', (name, value, info) => {
      if (info.nameTruncated || info.valueTruncated) rememberError(Object.assign(new Error('Forma maydoni ruxsat etilgan hajmdan katta.'), { status: 400 }));
      fields.set(name, value);
    });
    parser.on('file', (name, stream, info) => {
      if (!['projectFile', 'screenshots'].includes(name) || !info.filename) { stream.resume(); return; }
      const diskName = `incoming-${randomUUID()}${extensionOf(info.filename)}`;
      const file = { name, filename: info.filename || '', mimeType: info.mimeType || 'application/octet-stream', diskName, size: 0 };
      files.push(file);
      stream.on('data', (chunk) => { file.size += chunk.length; });
      const destinationPath = path.join(destination, diskName);
      pendingWrites.push(
        pipeline(stream, createWriteStream(destinationPath, { flags: 'wx' }))
          .then(() => {
            if (stream.truncated) throw Object.assign(new Error('Yuklangan fayl ruxsat etilgan hajmdan katta.'), { status: 413 });
          })
          .catch(rememberError),
      );
    });
    parser.on('fieldsLimit', () => rememberError(Object.assign(new Error('Forma maydonlari soni ruxsat etilganidan ko‘p.'), { status: 400 })));
    parser.on('filesLimit', () => rememberError(Object.assign(new Error('Yuklangan fayllar soni ruxsat etilganidan ko‘p.'), { status: 400 })));
    parser.on('partsLimit', () => rememberError(Object.assign(new Error('Forma qismlari soni ruxsat etilganidan ko‘p.'), { status: 400 })));
    parser.on('error', rememberError);
    req.on('error', rememberError);
    parser.on('close', async () => {
      if (finished) return;
      finished = true;
      await Promise.all(pendingWrites);
      if (parseError) reject(parseError);
      else resolve({ fields, files });
    });
    req.pipe(parser);
  });
}

function safeContentDisposition(filename) {
  const ascii = filename.replace(/[^\x20-\x7E]/g, '_').replace(/["\\;]/g, '_');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

async function sendLocalFile(res, filename, { mimeType, downloadName = null } = {}) {
  try {
    const fileInfo = await stat(filename);
    const type = mimeType || MIME[path.extname(filename).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': fileInfo.size,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': downloadName ? 'private, no-cache' : 'public, max-age=3600',
      ...(downloadName ? { 'Content-Disposition': safeContentDisposition(downloadName) } : {}),
    });
    const stream = createReadStream(filename);
    stream.on('error', (error) => {
      if (!res.headersSent) sendError(res, 404, 'Fayl topilmadi.');
      else res.destroy(error);
    });
    stream.pipe(res);
  } catch {
    sendError(res, 404, 'Fayl topilmadi.');
  }
}

function trustedGoogleHost(hostname) {
  const host = hostname.toLowerCase();
  return host === 'google.com' || host.endsWith('.google.com') || host.endsWith('.googleusercontent.com');
}

function htmlAttribute(tag, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = tag.match(new RegExp(`\\b${escaped}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  return match?.[1] ?? match?.[2] ?? match?.[3] ?? null;
}

function decodeHtml(value) {
  return value.replaceAll('&amp;', '&').replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>');
}

async function fetchDriveFile(fileId, rangeHeader) {
  const cookies = new Map();
  const visited = new Set();
  let requestUrl = new URL('https://drive.google.com/uc?export=download');
  requestUrl.searchParams.set('id', fileId);

  for (let attempt = 0; attempt < 12; attempt += 1) {
    if (visited.has(requestUrl.href)) throw new Error('Drive yuklab olish tasdig‘i takrorlandi.');
    visited.add(requestUrl.href);
    const headers = { 'User-Agent': 'Mozilla/5.0', Accept: '*/*', 'Accept-Encoding': 'identity' };
    if (cookies.size) headers.Cookie = [...cookies].map(([name, value]) => `${name}=${value}`).join('; ');
    if (rangeHeader) headers.Range = rangeHeader;
    const response = await fetch(requestUrl, { headers, redirect: 'manual' });
    const setCookies = response.headers.getSetCookie?.() || (response.headers.get('set-cookie') ? [response.headers.get('set-cookie')] : []);
    for (const setCookie of setCookies) {
      const pair = setCookie.split(';', 1)[0];
      const separator = pair.indexOf('=');
      if (separator > 0) cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) throw new Error('Drive yuklab olish manzilini bermadi.');
      const nextUrl = new URL(location, requestUrl);
      if (!trustedGoogleHost(nextUrl.hostname)) throw new Error('Drive noma’lum yuklab olish manziliga yo‘naltirdi.');
      requestUrl = nextUrl;
      continue;
    }

    const contentType = response.headers.get('content-type') || '';
    if (response.ok && !contentType.toLowerCase().includes('text/html')) return response;
    if (!contentType.toLowerCase().includes('text/html')) return response;

    const page = await response.text();
    const form = page.match(/<form\b[\s\S]*?<\/form>/i)?.[0] || '';
    const formTag = form.match(/<form\b[^>]*>/i)?.[0] || '';
    const action = htmlAttribute(formTag, 'action');
    let nextUrl = action ? new URL(decodeHtml(action), requestUrl) : null;
    if (nextUrl && !trustedGoogleHost(nextUrl.hostname)) throw new Error('Drive noma’lum yuklab olish manzilini qaytardi.');
    if (nextUrl) {
      for (const inputTag of form.matchAll(/<input\b[^>]*>/gi)) {
        const tag = inputTag[0];
        if ((htmlAttribute(tag, 'type') || '').toLowerCase() !== 'hidden') continue;
        const name = htmlAttribute(tag, 'name');
        const value = htmlAttribute(tag, 'value');
        if (name && value !== null) nextUrl.searchParams.set(name, decodeHtml(value));
      }
    } else {
      const confirmCookie = [...cookies].find(([name]) => name.startsWith('download_warning'))?.[1];
      const token = page.match(/[?&]confirm=([A-Za-z0-9_-]+)/)?.[1] || confirmCookie || 't';
      nextUrl = new URL(requestUrl);
      nextUrl.searchParams.set('confirm', token);
    }
    if (!nextUrl.searchParams.has('confirm')) {
      const confirmCookie = [...cookies].find(([name]) => name.startsWith('download_warning'))?.[1];
      nextUrl.searchParams.set('confirm', confirmCookie || 't');
    }
    requestUrl = nextUrl;
  }
  throw new Error('Drive faylini yuklab olishga ruxsat bermadi. Havola va yuklab olish ruxsatini tekshiring.');
}

function driveFilename(contentDisposition, fallback) {
  const encoded = contentDisposition?.match(/filename\*\s*=\s*UTF-8''([^;]+)/i)?.[1];
  if (encoded) {
    try { return safeFilename(decodeURIComponent(encoded.trim().replace(/^"|"$/g, '')), fallback); } catch {}
  }
  const quoted = contentDisposition?.match(/filename\s*=\s*"([^"]+)"/i)?.[1];
  const plain = contentDisposition?.match(/filename\s*=\s*([^;]+)/i)?.[1];
  return safeFilename(quoted || plain?.trim() || fallback, fallback);
}

async function sendDriveFile(req, res, project, fileId) {
  let upstream;
  try { upstream = await fetchDriveFile(fileId, req.headers.range); }
  catch (error) {
    console.error('Drive faylini olishda xato:', error.message);
    return sendError(res, 502, 'Faylni yuklab bo‘lmadi. Admin Drive ulashish va yuklab olish ruxsatini tekshirsin.');
  }
  if (!upstream.ok) {
    await upstream.body?.cancel().catch(() => {});
    return sendError(res, upstream.status === 404 ? 404 : 502, 'Drive faylni bermadi. Fayl mavjudligi va ulashish ruxsatini tekshiring.');
  }
  const filename = driveFilename(upstream.headers.get('content-disposition'), safeFilename(project.title, 'loyiha'));
  const headers = {
    'Content-Type': upstream.headers.get('content-type') || 'application/octet-stream',
    'Content-Disposition': safeContentDisposition(filename),
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Accept-Ranges': upstream.headers.get('accept-ranges') || 'bytes',
  };
  const length = upstream.headers.get('content-length');
  const range = upstream.headers.get('content-range');
  if (length) headers['Content-Length'] = length;
  if (range) headers['Content-Range'] = range;
  res.writeHead(upstream.status, headers);
  if (!upstream.body) return res.end();
  try { await pipeline(Readable.fromWeb(upstream.body), res); }
  catch (error) { if (!res.destroyed) res.destroy(error); }
}

async function handleApi(req, res, url) {
  const pathname = url.pathname;
  if (req.method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, service: 'bytex-gallery' });
  }
  if (req.method === 'GET' && pathname === '/api/projects') {
    const projects = await loadProjects();
    return sendJson(res, 200, { projects: projects.map(publicProject).reverse() });
  }
  if (req.method === 'GET' && pathname === '/api/admin/session') {
    return sendJson(res, 200, { authenticated: getSession(req) });
  }
  if (req.method === 'POST' && pathname === '/api/admin/login') {
    if (!checkSameOrigin(req)) return sendError(res, 403, 'So‘rov manbasi ruxsat etilmadi.');
    const ip = req.socket.remoteAddress || 'local';
    const attempt = loginAttempts.get(ip) || { count: 0, start: Date.now() };
    if (Date.now() - attempt.start > 15 * 60 * 1000) { attempt.count = 0; attempt.start = Date.now(); }
    if (attempt.count >= 8) return sendError(res, 429, 'Urinishlar ko‘paydi. 15 daqiqadan keyin qayta urinib ko‘ring.');
    let payload;
    try { payload = JSON.parse((await readRequest(req, 20 * 1024)).toString('utf8')); }
    catch (error) { return sendError(res, error.status || 400, 'Parol so‘rovi noto‘g‘ri.'); }
    const supplied = Buffer.from(String(payload.password || ''));
    const expected = Buffer.from(ADMIN_PASSWORD);
    const valid = supplied.length === expected.length && timingSafeEqual(supplied, expected);
    if (!valid) {
      attempt.count += 1;
      loginAttempts.set(ip, attempt);
      return sendError(res, 401, 'Parol noto‘g‘ri.');
    }
    loginAttempts.delete(ip);
    const token = randomBytes(32).toString('base64url');
    sessions.set(token, Date.now() + SESSION_TTL);
    const secure = process.env.NODE_ENV === 'production' || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': `bytex_admin=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL / 1000}${secure}` });
  }
  if (req.method === 'POST' && pathname === '/api/admin/logout') {
    if (!checkSameOrigin(req)) return sendError(res, 403, 'So‘rov manbasi ruxsat etilmadi.');
    const token = parseCookies(req.headers.cookie).bytex_admin;
    if (token) sessions.delete(token);
    const secure = process.env.NODE_ENV === 'production' || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': `bytex_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure}` });
  }
  if (pathname.startsWith('/api/admin/')) {
    if (!getSession(req)) return sendError(res, 401, 'Admin sifatida qayta kiring.');
    if (!checkSameOrigin(req)) return sendError(res, 403, 'So‘rov manbasi ruxsat etilmadi.');
    if (req.method === 'GET' && pathname === '/api/admin/projects') {
      const projects = await loadProjects();
      return sendJson(res, 200, { projects: projects.map((project) => publicProject(project, { admin: true })).reverse() });
    }
    const deleteMatch = pathname.match(/^\/api\/admin\/projects\/([0-9a-f-]{36})$/i);
    if (req.method === 'DELETE' && deleteMatch) {
      const id = deleteMatch[1];
      const projects = await loadProjects();
      const project = projects.find((item) => item.id === id);
      if (!project) return sendError(res, 404, 'Loyiha topilmadi.');
      await saveProjects(projects.filter((item) => item.id !== id));
      await rm(path.join(UPLOAD_DIR, id), { recursive: true, force: true }).catch((error) => {
        console.error('Loyiha fayllarini tozalashda xato:', error.message);
      });
      return sendJson(res, 200, { ok: true, driveOriginalKept: Boolean(project.downloadUrl) });
    }
    if (req.method === 'PATCH' && deleteMatch) {
      let payload;
      try { payload = JSON.parse((await readRequest(req, 20 * 1024)).toString('utf8')); }
      catch { return sendError(res, 400, 'Drive havolasi noto‘g‘ri formatda.'); }
      const projects = await loadProjects();
      const project = projects.find((item) => item.id === deleteMatch[1]);
      if (!project) return sendError(res, 404, 'Loyiha topilmadi.');
      if (project.type !== 'software') return sendError(res, 400, 'Drive fayli faqat dastur yoki ilova loyihasiga biriktiriladi.');
      const driveUrl = String(payload.driveUrl || '').trim();
      if (driveUrl) {
        const normalizedDriveUrl = normalizeDriveFileUrl(driveUrl);
        if (!normalizedDriveUrl) return sendError(res, 400, 'Google Drive fayl havolasi noto‘g‘ri. HTTPS ulashish havolasini kiriting.');
        project.downloadUrl = normalizedDriveUrl;
      } else {
        project.downloadUrl = null;
      }
      await saveProjects(projects);
      return sendJson(res, 200, { project: publicProject(project, { admin: true }) });
    }
    if (req.method === 'POST' && pathname === '/api/admin/projects') {
      const contentType = req.headers['content-type'] || '';
      if (!contentType.toLowerCase().startsWith('multipart/form-data')) return sendError(res, 415, 'Loyiha formasi noto‘g‘ri formatda.');
      const id = randomUUID();
      const projectDirectory = path.join(UPLOAD_DIR, id);
      let parsed;
      try {
        await mkdir(projectDirectory, { recursive: true });
        parsed = await parseMultipartToDisk(req, contentType, projectDirectory);
      } catch (error) {
        await rm(projectDirectory, { recursive: true, force: true }).catch(() => {});
        return sendError(res, error.status || 400, error.message || 'Fayllarni o‘qib bo‘lmadi.');
      }
      const rejectUpload = async (status, message) => {
        await rm(projectDirectory, { recursive: true, force: true }).catch(() => {});
        return sendError(res, status, message);
      };
      const field = (name) => String(parsed.fields.get(name) || '').trim();
      const title = field('title');
      const description = field('description');
      const type = field('projectType');
      const siteUrl = field('siteUrl');
      const softwareStorage = field('softwareStorage') || 'upload';
      const driveUrl = field('driveUrl');
      if (!title || title.length > 100) return rejectUpload(400, 'Loyiha nomi 1–100 belgi bo‘lsin.');
      if (!description || description.length > 2500) return rejectUpload(400, 'Loyiha haqida ma’lumot kiriting (2500 belgigacha).');
      if (!['software', 'website'].includes(type)) return rejectUpload(400, 'Loyiha turini tanlang.');
      if (type === 'software' && !['upload', 'drive'].includes(softwareStorage)) return rejectUpload(400, 'Faylni saqlash usulini tanlang.');
      if (type === 'website') {
        let parsedUrl;
        try { parsedUrl = new URL(siteUrl); } catch { return rejectUpload(400, 'Sayt manzilini to‘liq kiriting, masalan https://example.com.'); }
        if (!['http:', 'https:'].includes(parsedUrl.protocol)) return rejectUpload(400, 'Sayt manzili http yoki https bilan boshlanishi kerak.');
      }
      const projectFiles = parsed.files.filter((item) => item.name === 'projectFile');
      const screenshotFiles = parsed.files.filter((item) => item.name === 'screenshots');
      if (projectFiles.length > 1) return rejectUpload(400, 'Bitta dastur faylini tanlang.');
      const upload = projectFiles[0];
      const normalizedDriveUrl = softwareStorage === 'drive' ? normalizeDriveFileUrl(driveUrl) : null;
      if (type === 'software' && softwareStorage === 'drive' && !normalizedDriveUrl) return rejectUpload(400, 'Google Drive fayl havolasi noto‘g‘ri. Faylning HTTPS orqali ulashish havolasini kiriting.');
      if (type === 'software' && softwareStorage === 'upload' && (!upload || upload.size === 0)) return rejectUpload(400, 'Dastur faylini tanlang.');
      if (upload && !['.zip', '.exe', '.rar', '.apk'].includes(extensionOf(upload.filename))) return rejectUpload(400, 'Faqat ZIP, EXE, RAR yoki APK dastur fayllari qabul qilinadi.');
      if (screenshotFiles.length > MAX_SCREENSHOTS) return rejectUpload(400, `Eng ko‘pi bilan ${MAX_SCREENSHOTS} ta skrinshot yuklash mumkin.`);
      for (const item of screenshotFiles) {
        if (!['.png', '.jpg', '.jpeg', '.webp'].includes(extensionOf(item.filename))) return rejectUpload(400, 'Skrinshotlar PNG, JPG yoki WEBP bo‘lishi kerak.');
        if (item.size > MAX_SCREENSHOT_BYTES) return rejectUpload(413, 'Har bir skrinshot 20 MB dan kichik bo‘lsin.');
      }

      const project = {
        id, title, type, description, siteUrl: type === 'website' ? siteUrl : null,
        downloadUrl: type === 'software' && softwareStorage === 'drive' ? normalizedDriveUrl : null,
        createdAt: new Date().toISOString(), file: null, screenshots: []
      };
      try {
        if (upload) {
          const ext = extensionOf(upload.filename);
          const diskName = `program${ext}`;
          await rename(path.join(projectDirectory, upload.diskName), path.join(projectDirectory, diskName));
          project.file = { diskName, downloadName: safeFilename(upload.filename, `dastur${ext}`) };
        }
        for (let index = 0; index < screenshotFiles.length; index += 1) {
          const item = screenshotFiles[index];
          const ext = extensionOf(item.filename);
          const diskName = `screenshot-${String(index + 1).padStart(2, '0')}${ext}`;
          await rename(path.join(projectDirectory, item.diskName), path.join(projectDirectory, diskName));
          project.screenshots.push({ diskName, mimeType: MIME[ext] });
        }
        const projects = await loadProjects();
        projects.push(project);
        await saveProjects(projects);
        return sendJson(res, 201, { project: publicProject(project) });
      } catch (error) {
        await rm(projectDirectory, { recursive: true, force: true }).catch(() => {});
        console.error('Loyihani saqlashda xato:', error);
        return sendError(res, 500, 'Loyihani saqlab bo‘lmadi. Diskda joy borligini tekshiring.');
      }
    }
  }

  if (req.method === 'GET') {
    const fileMatch = pathname.match(/^\/api\/files\/([0-9a-f-]{36})\/(download|screenshots\/(\d+))$/i);
    if (fileMatch) {
      const [, id, resource, imageIndex] = fileMatch;
      const project = (await loadProjects()).find((item) => item.id === id);
      if (!project) return sendError(res, 404, 'Loyiha topilmadi.');
      if (resource === 'download') {
        const fileId = driveFileId(project.downloadUrl);
        if (fileId) return sendDriveFile(req, res, project, fileId);
        if (project.file) return sendLocalFile(res, path.join(UPLOAD_DIR, id, project.file.diskName), { downloadName: project.file.downloadName });
        return sendError(res, 404, 'Yuklab olinadigan fayl topilmadi.');
      }
      const image = project.screenshots?.[Number(imageIndex)];
      if (!image) return sendError(res, 404, 'Skrinshot topilmadi.');
      return sendLocalFile(res, path.join(UPLOAD_DIR, id, image.diskName), { mimeType: image.mimeType });
    }
  }
  return sendError(res, 404, 'API manzili topilmadi.');
}

const staticFiles = new Map([
  ['/', 'index.html'], ['/index.html', 'index.html'], ['/projects', 'projects.html'], ['/projects/', 'projects.html'], ['/projects.html', 'projects.html'],
  ['/server.mjs', null], ['/.env', null], ['/data/projects.json', null],
  ['/robots.txt', 'robots.txt'], ['/sitemap.xml', 'sitemap.xml'],
  ['/css/style.css', 'css/style.css'], ['/css/projects.css', 'css/projects.css'], ['/js/script.js', 'js/script.js'], ['/js/projects.js', 'js/projects.js'],
  ['/assets/bytex-logo.png', 'assets/bytex-logo.png'], ['/assets/profile-bytex.png', 'assets/profile-bytex.png'], ['/favicon.ico', 'assets/bytex-logo.png'],
]);

const server = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  let url;
  try { url = new URL(req.url, `http://${req.headers.host || 'localhost'}`); }
  catch { return sendError(res, 400, 'Manzil noto‘g‘ri.'); }
  try {
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    const relative = staticFiles.get(url.pathname);
    if (!relative || !['GET', 'HEAD'].includes(req.method)) return sendError(res, 404, 'Sahifa topilmadi.');
    const absolute = path.join(ROOT, relative);
    try {
      let file = await readFile(absolute);
      if (['index.html', 'projects.html', 'robots.txt', 'sitemap.xml'].includes(relative)) {
        const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
        const protocol = forwardedProto || (req.socket.encrypted ? 'https' : 'http');
        const origin = process.env.PUBLIC_SITE_URL || `${protocol}://${req.headers.host || 'localhost'}`;
        file = Buffer.from(file.toString('utf8').replaceAll('__PUBLIC_SITE_URL__', origin.replace(/\/$/, '')));
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(absolute).toLowerCase()] || 'application/octet-stream', 'Content-Length': file.length, 'Cache-Control': 'no-cache' });
      return req.method === 'HEAD' ? res.end() : res.end(file);
    } catch {
      return sendError(res, 404, 'Sahifa fayli topilmadi.');
    }
  } catch (error) {
    if (!res.headersSent) sendError(res, error.status || 500, error.status === 413 ? error.message : 'Serverda xatolik yuz berdi.');
    else res.destroy();
    if (!error.status) console.error(error);
  }
});

const HOST = process.env.HOST || '0.0.0.0';
const OPEN_BROWSER = process.env.BYTEX_OPEN_BROWSER === '1';

function listenOnAvailablePort(port, attempts = 0) {
  let settled = false;
  const onError = (error) => {
    if (settled) return;
    settled = true;
    server.removeListener('error', onError);
    if (error.code === 'EADDRINUSE' && attempts < 20) {
      const nextPort = port + 1;
      console.log(`${port}-port band. ${nextPort}-portni sinayapman…`);
      setTimeout(() => listenOnAvailablePort(nextPort, attempts + 1), 150);
      return;
    }
    console.error(`Serverni ${port}-portda ishga tushirib bo‘lmadi: ${error.message}`);
    process.exitCode = 1;
  };
  server.once('error', onError);
  server.listen(port, HOST, () => {
    if (settled) return;
    settled = true;
    server.removeListener('error', onError);
    const pageUrl = `http://127.0.0.1:${port}/projects.html`;
    console.log(`Bytex lokal serveri ishga tushdi: ${pageUrl}`);
    console.log('Serverni to‘xtatish uchun shu oynada Ctrl+C bosing.');
    if (OPEN_BROWSER && process.platform === 'win32') {
      const browser = spawn('cmd.exe', ['/d', '/s', '/c', 'start', '""', pageUrl], { detached: true, stdio: 'ignore', windowsHide: true });
      browser.unref();
    }
  });
}

listenOnAvailablePort(PORT);
