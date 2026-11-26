const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.disable('x-powered-by');

app.use(express.json({ limit: '1mb' }));

app.use(express.static(path.join(__dirname, 'public'), {
    dotfiles: 'deny'
}));

app.get('/api/status', (req, res) => {
    res.json({
        application: 'DTF Wrangler',
        version: '0.1.0',
        status: 'online'
    });
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.use((req, res) => {
    res.status(404).send('Page not found');
});

app.listen(PORT, () => {
    console.log('DTF Wrangler v0.1.0 is online');
});
