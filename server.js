const express = require('express');
const mysql = require('mysql2');
const bcrypt = require('bcryptjs');
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path'); // Added for file path handling

const app = express();
app.use(cors());
app.use(bodyParser.json());

// --- SERVE FRONTEND FILES ---
// This tells Express to serve your index.html and CSS from the current folder
app.use(express.static(__dirname));

// This sends your index.html file when you visit http://localhost:3000
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});


// --- DATABASE CONNECTION ---
// This section now pulls the info from Render's Environment Variables
const db = mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: 3306
});

db.connect(err => {
    if (err) {
        console.error('Database connection failed: ' + err.stack);
        return;
    }
    console.log('Connected to Cloud MySQL Database.');
});

// ... (keep your API routes as they are) ...

// --- START SERVER ---
// IMPORTANT: Render uses a dynamic port. We must use process.env.PORT
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});

// --- PORT ---
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));

// --- API ROUTES ---

// 1. Register Personnel (With Hashing)
app.post('/api/register', async (req, res) => {
    const { username, password, role } = req.body;
    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        const sql = `INSERT INTO users (username, password, role) VALUES (?, ?, ?)`;
        db.query(sql, [username, hashedPassword, role], (err, result) => {
            if (err) return res.status(400).json({ error: "Username already exists." });
            res.json({ message: "Registration successful!" });
        });
    } catch (error) {
        res.status(500).json({ error: "Server error" });
    }
});

// 2. Login (With Hash Comparison)
app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    const sql = `SELECT * FROM users WHERE username = ?`;

    db.query(sql, [username], async (err, results) => {
        if (err || results.length === 0) return res.status(400).json({ error: "User not found" });

        const user = results[0];
        const isMatch = await bcrypt.compare(password, user.password);

        if (isMatch) {
            db.query(`INSERT INTO logs (username, role) VALUES (?, ?)`, [user.username, user.role]);
            res.json({ username: user.username, role: user.role });
        } else {
            res.status(401).json({ error: "Invalid credentials" });
        }
    });
});

// 3. Get Documents
app.get('/api/docs', (req, res) => {
    const { user, role } = req.query;
    let sql = `SELECT * FROM docs`;
    let params = [];

    if (role !== 'Admin') {
        sql += ` WHERE owner = ?`;
        params.push(user);
    }

    db.query(sql, params, (err, rows) => {
        if (err) return res.status(500).json(err);
        res.json(rows);
    });
});

// 4. Add Document
app.post('/api/docs', (req, res) => {
    const { id, title, owner, status } = req.body;
    const sql = `INSERT INTO docs (id, title, owner, status) VALUES (?, ?, ?, ?)`;
    db.query(sql, [id, title, owner, status], (err) => {
        if (err) return res.status(500).json(err);
        res.json({ message: "Document tracked" });
    });
});

// 5. Update Status (FIXED FOR APPROVE/REJECT BUTTONS)
app.patch('/api/docs/:id', (req, res) => {
    const { id } = req.params;
    const { status } = req.body; // Now receives the exact status from the button
    
    db.query(`UPDATE docs SET status = ? WHERE id = ?`, [status, id], (err) => {
        if (err) return res.status(500).json(err);
        res.json({ message: "Status updated successfully" });
    });
});

// 6. Get Audit Logs (Admin only)
app.get('/api/logs', (req, res) => {
    db.query(`SELECT * FROM logs ORDER BY id DESC LIMIT 50`, (err, rows) => {
        if (err) return res.status(500).json(err);
        res.json(rows);
    });
});

app.listen(3000, () => console.log('Server running on http://localhost:3000'));
