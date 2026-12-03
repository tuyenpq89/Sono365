const express = require('express');
const cors = require('cors');
const { google } = require('googleapis');
require('dotenv').config();

const app = express();

// CORS for GitHub Pages
app.use(cors({
  origin: ['https://tuyenpq89.github.io', 'http://localhost:3000', 'http://localhost:5173'],
  credentials: true
}));

app.use(express.json());

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
const GOOGLE_REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI || 'https://sono365-backend.vercel.app/api/google-drive/auth-callback';

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'SoNo365 Backend is running' });
});

// Google OAuth Token Exchange
app.post('/api/google-drive/auth-token', async (req, res) => {
  try {
    const { code } = req.body;

    if (!code) {
      return res.status(400).json({ error: 'Authorization code is required' });
    }

    const oauth2Client = new google.auth.OAuth2(
      GOOGLE_CLIENT_ID,
      GOOGLE_CLIENT_SECRET,
      GOOGLE_REDIRECT_URI
    );

    const { tokens } = await oauth2Client.getToken(code);

    res.json({
      success: true,
      tokens,
      message: 'Token exchange successful'
    });
  } catch (error) {
    console.error('Token exchange error:', error);
    res.status(400).json({
      error: 'Token exchange failed',
      message: error.message
    });
  }
});

// Google Drive File Upload
app.post('/api/google-drive/upload', async (req, res) => {
  try {
    const { accessToken, fileName, fileContent, mimeType, folderId } = req.body;

    if (!accessToken) {
      return res.status(401).json({ error: 'Access token is required' });
    }

    const oauth2Client = new google.auth.OAuth2(
      GOOGLE_CLIENT_ID,
      GOOGLE_CLIENT_SECRET,
      GOOGLE_REDIRECT_URI
    );

    oauth2Client.setCredentials({ access_token: accessToken });

    const drive = google.drive({ version: 'v3', auth: oauth2Client });

    const fileMetadata = {
      name: fileName,
      parents: folderId ? [folderId] : []
    };

    const media = {
      mimeType: mimeType,
      body: fileContent
    };

    const file = await drive.files.create({
      resource: fileMetadata,
      media: media,
      fields: 'id, name, webViewLink'
    });

    res.json({
      success: true,
      fileId: file.data.id,
      fileName: file.data.name,
      webViewLink: file.data.webViewLink
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({
      error: 'File upload failed',
      message: error.message
    });
  }
});

// Google Drive Create Folder
app.post('/api/google-drive/create-folder', async (req, res) => {
  try {
    const { accessToken, folderName, parentFolderId } = req.body;

    if (!accessToken) {
      return res.status(401).json({ error: 'Access token is required' });
    }

    const oauth2Client = new google.auth.OAuth2(
      GOOGLE_CLIENT_ID,
      GOOGLE_CLIENT_SECRET,
      GOOGLE_REDIRECT_URI
    );

    oauth2Client.setCredentials({ access_token: accessToken });

    const drive = google.drive({ version: 'v3', auth: oauth2Client });

    const fileMetadata = {
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
      parents: parentFolderId ? [parentFolderId] : []
    };

    const folder = await drive.files.create({
      resource: fileMetadata,
      fields: 'id, name'
    });

    res.json({
      success: true,
      folderId: folder.data.id,
      folderName: folder.data.name
    });
  } catch (error) {
    console.error('Create folder error:', error);
    res.status(500).json({
      error: 'Folder creation failed',
      message: error.message
    });
  }
});

// Start server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`✅ SoNo365 Backend running on port ${PORT}`);
  console.log(`📍 Google Client ID configured: ${GOOGLE_CLIENT_ID ? '✓' : '✗'}`);
});

module.exports = app;
// Root directory configuration applied
// Deploy with Root Directory configuration
