const express = require('express');
const cors = require('cors');
const db = require('./db');

const app = express();
app.use(cors());
app.use(express.json());


function getAvailable(itemId, start, end, cb) {

  db.get('SELECT total FROM items WHERE id = ?', [itemId], (err, row) => {
    if (err) return cb(err);
    if (!row) return cb(null, null); // item not found
    const total = row.total;
    const sql = `
      SELECT SUM(qty) as reserved FROM rentals
      WHERE item_id = ? AND returned = 0
        AND NOT ( "end" <= ? OR start >= ? )
    `;
    db.get(sql, [itemId, start, end], (e, r) => {
      if (e) return cb(e);
      const reserved = r && r.reserved ? r.reserved : 0;
      cb(null, total - reserved);
    });
  });
}

app.get('/items', (req, res) => {
  db.all('SELECT * FROM items ORDER BY id', [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.post('/items', (req, res) => {
  const { name, description, total } = req.body;
  if (!name || !total || total <= 0) return res.status(400).json({ error: 'name and total>0 required' });
  db.run('INSERT INTO items (name, description, total) VALUES (?, ?, ?)', [name, description || null, total], function(err){
    if (err) return res.status(500).json({ error: err.message });
    db.get('SELECT * FROM items WHERE id = ?', [this.lastID], (e,row) => {
      if (e) return res.status(500).json({ error: e.message });
      res.json(row);
    });
  });
});

app.get('/items/:id', (req, res) => {
  const id = req.params.id;
  db.get('SELECT * FROM items WHERE id = ?', [id], (err, item) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!item) return res.status(404).json({ error: 'not found' });
    
    const now = new Date().toISOString();
    getAvailable(id, now, now, (e, avail) => {
      if (e) return res.status(500).json({ error: e.message });
      res.json({ ...item, available_now: avail });
    });
  });
});

app.get('/rentals', (req, res) => {
  const active = req.query.active === '1';
  const sqlBase = 'SELECT r.*, i.name as item_name FROM rentals r JOIN items i ON i.id = r.item_id';
  const sql = active ? sqlBase + ' WHERE returned = 0 ORDER BY start DESC' : sqlBase + ' ORDER BY start DESC';
  db.all(sql, [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.post('/rentals', (req, res) => {
  const { item_id, user, qty, start, end } = req.body;
  if (!item_id || !user || !qty || !start || !end) return res.status(400).json({ error: 'missing fields' });
  const s = new Date(start);
  const e = new Date(end);
  if (isNaN(s) || isNaN(e) || s >= e) return res.status(400).json({ error: 'invalid dates' });


  getAvailable(item_id, start, end, (err, available) => {
    if (err) return res.status(500).json({ error: err.message });
    if (available === null) return res.status(404).json({ error: 'item not found' });
    if (available < qty) return res.status(409).json({ error: 'not enough items available', available });

    db.run('INSERT INTO rentals (item_id, user, qty, start, "end") VALUES (?, ?, ?, ?, ?)', 
      [item_id, user, qty, start, end], function(err2){
      if (err2) return res.status(500).json({ error: err2.message });
      db.get('SELECT r.*, i.name as item_name FROM rentals r JOIN items i ON i.id=r.item_id WHERE r.id = ?', [this.lastID], (e3, row) => {
        if (e3) return res.status(500).json({ error: e3.message });
        res.json(row);
      });
    });
  });
});

app.post('/rentals/:id/return', (req, res) => {
  const id = req.params.id;
  db.run('UPDATE rentals SET returned = 1 WHERE id = ?', [id], function(err){
    if (err) return res.status(500).json({ error: err.message });
    if (this.changes === 0) return res.status(404).json({ error: 'not found' });
    res.json({ id: Number(id), returned: true });
  });
});

app.get('/ping', (req, res) => res.json({ ok: true }));

const PORT = process.env.PORT || 3002;
app.listen(PORT, () => console.log(`Rental server listening on http://localhost:${PORT}`));
