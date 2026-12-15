import express from "express";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import db, { seedAdmin } from "./database.js";
import bcrypt from "bcryptjs";
import session from "express-session";


/* ========================================
   SERVER CONFIGURATION
======================================== */

dotenv.config();

seedAdmin();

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
   CREATE USER SESSION
======================================== */

function createUserSession(req, user) {

    return new Promise((resolve, reject) => {

        const previousLogin = user.last_login || null;

        const loginTime = new Date().toISOString();

        req.session.regenerate(error => {

            if (error) {
                return reject(error);
            }

            req.session.userId = user.id;

            req.session.previousLogin = previousLogin;

            req.session.loginTime = loginTime;

            req.session.save(error => {

                if (error) {
                    return reject(error);
                }

                try {

                    db.prepare(`

                        UPDATE users

                        SET last_login = ?

                        WHERE id = ?

                    `).run(loginTime, user.id);

                    resolve();

                } catch (error) {

                    reject(error);

                }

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

        const eventId = Number(req.params.id);

        if (!Number.isSafeInteger(eventId) || eventId < 1) {
            return res.status(400).json({
                message: "Ugyldigt event."
            });
        }

        const result = db.prepare(`
            DELETE FROM registrations
            WHERE user_id = ?
            AND event_id = ?
        `).run(req.user.id, eventId);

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
   ADMIN AUTHORIZATION
======================================== */

function requireAdmin(req, res, next) {

    requireUser(req, res, () => {

        if (req.user.role !== "admin") {

            return res.status(403).json({
                message: "Du har ikke administratoradgang."
            });

        }

        next();

    });

}


/* ========================================
   ADMIN / NOTIFICATION HELPER
======================================== */

function createNotification({
    userId = null,
    eventId = null,
    type,
    title,
    message
}) {

    db.prepare(`
        INSERT INTO notifications (
            user_id,
            event_id,
            type,
            title,
            message,
            created_at
        )
        VALUES (?, ?, ?, ?, ?, ?)
    `).run(
        userId,
        eventId,
        type,
        title,
        message,
        new Date().toISOString()
    );

}


/* ========================================
   ADMIN / DASHBOARD
======================================== */

app.get("/api/admin/dashboard", requireAdmin, (req, res) => {

    const events = db.prepare(`
        SELECT COUNT(*) AS count
        FROM events
    `).get().count;

    const users = db.prepare(`
        SELECT COUNT(*) AS count
        FROM users
        WHERE role = 'user'
    `).get().count;

    const registrations = db.prepare(`
        SELECT COUNT(*) AS count
        FROM registrations
    `).get().count;

    const upcomingEvents = db.prepare(`
        ${eventQuery}

        WHERE julianday(events.event_date)
            > julianday('now')
    `).all();

    const availableSpots = upcomingEvents.reduce(
        (total, event) => {

            const formatted = formatEvent(event);

            return total + (
                formatted.registration_open
                    ? formatted.available_spots
                    : 0
            );

        },
        0
    );

    res.json({
        events,
        users,
        registrations,
        availableSpots
    });

});


/* ========================================
   ADMIN / GET EVENTS
======================================== */

app.get("/api/admin/events", requireAdmin, (req, res) => {

    const events = db.prepare(`
        ${eventQuery}
        ORDER BY events.id DESC
    `).all();

    res.json(events.map(formatEvent));

});


/* ========================================
   ADMIN / VALIDATE EVENT
======================================== */

function validateAdminEvent(body) {

    const data = body || {};

    const event = {

        title: String(data.title || "").trim(),

        description: String(data.description || "").trim(),

        category: String(data.category || "").trim(),

        location: String(data.location || "").trim(),

        city: String(data.city || "").trim(),

        event_date: String(data.event_date || ""),

        registration_deadline:
            String(data.registration_deadline || ""),

        max_participants: Number(data.max_participants),

        price: Number(data.price),

        price_from:
            data.price_from === true ||
            data.price_from === 1 ||
            data.price_from === "1"
                ? 1
                : 0,

        image: String(data.image || "").trim()

    };

    const categories = [
        "Musik",
        "Comedy",
        "Foredrag",
        "Udstillinger"
    ];

    if (
        !event.title ||
        !event.description ||
        !event.location ||
        !event.city
    ) {
        return {
            error: "Udfyld alle påkrævede felter."
        };
    }

    if (
        event.title.length > 150 ||
        event.description.length > 10000 ||
        event.location.length > 200 ||
        event.city.length > 100
    ) {
        return {
            error: "Et eller flere tekstfelter er for lange."
        };
    }

    if (!categories.includes(event.category)) {
        return {
            error: "Vælg en gyldig kategori."
        };
    }

    const eventDate = new Date(event.event_date);

    const deadline = new Date(
        event.registration_deadline
    );

    if (
        !Number.isFinite(eventDate.getTime()) ||
        !Number.isFinite(deadline.getTime())
    ) {
        return {
            error: "Indtast gyldige datoer."
        };
    }

    if (deadline.getTime() >= eventDate.getTime()) {

        return {
            error: "Tilmeldingsfristen skal være før eventstart."
        };

    }

    if (
        !Number.isSafeInteger(event.max_participants) ||
        event.max_participants < 1
    ) {
        return {
            error: "Deltagerantal skal være mindst 1."
        };
    }

    if (
        !Number.isSafeInteger(event.price) ||
        event.price < 0
    ) {
        return {
            error: "Prisen skal være et positivt heltal eller 0."
        };
    }

    if (
        event.image &&
        !/^[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp)$/i.test(event.image)
    ) {
        return {
            error: "Ugyldigt billednavn."
        };
    }

    if (
        event.image &&
        !fs.existsSync(
            path.join(
                __dirname,
                "public",
                "assets",
                "images",
                event.image
            )
        )
    ) {
        return {
            error: "Det valgte billede findes ikke."
        };
    }

    event.event_date = eventDate.toISOString();

    event.registration_deadline = deadline.toISOString();

    return { event };

}


/* ========================================
   ADMIN / UPLOAD IMAGE
======================================== */

app.post(
    "/api/admin/upload",
    requireAdmin,

    express.raw({
        type: [
            "image/png",
            "image/jpeg",
            "image/webp"
        ],
        limit: "5mb"
    }),

    (req, res) => {

        const file = req.body;

        if (!Buffer.isBuffer(file) || !file.length) {

            return res.status(400).json({
                message: "Vælg et gyldigt billede."
            });

        }

        const contentType = req.get("Content-Type");

        let extension = null;

        if (
            contentType === "image/png" &&
            file.subarray(0, 8).equals(
                Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
            )
        ) {
            extension = "png";
        }

        if (
            contentType === "image/jpeg" &&
            file[0] === 255 &&
            file[1] === 216 &&
            file[2] === 255
        ) {
            extension = "jpg";
        }

        if (
            contentType === "image/webp" &&
            file.toString("ascii", 0, 4) === "RIFF" &&
            file.toString("ascii", 8, 12) === "WEBP"
        ) {
            extension = "webp";
        }

        if (!extension) {

            return res.status(400).json({
                message: "Billedet skal være PNG, JPG eller WebP."
            });

        }

        const filename = `${randomUUID()}.${extension}`;

        const directory = path.join(
            __dirname,
            "public",
            "assets",
            "images"
        );

        fs.mkdirSync(directory, {
            recursive: true
        });

        fs.writeFileSync(
            path.join(directory, filename),
            file
        );

        res.status(201).json({
            image: filename
        });

    }
);


/* ========================================
   ADMIN / CREATE EVENT
======================================== */

const createAdminEvent = db.transaction(event => {

    const result = db.prepare(`

        INSERT INTO events (
            title,
            description,
            category,
            location,
            city,
            event_date,
            registration_deadline,
            max_participants,
            price,
            price_from,
            image
        )

        VALUES (
            @title,
            @description,
            @category,
            @location,
            @city,
            @event_date,
            @registration_deadline,
            @max_participants,
            @price,
            @price_from,
            @image
        )

    `).run(event);

    const eventId = Number(result.lastInsertRowid);


    /* Notify all registered users */

    createNotification({

        eventId,

        type: "event_created",

        title: "Nyt event",

        message: `${event.title} er nu tilgængeligt på Eventa.`

    });

    return eventId;

});


app.post("/api/admin/events", requireAdmin, (req, res) => {

    const result = validateAdminEvent(req.body);

    if (result.error) {
        return res.status(400).json({
            message: result.error
        });
    }

    const eventId = createAdminEvent.immediate(
        result.event
    );

    res.status(201).json({
        id: eventId,
        message: "Eventet er oprettet."
    });

});


/* ========================================
   ADMIN / UPDATE EVENT
======================================== */

const updateAdminEvent = db.transaction((eventId, event) => {

    const existingEvent = db.prepare(`
        ${eventQuery}
        WHERE events.id = ?
    `).get(eventId);

    if (!existingEvent) {
        return {
            status: 404,
            message: "Eventet findes ikke."
        };
    }

    if (
        event.max_participants <
        existingEvent.participant_count
    ) {
        return {
            status: 409,
            message: "Deltagerantal kan ikke være lavere end antallet af tilmeldte."
        };
    }


    /* Check whether event information has changed */

    const hasChanges = Object.keys(event).some(key => {

        return (existingEvent[key] ?? "") !== event[key];

    });

    if (!hasChanges) {

        return {
            status: 200,
            message: "Der er ingen ændringer at gemme."
        };

    }


    /* Update event */

    db.prepare(`

        UPDATE events

        SET
            title = @title,
            description = @description,
            category = @category,
            location = @location,
            city = @city,
            event_date = @event_date,
            registration_deadline = @registration_deadline,
            max_participants = @max_participants,
            price = @price,
            price_from = @price_from,
            image = @image,
            updated_at = @updated_at

        WHERE id = @id

    `).run({

        ...event,

        id: eventId,

        updated_at: new Date().toISOString()

    });


    /* Notify all registered users */

    createNotification({

        eventId,

        type: "event_updated",

        title: "Event opdateret",

        message: `Der er foretaget ændringer i ${event.title}. Se eventet for de opdaterede oplysninger.`

    });

    return {
        status: 200,
        message: "Eventet er opdateret."
    };

});


app.put(
    "/api/admin/events/:id",
    requireAdmin,
    (req, res) => {

        const eventId = Number(req.params.id);

        if (!Number.isSafeInteger(eventId) || eventId < 1) {

            return res.status(400).json({
                message: "Ugyldigt event."
            });

        }

        const result = validateAdminEvent(req.body);

        if (result.error) {
            return res.status(400).json({
                message: result.error
            });
        }

        const updated = updateAdminEvent.immediate(
            eventId,
            result.event
        );

        res.status(updated.status).json({
            message: updated.message
        });

    }
);


/* ========================================
   ADMIN / DELETE EVENT
======================================== */

const deleteAdminEvent = db.transaction(eventId => {

    const event = db.prepare(`
        SELECT id, title
        FROM events
        WHERE id = ?
    `).get(eventId);

    if (!event) {
        return false;
    }


    /* Notify all registered users before deletion */

    createNotification({

        eventId,

        type: "event_deleted",

        title: "Event slettet",

        message: `${event.title} er blevet slettet fra Eventa. Eventuelle tilmeldinger er annulleret.`

    });


    /* Delete event */

    db.prepare(`
        DELETE FROM events
        WHERE id = ?
    `).run(eventId);

    return true;

});


app.delete(
    "/api/admin/events/:id",
    requireAdmin,
    (req, res) => {

        const eventId = Number(req.params.id);

        if (!Number.isSafeInteger(eventId) || eventId < 1) {

            return res.status(400).json({
                message: "Ugyldigt event."
            });

        }

        const deleted = deleteAdminEvent.immediate(
            eventId
        );

        if (!deleted) {

            return res.status(404).json({
                message: "Eventet findes ikke."
            });

        }

        res.json({
            message: "Eventet er slettet."
        });

    }
);


/* ========================================
   ADMIN / GET USERS
======================================== */

app.get("/api/admin/users", requireAdmin, (req, res) => {

    const users = db.prepare(`

        SELECT
            users.id,
            users.name,
            users.email,
            users.role,
            users.created_at,

            (
                SELECT COUNT(*)
                FROM registrations
                WHERE registrations.user_id = users.id
            ) AS registration_count

        FROM users

        WHERE users.role = 'user'

        ORDER BY users.name ASC

    `).all();

    res.json(users);

});


/* ========================================
   ADMIN / GET USER DETAILS
======================================== */

app.get(
    "/api/admin/users/:id",
    requireAdmin,
    (req, res) => {

        const userId = Number(req.params.id);

        if (!Number.isSafeInteger(userId) || userId < 1) {

            return res.status(400).json({
                message: "Ugyldig bruger."
            });

        }

        const user = db.prepare(`

            SELECT
                id,
                name,
                email,
                role,
                created_at,
                last_login

            FROM users

            WHERE id = ?
            AND role = 'user'

        `).get(userId);

        if (!user) {

            return res.status(404).json({
                message: "Brugeren findes ikke."
            });

        }

        const registrations = db.prepare(`

            SELECT
                events.*,

                registrations.id AS registration_id,

                registrations.created_at AS registered_at

            FROM registrations

            INNER JOIN events
                ON events.id = registrations.event_id

            WHERE registrations.user_id = ?

            ORDER BY julianday(events.event_date) ASC

        `).all(userId);

        res.json({
            user,
            registrations
        });

    }
);


/* ========================================
   ADMIN / DELETE USER REGISTRATION
======================================== */

const deleteAdminRegistration = db.transaction(registrationId => {

    const registration = db.prepare(`

        SELECT
            registrations.id,
            registrations.user_id,
            registrations.event_id,
            events.title

        FROM registrations

        INNER JOIN events
            ON events.id = registrations.event_id

        WHERE registrations.id = ?

    `).get(registrationId);

    if (!registration) {
        return false;
    }


    /* Delete registration */

    db.prepare(`

        DELETE FROM registrations
        WHERE id = ?

    `).run(registrationId);


    /* Notify affected user only */

    createNotification({

        userId: registration.user_id,

        eventId: registration.event_id,

        type: "registration_deleted",

        title: "Tilmelding annulleret",

        message: `Din tilmelding til ${registration.title} er blevet fjernet af en administrator.`

    });

    return true;

});


app.delete(
    "/api/admin/registrations/:id",
    requireAdmin,
    (req, res) => {

        const registrationId = Number(req.params.id);

        if (
            !Number.isSafeInteger(registrationId) ||
            registrationId < 1
        ) {

            return res.status(400).json({
                message: "Ugyldig tilmelding."
            });

        }

        const deleted = deleteAdminRegistration.immediate(
            registrationId
        );

        if (!deleted) {

            return res.status(404).json({
                message: "Tilmeldingen findes ikke."
            });

        }

        res.json({
            message: "Tilmeldingen er slettet."
        });

    }
);


/* ========================================
   NOTIFICATIONS / VISIBILITY
======================================== */

const notificationVisibility = `

    (
        n.user_id = @userId

        OR

        (
            n.user_id IS NULL

            AND n.type IN (
                'event_created',
                'event_updated',
                'event_deleted'
            )

            AND julianday(n.created_at) >= (
                SELECT julianday(created_at)
                FROM users
                WHERE id = @userId
            )
        )
    )

`;


/* ========================================
   GET USER NOTIFICATIONS
======================================== */

app.get(
    "/api/notifications",
    requireMember,
    (req, res) => {

        const userId = req.user.id;

        const previousLogin =
            req.session.previousLogin || null;

        const notifications = db.prepare(`

            SELECT

                n.*,

                CASE
                    WHEN nr.notification_id IS NULL
                    THEN 0
                    ELSE 1
                END AS is_read,

                CASE
                    WHEN e.id IS NOT NULL
                    AND n.type != 'event_deleted'
                    THEN 1
                    ELSE 0
                END AS event_exists,

                CASE
                    WHEN @previousLogin IS NULL
                    THEN 1

                    WHEN julianday(n.created_at)
                        > julianday(@previousLogin)
                    THEN 1

                    ELSE 0
                END AS since_last_login

            FROM notifications n

            LEFT JOIN notification_reads nr

                ON nr.notification_id = n.id

                AND nr.user_id = @userId

            LEFT JOIN events e

                ON e.id = n.event_id

            WHERE ${notificationVisibility}

            ORDER BY
                julianday(n.created_at) DESC,
                n.id DESC

        `).all({

            userId,

            previousLogin

        });

        const unreadCount = notifications.filter(

            notification => !notification.is_read

        ).length;

        const newSinceLoginCount = notifications.filter(

            notification => notification.since_last_login

        ).length;

        res.json({

            notifications,

            unread_count: unreadCount,

            new_since_last_login: newSinceLoginCount

        });

    }
);


/* ========================================
   GET UNREAD COUNT
======================================== */

app.get(
    "/api/notifications/unread-count",
    requireMember,
    (req, res) => {

        const result = db.prepare(`

            SELECT COUNT(*) AS count

            FROM notifications n

            LEFT JOIN notification_reads nr

                ON nr.notification_id = n.id

                AND nr.user_id = @userId

            WHERE ${notificationVisibility}

            AND nr.notification_id IS NULL

        `).get({

            userId: req.user.id

        });

        res.json({

            unread_count: result.count

        });

    }
);


/* ========================================
   MARK ALL NOTIFICATIONS AS READ
======================================== */

app.patch(
    "/api/notifications/read-all",
    requireMember,
    (req, res) => {

        db.prepare(`

            INSERT OR IGNORE INTO notification_reads (

                user_id,

                notification_id,

                read_at

            )

            SELECT

                @userId,

                n.id,

                @readAt

            FROM notifications n

            WHERE ${notificationVisibility}

        `).run({

            userId: req.user.id,

            readAt: new Date().toISOString()

        });

        res.json({

            message: "Alle notifikationer er markeret som læst."

        });

    }
);


/* ========================================
   MARK SINGLE NOTIFICATION AS READ
======================================== */

app.patch(
    "/api/notifications/:id/read",
    requireMember,
    (req, res) => {

        const notificationId = Number(req.params.id);

        if (
            !Number.isSafeInteger(notificationId) ||
            notificationId < 1
        ) {

            return res.status(400).json({

                message: "Ugyldig notifikation."

            });

        }

        const notification = db.prepare(`

            SELECT n.id

            FROM notifications n

            WHERE n.id = @notificationId

            AND ${notificationVisibility}

        `).get({

            userId: req.user.id,

            notificationId

        });

        if (!notification) {

            return res.status(404).json({

                message: "Notifikationen findes ikke."

            });

        }

        db.prepare(`

            INSERT OR IGNORE INTO notification_reads (

                user_id,

                notification_id,

                read_at

            )

            VALUES (?, ?, ?)

        `).run(

            req.user.id,

            notificationId,

            new Date().toISOString()

        );

        res.json({

            message: "Notifikationen er markeret som læst."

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