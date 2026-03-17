const express = require('express');
const session = require('express-session');
const path = require('path');
const fs = require('fs');
const archiver = require('archiver');
const { BlobServiceClient, AnonymousCredential } = require('@azure/storage-blob');

const config = JSON.parse(fs.readFileSync('./config.json', 'utf-8'));

const app = express();
const PORT = 3000;
const LIKES_FILE = path.join(__dirname, 'likes.json');
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.tiff', '.svg']);

// ---------- helpers ----------

function loadLikes() {
  if (!fs.existsSync(LIKES_FILE)) return {};
  try { return JSON.parse(fs.readFileSync(LIKES_FILE, 'utf-8')); } catch { return {}; }
}

function saveLikes(data) {
  fs.writeFileSync(LIKES_FILE, JSON.stringify(data, null, 2));
}

function resolveUserFolder(user) {
  const folder = user.photoFolder;
  return path.isAbsolute(folder) ? folder : path.join(__dirname, folder);
}

function isImageFile(filename) {
  return IMAGE_EXTENSIONS.has(path.extname(filename).toLowerCase());
}

function requireAuth(req, res, next) {
  if (req.session && req.session.userId) return next();
  res.status(401).json({ error: 'Not authenticated' });
}

// ---------- middleware ----------

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  secret: config.session.secret,
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: (config.session.maxAgeHours || 24) * 60 * 60 * 1000 }
}));

// ---------- auth routes ----------

// Return list of display names (no passwords)
app.get('/api/users', (req, res) => {
  const users = config.users.map(u => ({ id: u.id, displayName: u.displayName }));
  res.json(users);
});

app.post('/api/login', (req, res) => {
  const { userId, password } = req.body;
  const user = config.users.find(u => u.id === userId);
  if (!user || user.password !== password) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  req.session.userId = user.id;
  res.json({ success: true, displayName: user.displayName });
});

app.post('/api/logout', (req, res) => {
  req.session.destroy();
  res.json({ success: true });
});

app.get('/api/me', (req, res) => {
  if (!req.session.userId) return res.json({ loggedIn: false });
  const user = config.users.find(u => u.id === req.session.userId);
  res.json({ loggedIn: true, displayName: user ? user.displayName : '' });
});

// ---------- photo routes ----------

// List photos for the logged-in user
app.get('/api/photos', requireAuth, (req, res) => {
  const user = config.users.find(u => u.id === req.session.userId);
  const folder = resolveUserFolder(user);

  if (!fs.existsSync(folder)) {
    return res.json({ photos: [] });
  }

  const files = fs.readdirSync(folder).filter(isImageFile);
  const likes = loadLikes();
  const userLikes = likes[req.session.userId] || {};

  const photos = files.map(filename => ({
    filename,
    url: `/api/photo/${encodeURIComponent(filename)}`,
    liked: !!userLikes[filename]
  }));

  res.json({ photos });
});

// Serve a single photo
app.get('/api/photo/:filename', requireAuth, (req, res) => {
  const user = config.users.find(u => u.id === req.session.userId);
  const folder = resolveUserFolder(user);
  const filename = decodeURIComponent(req.params.filename);

  // Prevent path traversal
  const filePath = path.resolve(folder, filename);
  if (!filePath.startsWith(path.resolve(folder))) {
    return res.status(403).send('Forbidden');
  }

  if (!fs.existsSync(filePath) || !isImageFile(filename)) {
    return res.status(404).send('Not found');
  }

  res.sendFile(filePath);
});

// Download a single photo
app.get('/api/download/:filename', requireAuth, (req, res) => {
  const user = config.users.find(u => u.id === req.session.userId);
  const folder = resolveUserFolder(user);
  const filename = decodeURIComponent(req.params.filename);

  const filePath = path.resolve(folder, filename);
  if (!filePath.startsWith(path.resolve(folder))) {
    return res.status(403).send('Forbidden');
  }

  if (!fs.existsSync(filePath)) return res.status(404).send('Not found');

  res.download(filePath, filename);
});

// Download all photos as a ZIP
app.get('/api/download-all', requireAuth, (req, res) => {
  const user = config.users.find(u => u.id === req.session.userId);
  const folder = resolveUserFolder(user);

  if (!fs.existsSync(folder)) {
    return res.status(404).send('No photos found');
  }

  const files = fs.readdirSync(folder).filter(isImageFile);
  if (files.length === 0) return res.status(404).send('No photos found');

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${user.displayName}-photos.zip"`);

  const archive = archiver('zip', { zlib: { level: 6 } });
  archive.on('error', err => { throw err; });
  archive.pipe(res);

  files.forEach(file => {
    archive.file(path.join(folder, file), { name: file });
  });

  archive.finalize();
});

// Download only liked photos as a ZIP
app.get('/api/download-liked', requireAuth, (req, res) => {
  const user = config.users.find(u => u.id === req.session.userId);
  const folder = resolveUserFolder(user);
  const likes = loadLikes();
  const userLikes = likes[req.session.userId] || {};

  const files = fs.existsSync(folder)
    ? fs.readdirSync(folder).filter(f => isImageFile(f) && userLikes[f])
    : [];

  if (files.length === 0) {
    return res.status(404).json({ error: 'No liked photos to download' });
  }

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${user.displayName}-liked-photos.zip"`);

  const archive = archiver('zip', { zlib: { level: 6 } });
  archive.on('error', err => { throw err; });
  archive.pipe(res);

  files.forEach(file => {
    archive.file(path.join(folder, file), { name: file });
  });

  archive.finalize();
});

// Toggle like on a photo
app.post('/api/like/:filename', requireAuth, (req, res) => {
  const filename = decodeURIComponent(req.params.filename);
  const likes = loadLikes();
  if (!likes[req.session.userId]) likes[req.session.userId] = {};

  const current = !!likes[req.session.userId][filename];
  if (current) {
    delete likes[req.session.userId][filename];
  } else {
    likes[req.session.userId][filename] = true;
  }
  saveLikes(likes);
  res.json({ liked: !current });
});

// Download list of all liked photo names as a text file, grouped by folder
app.get('/api/liked-list', requireAuth, (req, res) => {
  const likes = loadLikes();
  const userLikes = likes[req.session.userId] || {};
  const likedNames = Object.keys(userLikes);

  if (likedNames.length === 0) {
    return res.status(404).json({ error: 'No liked photos' });
  }

  // Group by folder path (e.g. "22nd Feb/Cam1")
  const grouped = {};
  for (const name of likedNames) {
    const parts = name.split('/');
    const filename = parts.pop();
    const folder = parts.join('/') || 'Uncategorized';
    if (!grouped[folder]) grouped[folder] = [];
    grouped[folder].push(filename);
  }

  // Build text output
  const lines = [];
  for (const [folder, files] of Object.entries(grouped)) {
    lines.push(`\n=== ${folder} ===`);
    files.forEach((f, i) => lines.push(`  ${i + 1}. ${f}`));
  }
  lines.push(`\nTotal liked: ${likedNames.length}`);

  res.setHeader('Content-Type', 'text/plain');
  res.setHeader('Content-Disposition', 'attachment; filename="liked-photos.txt"');
  res.send(lines.join('\n'));
});

// ---------- azure blob routes ----------

function getContainerClient() {
  const { accountName, containerName } = config.azureBlob || {};
  if (!accountName || !containerName) return null;
  const blobServiceClient = new BlobServiceClient(
    `https://${accountName}.blob.core.windows.net`,
    new AnonymousCredential()
  );
  return blobServiceClient.getContainerClient(containerName);
}

// List folder structure: days → cameras
app.get('/api/azure/folders', requireAuth, async (req, res) => {
  try {
    const containerClient = getContainerClient();
    if (!containerClient) {
      return res.status(500).json({ error: 'Azure Blob not configured' });
    }

    // List top-level "directories" (days)
    const days = [];
    for await (const item of containerClient.listBlobsByHierarchy('/', { prefix: '' })) {
      if (item.kind === 'prefix') {
        const dayName = item.name.replace(/\/$/, '');
        // List cameras under this day
        const cameras = [];
        for await (const cam of containerClient.listBlobsByHierarchy('/', { prefix: item.name })) {
          if (cam.kind === 'prefix') {
            cameras.push(cam.name.replace(/\/$/, '').replace(item.name, ''));
          }
        }
        days.push({ name: dayName, cameras });
      }
    }

    res.json({ days });
  } catch (err) {
    console.error('Azure folder listing error:', err.message);
    res.status(500).json({ error: 'Failed to list Azure folders' });
  }
});

// List photos in a specific day/camera folder
app.get('/api/azure/photos', requireAuth, async (req, res) => {
  try {
    const { day, camera } = req.query;
    if (!day || !camera) {
      return res.status(400).json({ error: 'day and camera query params required' });
    }

    const containerClient = getContainerClient();
    if (!containerClient) {
      return res.status(500).json({ error: 'Azure Blob not configured' });
    }

    const { accountName, containerName } = config.azureBlob;
    const prefix = `${day}/${camera}/`;
    const photos = [];
    const likes = loadLikes();
    const userLikes = likes[req.session.userId] || {};

    for await (const blob of containerClient.listBlobsFlat({ prefix })) {
      const ext = path.extname(blob.name).toLowerCase();
      if (IMAGE_EXTENSIONS.has(ext)) {
        const filename = blob.name.split('/').pop();
        photos.push({
          filename,
          blobName: blob.name,
          url: `https://${accountName}.blob.core.windows.net/${containerName}/${encodeURI(blob.name)}`,
          liked: !!userLikes[blob.name]
        });
      }
    }

    res.json({ photos });
  } catch (err) {
    console.error('Azure photo listing error:', err.message);
    res.status(500).json({ error: 'Failed to list Azure photos' });
  }
});

// Download all photos from a day/camera folder as ZIP (streams from Azure)
app.get('/api/azure/download', requireAuth, async (req, res) => {
  try {
    const { day, camera } = req.query;
    if (!day) {
      return res.status(400).json({ error: 'day query param required' });
    }

    const containerClient = getContainerClient();
    if (!containerClient) {
      return res.status(500).json({ error: 'Azure Blob not configured' });
    }

    // If camera is specified, download that camera folder; otherwise whole day
    const prefix = camera ? `${day}/${camera}/` : `${day}/`;
    const zipName = camera ? `${day}-${camera}.zip` : `${day}.zip`;

    // Collect blob names first to check there are photos
    const blobs = [];
    for await (const blob of containerClient.listBlobsFlat({ prefix })) {
      const ext = path.extname(blob.name).toLowerCase();
      if (IMAGE_EXTENSIONS.has(ext)) {
        blobs.push(blob.name);
      }
    }

    if (blobs.length === 0) {
      return res.status(404).json({ error: 'No photos found' });
    }

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${zipName}"`);

    const archive = archiver('zip', { zlib: { level: 5 } });
    archive.on('error', err => { throw err; });
    archive.pipe(res);

    for (const blobName of blobs) {
      const blobClient = containerClient.getBlobClient(blobName);
      const downloadResponse = await blobClient.download(0);
      // Use path relative to the prefix as the name inside the zip
      const nameInZip = blobName.replace(prefix, '');
      archive.append(downloadResponse.readableStreamBody, { name: nameInZip || blobName.split('/').pop() });
    }

    await archive.finalize();
  } catch (err) {
    console.error('Azure download error:', err.message);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to download photos' });
    }
  }
});

// Download only liked azure photos as ZIP
app.get('/api/azure/download-liked', requireAuth, async (req, res) => {
  try {
    const { day, camera } = req.query;
    if (!day || !camera) {
      return res.status(400).json({ error: 'day and camera query params required' });
    }

    const containerClient = getContainerClient();
    if (!containerClient) {
      return res.status(500).json({ error: 'Azure Blob not configured' });
    }

    const prefix = `${day}/${camera}/`;
    const likes = loadLikes();
    const userLikes = likes[req.session.userId] || {};

    const blobs = [];
    for await (const blob of containerClient.listBlobsFlat({ prefix })) {
      const ext = path.extname(blob.name).toLowerCase();
      if (IMAGE_EXTENSIONS.has(ext) && userLikes[blob.name]) {
        blobs.push(blob.name);
      }
    }

    if (blobs.length === 0) {
      return res.status(404).json({ error: 'No liked photos to download' });
    }

    const zipName = `${day}-${camera}-liked.zip`;
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${zipName}"`);

    const archive = archiver('zip', { zlib: { level: 5 } });
    archive.on('error', err => { throw err; });
    archive.pipe(res);

    for (const blobName of blobs) {
      const blobClient = containerClient.getBlobClient(blobName);
      const downloadResponse = await blobClient.download(0);
      archive.append(downloadResponse.readableStreamBody, { name: blobName.split('/').pop() });
    }

    await archive.finalize();
  } catch (err) {
    console.error('Azure liked download error:', err.message);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to download liked photos' });
    }
  }
});

// ---------- catch-all (serves React build for non-API routes) ----------

const INDEX = path.join(__dirname, 'public', 'index.html');
app.get('*', (req, res) => {
  if (fs.existsSync(INDEX)) {
    res.sendFile(INDEX);
  } else {
    res.status(404).send('Run "npm run build" first to generate the frontend.');
  }
});

// ---------- start ----------

app.listen(PORT, () => {
  console.log(`Photo Gallery running at http://localhost:${PORT}`);
});
