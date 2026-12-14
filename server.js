import express from "express";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

import db from "./database.js";

import bcrypt from "bcryptjs";
import session from "express-session";


/* ========================================
   SERVER CONFIGURATION
======================================== */

dotenv.config();

const app = express();

const PORT = process.env.PORT || 3000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);


/* ========================================
   MIDDLEWARE
======================================== */

app.use(express.json());

/* ========================================
   USER SESSIONS
======================================== */

if (!process.env.SESSION_SECRET) {
    throw new Error("SESSION_SECRET mangler i .env");
}

app.use(session({
    name: "eventa.sid",
    secret: process.env.SESSION_SECRET,

    resave: false,
    saveUninitialized: false,

    cookie: {
        httpOnly: true,
        secure: false,
        sameSite: "lax",
        maxAge: 1000 * 60 * 60 * 24 * 7
    }
}));

app.use(express.urlencoded({
    extended: true
}));

app.use(express.static(
    path.join(__dirname, "public")
));


/* ========================================
   EVENT DATABASE QUERY
======================================== */

const eventQuery = `

    SELECT
        events.*,

        (
            SELECT COUNT(*)
            FROM registrations
            WHERE registrations.event_id = events.id
        ) AS participant_count

    FROM events

`;


/* ========================================
   EVENT STATUS
======================================== */

function formatEvent(event) {

    const now = Date.now();

    const eventDate = new Date(
        event.event_date
    ).getTime();

    const deadline = new Date(
        event.registration_deadline
    ).getTime();

    const availableSpots = Math.max(
        0,
        event.max_participants - event.participant_count
    );

    const isPast = eventDate <= now;

    const registrationOpen =
        !isPast &&
        deadline > now &&
        availableSpots > 0;


    return {

        ...event,

        available_spots: availableSpots,
        is_past: isPast,
        registration_open: registrationOpen

    };

}


/* ========================================
   API / GET EVENTS
======================================== */

app.get("/api/events", (req, res) => {

    const status = req.query.status || "upcoming";

    if (!["upcoming", "past", "all"].includes(status)) {

        return res.status(400).json({
            message: "Ugyldig eventstatus."
        });

    }

    let query = eventQuery;


    if (status === "upcoming") {

        query += `
            WHERE julianday(events.event_date)
                > julianday('now')
        `;

    }


    if (status === "past") {

        query += `
            WHERE julianday(events.event_date)
                <= julianday('now')
        `;

    }


    query += `
        ORDER BY julianday(events.event_date)
        ${status === "past" ? "DESC" : "ASC"}
    `;


    const events = db.prepare(query).all();

    res.json(events.map(formatEvent));

});


/* ========================================
   API / GET SINGLE EVENT
======================================== */

app.get("/api/events/:id", (req, res) => {

    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id < 1) {

        return res.status(400).json({
            message: "Ugyldigt event-ID."
        });

    }


    const event = db.prepare(`

        ${eventQuery}

        WHERE events.id = ?

    `).get(id);


    if (!event) {

        return res.status(404).json({
            message: "Eventet blev ikke fundet."
        });

    }


    res.json(formatEvent(event));

});

/* ========================================
   AUTHENTICATION MIDDLEWARE
======================================== */

function requireUser(req, res, next) {

    if (!req.session.userId) {
        return res.status(401).json({
            message: "Du skal være logget ind."
        });
    }

    const user = db.prepare(`
        SELECT id, name, email, role
        FROM users
        WHERE id = ?
    `).get(req.session.userId);

    if (!user) {
        return res.status(401).json({
            message: "Brugeren findes ikke."
        });
    }

    req.user = user;

    next();
}


function requireMember(req, res, next) {

    requireUser(req, res, () => {

        if (req.user.role !== "user") {
            return res.status(403).json({
                message: "Denne funktion er for registrerede brugere."
            });
        }

        next();

    });

}


/* ========================================
   CREATE SESSION
======================================== */

function createUserSession(req, user) {

    return new Promise((resolve, reject) => {

        req.session.regenerate(error => {

            if (error) {
                return reject(error);
            }

            req.session.userId = user.id;
            req.session.previousLogin = user.last_login;

            req.session.save(error => {

                if (error) {
                    return reject(error);
                }

                db.prepare(`
                    UPDATE users
                    SET last_login = ?
                    WHERE id = ?
                `).run(new Date().toISOString(), user.id);

                resolve();

            });

        });

    });

}


/* ========================================
   REGISTER USER
======================================== */

app.post("/api/auth/register", async (req, res, next) => {

    try {

        const name = String(req.body.name || "").trim();
        const email = String(req.body.email || "")
            .trim()
            .toLowerCase();

        const password = req.body.password;

        if (
            name.length < 2 ||
            name.length > 100 ||
            email.length > 254 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ) {
            return res.status(400).json({
                message: "Indtast et gyldigt navn og en gyldig e-mail."
            });
        }

        if (
            typeof password !== "string" ||
            password.length < 8 ||
            Buffer.byteLength(password, "utf8") > 72
        ) {
            return res.status(400).json({
                message: "Adgangskoden skal være mindst 8 tegn og højst 72 bytes."
            });
        }

        const existingUser = db.prepare(`
            SELECT id FROM users WHERE email = ?
        `).get(email);

        if (existingUser) {
            return res.status(409).json({
                message: "E-mailen er allerede registreret."
            });
        }

        const passwordHash = await bcrypt.hash(password, 12);

        let result;

        try {

            result = db.prepare(`
                INSERT INTO users (
                    name,
                    email,
                    password_hash,
                    role
                )
                VALUES (?, ?, ?, 'user')
            `).run(name, email, passwordHash);

        } catch (error) {

            if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
                return res.status(409).json({
                    message: "E-mailen er allerede registreret."
                });
            }

            throw error;
        }

        const user = {
            id: Number(result.lastInsertRowid),
            name,
            email,
            role: "user"
        };

        await createUserSession(req, user);

        res.status(201).json({ user });

    } catch (error) {
        next(error);
    }

});


/* ========================================
   LOGIN
======================================== */

app.post("/api/auth/login", async (req, res, next) => {

    try {

        const email = String(req.body.email || "")
            .trim()
            .toLowerCase();

        const password = req.body.password;

        if (
            typeof password !== "string" ||
            Buffer.byteLength(password, "utf8") > 72
        ) {
            return res.status(400).json({
                message: "Ugyldige loginoplysninger."
            });
        }

        const user = db.prepare(`
            SELECT *
            FROM users
            WHERE email = ?
        `).get(email);

        if (
            !user ||
            !(await bcrypt.compare(password, user.password_hash))
        ) {
            return res.status(401).json({
                message: "Forkert e-mail eller adgangskode."
            });
        }

        await createUserSession(req, user);

        res.json({
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role
            }
        });

    } catch (error) {
        next(error);
    }

});


/* ========================================
   CURRENT USER
======================================== */

app.get("/api/auth/me", (req, res) => {

    if (!req.session.userId) {
        return res.json({ user: null });
    }

    const user = db.prepare(`
        SELECT id, name, email, role
        FROM users
        WHERE id = ?
    `).get(req.session.userId);

    res.json({
        user: user || null
    });

});


/* ========================================
   LOGOUT
======================================== */

app.post("/api/auth/logout", (req, res, next) => {

    req.session.destroy(error => {

        if (error) {
            return next(error);
        }

        res.clearCookie("eventa.sid");

        res.json({
            message: "Du er nu logget ud."
        });

    });

});


/* ========================================
   UPDATE PROFILE
======================================== */

app.patch("/api/auth/profile", requireUser, (req, res) => {

    const name = String(req.body.name || "").trim();

    if (name.length < 2 || name.length > 100) {
        return res.status(400).json({
            message: "Indtast et gyldigt navn."
        });
    }

    db.prepare(`
        UPDATE users
        SET name = ?
        WHERE id = ?
    `).run(name, req.user.id);

    res.json({
        user: {
            ...req.user,
            name
        }
    });

});


/* ========================================
   GET FAVORITES
======================================== */

app.get("/api/favorites", requireMember, (req, res) => {

    const events = db.prepare(`

        ${eventQuery}

        INNER JOIN favorites
            ON favorites.event_id = events.id

        WHERE favorites.user_id = ?

        ORDER BY favorites.created_at DESC

    `).all(req.user.id);

    res.json(events.map(formatEvent));

});


/* ========================================
   ADD FAVORITE
======================================== */

app.post("/api/favorites/:id", requireMember, (req, res) => {

    const eventId = Number(req.params.id);

    const event = db.prepare(`
        SELECT id FROM events WHERE id = ?
    `).get(eventId);

    if (!event) {
        return res.status(404).json({
            message: "Eventet findes ikke."
        });
    }

    db.prepare(`
        INSERT OR IGNORE INTO favorites (
            user_id,
            event_id
        )
        VALUES (?, ?)
    `).run(req.user.id, eventId);

    res.json({ favorite: true });

});


/* ========================================
   REMOVE FAVORITE
======================================== */

app.delete("/api/favorites/:id", requireMember, (req, res) => {

    db.prepare(`
        DELETE FROM favorites
        WHERE user_id = ?
        AND event_id = ?
    `).run(req.user.id, Number(req.params.id));

    res.json({ favorite: false });

});


/* ========================================
   GET USER REGISTRATIONS
======================================== */

app.get("/api/registrations", requireMember, (req, res) => {

    const events = db.prepare(`

        ${eventQuery}

        INNER JOIN registrations
            ON registrations.event_id = events.id

        WHERE registrations.user_id = ?

        ORDER BY julianday(events.event_date) ASC

    `).all(req.user.id);

    res.json(events.map(formatEvent));

});


/* ========================================
   CREATE REGISTRATION
======================================== */

const registerForEvent = db.transaction((userId, eventId) => {

    const event = db.prepare(`

        ${eventQuery}

        WHERE events.id = ?

    `).get(eventId);

    if (!event) {
        return {
            status: 404,
            message: "Eventet findes ikke."
        };
    }

    const existingRegistration = db.prepare(`
        SELECT id FROM registrations
        WHERE user_id = ? AND event_id = ?
    `).get(userId, eventId);

    if (existingRegistration) {
        return {
            status: 409,
            message: "Du er allerede tilmeldt eventet."
        };
    }

    const formattedEvent = formatEvent(event);

    if (!formattedEvent.registration_open) {
        return {
            status: 409,
            message: "Eventet er udsolgt eller tilmeldingen er lukket."
        };
    }

    db.prepare(`
        INSERT INTO registrations (
            user_id,
            event_id
        )
        VALUES (?, ?)
    `).run(userId, eventId);

    return {
        status: 201,
        message: "Du er nu tilmeldt eventet."
    };

});


app.post(
    "/api/registrations/:id",
    requireMember,
    (req, res) => {

        const eventId = Number(req.params.id);

        if (!Number.isSafeInteger(eventId) || eventId < 1) {
            return res.status(400).json({
                message: "Ugyldigt event."
            });
        }

        const result = registerForEvent.immediate(
            req.user.id,
            eventId
        );

        res.status(result.status).json({
            message: result.message
        });

    }
);


/* ========================================
   CANCEL REGISTRATION
======================================== */

app.delete(
    "/api/registrations/:id",
    requireMember,
    (req, res) => {

        const result = db.prepare(`
            DELETE FROM registrations
            WHERE user_id = ?
            AND event_id = ?
        `).run(req.user.id, Number(req.params.id));

        if (result.changes === 0) {
            return res.status(404).json({
                message: "Tilmeldingen blev ikke fundet."
            });
        }

        res.json({
            message: "Du er nu afmeldt eventet."
        });

    }
);


/* ========================================
   API / ERROR HANDLING
======================================== */

app.use("/api", (req, res) => {

    res.status(404).json({
        message: "API-endpoint blev ikke fundet."
    });

});


app.use((error, req, res, next) => {

    console.error(error);

    res.status(500).json({
        message: "Der opstod en fejl på serveren."
    });

});


/* ========================================
   START SERVER
======================================== */

app.listen(PORT, () => {

    console.log(
        `Eventa is running on http://localhost:${PORT}`
    );

});