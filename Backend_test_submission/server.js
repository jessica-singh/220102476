// File: Backend_test_submission/server.js
import express from 'express';
import bodyParser from 'body-parser';
import cors from 'cors';
import log from 'logging-middleware/logger.js'; 
import { v4 as uuidv4 } from 'uuid'; 

const app = express();
const PORT = 3001;

const urlDatabase = new Map();
const clickData = new Map();

app.use(cors());
app.use(bodyParser.json());


log('backend', 'info', 'service', `Backend server starting on port ${PORT}`);



// POST /shorturls:
app.post('/shorturls', async (req, res) => {
    await log('backend', 'info', 'controller', 'Received a request to shorten a URL.');

    const { url, validity, shortcode } = req.body;

    
    if (!url) {
        await log('backend', 'warn', 'handler', 'Missing URL in request body.');
        return res.status(400).json({ error: 'URL is required.' });
    }

    
    let finalShortcode = shortcode;
    if (shortcode) {
        if (urlDatabase.has(shortcode)) {
            await log('backend', 'warn', 'handler', `Shortcode '${shortcode}' is already in use.`);
            return res.status(409).json({ error: 'Custom shortcode already exists.' });
        }
    } else {
        finalShortcode = uuidv4().substring(0, 6); // Generate a unique shortcode
        while (urlDatabase.has(finalShortcode)) {
            finalShortcode = uuidv4().substring(0, 6);
        }
    }

    const expiryDate = validity ? new Date(Date.now() + validity * 60000) : new Date(Date.now() + 30 * 60000);
    const shortLink = `http://localhost:${PORT}/${finalShortcode}`;

    urlDatabase.set(finalShortcode, {
        originalUrl: url,
        shortLink: shortLink,
        expiry: expiryDate,
        createdAt: new Date(),
    });
    clickData.set(finalShortcode, []);

    await log('backend', 'info', 'service', `URL shortened successfully: ${url} -> ${shortLink}`);
    res.status(201).json({
        shortLink: shortLink,
        expiry: expiryDate.toISOString(),
    });
});


app.get('/shorturls/:shortcode', async (req, res) => {
    const { shortcode } = req.params;
    await log('backend', 'info', 'controller', `Received a request for statistics on shortcode: ${shortcode}`);

    const urlEntry = urlDatabase.get(shortcode);
    const clicks = clickData.get(shortcode) || [];

    if (!urlEntry) {
        await log('backend', 'warn', 'handler', `Statistics requested for non-existent shortcode: ${shortcode}`);
        return res.status(404).json({ error: 'Shortcode not found.' });
    }

    res.status(200).json({
        shortLink: urlEntry.shortLink,
        creationDate: urlEntry.createdAt,
        expiryDate: urlEntry.expiry,
        totalClicks: clicks.length,
        clickDetails: clicks,
    });
});


app.get('/:shortcode', async (req, res) => {
    const { shortcode } = req.params;
    const urlEntry = urlDatabase.get(shortcode);
    const referrer = req.headers.referer || 'unknown';

    if (!urlEntry) {
        await log('backend', 'warn', 'handler', `Redirect requested for non-existent shortcode: ${shortcode}`);
        return res.status(404).json({ error: 'Shortcode not found.' });
    }

    if (urlEntry.expiry && new Date() > urlEntry.expiry) {
        await log('backend', 'error', 'handler', `Redirect failed: Shortcode '${shortcode}' has expired.`);
        return res.status(410).json({ error: 'Shortcode has expired.' });
    }

    
    const clicks = clickData.get(shortcode);
    clicks.push({
        timestamp: new Date().toISOString(),
        source: referrer,
        
    });
    clickData.set(shortcode, clicks);

    await log('backend', 'info', 'route', `Redirecting from '${shortcode}' to '${urlEntry.originalUrl}'`);
    res.redirect(urlEntry.originalUrl);
});

app.listen(PORT, () => {
    console.log(`Backend server running on http://localhost:${PORT}`);
});