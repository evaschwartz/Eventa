import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";
import bcrypt from "bcryptjs";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);


/* ========================================
   DATABASE CONNECTION
======================================== */

const db = new Database(
    path.join(__dirname, "database.sqlite")
);

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");


/* ========================================
   DATABASE TABLES
======================================== */

db.exec(`

    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT NOT NULL,

        role TEXT NOT NULL DEFAULT 'user'
            CHECK (role IN ('user', 'admin')),

        last_login TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );


    CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,

        title TEXT NOT NULL,
        description TEXT NOT NULL,
        category TEXT NOT NULL,

        location TEXT NOT NULL,
        city TEXT NOT NULL DEFAULT 'København',

        event_date TEXT NOT NULL,

        price INTEGER NOT NULL DEFAULT 0
            CHECK (price >= 0),

        price_from INTEGER NOT NULL DEFAULT 0
            CHECK (price_from IN (0, 1)),

        image TEXT,

        max_participants INTEGER NOT NULL
            CHECK (max_participants > 0),

        registration_deadline TEXT NOT NULL,

        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

        CHECK (
            julianday(registration_deadline)
            < julianday(event_date)
        )
    );


    CREATE TABLE IF NOT EXISTS registrations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,

        user_id INTEGER NOT NULL,
        event_id INTEGER NOT NULL,

        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

        FOREIGN KEY (user_id)
            REFERENCES users(id)
            ON DELETE CASCADE,

        FOREIGN KEY (event_id)
            REFERENCES events(id)
            ON DELETE CASCADE,

        UNIQUE (user_id, event_id)
    );


    CREATE TABLE IF NOT EXISTS favorites (
        id INTEGER PRIMARY KEY AUTOINCREMENT,

        user_id INTEGER NOT NULL,
        event_id INTEGER NOT NULL,

        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

        FOREIGN KEY (user_id)
            REFERENCES users(id)
            ON DELETE CASCADE,

        FOREIGN KEY (event_id)
            REFERENCES events(id)
            ON DELETE CASCADE,

        UNIQUE (user_id, event_id)
    );


    CREATE TABLE IF NOT EXISTS notifications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,

        user_id INTEGER,
        event_id INTEGER,

        type TEXT NOT NULL,
        title TEXT NOT NULL,
        message TEXT NOT NULL,

        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

        FOREIGN KEY (user_id)
            REFERENCES users(id)
            ON DELETE CASCADE
    );


    CREATE INDEX IF NOT EXISTS idx_events_date
        ON events(event_date);

    CREATE INDEX IF NOT EXISTS idx_registrations_event
        ON registrations(event_id);

    CREATE INDEX IF NOT EXISTS idx_notifications_user
        ON notifications(user_id, created_at);

`);


/* ========================================
   SEED DATA / DATE HELPERS
======================================== */

function futureDate(days, hour) {

    const date = new Date();

    date.setUTCDate(date.getUTCDate() + days);
    date.setUTCHours(hour, 0, 0, 0);

    return date.toISOString();

}


function nextSaturday() {

    const today = new Date();

    const weekday = new Intl.DateTimeFormat("en-US", {
        timeZone: "Europe/Copenhagen",
        weekday: "short"
    }).format(today);

    const weekdays = [
        "Sun", "Mon", "Tue", "Wed",
        "Thu", "Fri", "Sat"
    ];

    const day = weekdays.indexOf(weekday);

    return ((6 - day + 7) % 7) || 7;

}


function registrationDeadline(eventDate) {

    const date = new Date(eventDate);

    date.setUTCHours(date.getUTCHours() - 2);

    return date.toISOString();

}


/* ========================================
   SEED EVENTS
======================================== */

function seedEvents() {

    const saturday = nextSaturday();

    const events = [

        {
            title: "Nikolaj Stokholm",
            description: "Oplev en aften med stand-up, humor og underholdning.",
            category: "Comedy",
            location: "Tivoli",
            city: "København",
            event_date: futureDate(40, 17),
            price: 375,
            price_from: 1,
            image: "event1.png",
            max_participants: 200
        },

        {
            title: "Malte Ebert",
            description: "En musikalsk aften med Malte Ebert og hans populære sange.",
            category: "Musik",
            location: "RA",
            city: "København",
            event_date: futureDate(24, 19),
            price: 700,
            price_from: 1,
            image: "event2.png",
            max_participants: 350
        },

        {
            title: "The Minds of 99",
            description: "Oplev The Minds of 99 live til en energisk koncert.",
            category: "Musik",
            location: "Parken",
            city: "København",
            event_date: futureDate(saturday, 19),
            price: 495,
            price_from: 1,
            image: "event3.png",
            max_participants: 1000
        },

        {
            title: "Jan Hellesøe - HVEM ER DU?",
            description: "Et fascinerende show med manipulation, psykologi og illusioner.",
            category: "Comedy",
            location: "Bremen",
            city: "København",
            event_date: futureDate(saturday + 1, 18),
            price: 425,
            price_from: 0,
            image: "event4.png",
            max_participants: 250
        },

        {
            title: "Kan man tænke sig rask?",
            description: "Et inspirerende foredrag om sammenhængen mellem tanker, krop og sundhed.",
            category: "Foredrag",
            location: "Nørrebro",
            city: "København",
            event_date: futureDate(18, 18),
            price: 299,
            price_from: 1,
            image: "event5.png",
            max_participants: 100
        },

        {
            title: "Hvad venter os i 2027?",
            description: "Et spændende foredrag om fremtiden og samfundets udvikling.",
            category: "Foredrag",
            location: "DT",
            city: "København",
            event_date: futureDate(26, 18),
            price: 329,
            price_from: 0,
            image: "event6.png",
            max_participants: 150
        }

    ];


    const insertEvent = db.prepare(`

        INSERT INTO events (
            title,
            description,
            category,
            location,
            city,
            event_date,
            price,
            price_from,
            image,
            max_participants,
            registration_deadline
        )

        VALUES (
            @title,
            @description,
            @category,
            @location,
            @city,
            @event_date,
            @price,
            @price_from,
            @image,
            @max_participants,
            @registration_deadline
        )

    `);


    const seed = db.transaction(() => {

        for (const event of events) {

            insertEvent.run({
                ...event,

                registration_deadline:
                    registrationDeadline(event.event_date)
            });

        }

        db.pragma("user_version = 1");

    });


    if (db.pragma("user_version", { simple: true }) === 0) {

        const eventCount = db.prepare(`
            SELECT COUNT(*) AS count FROM events
        `).get();

        if (eventCount.count === 0) {
            seed();
            console.log("Eventa: Demo events added.");
        } else {
            db.pragma("user_version = 1");
        }

    }

}


seedEvents();

console.log("Eventa: Database connected.");

export default db;

/* ========================================
   CREATE ADMIN ACCOUNT
======================================== */

export function seedAdmin() {

    const name = process.env.ADMIN_NAME;
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD;

    if (!name || !email || !password) {
        console.log("Eventa: Admin credentials not configured.");
        return;
    }

    const existingUser = db.prepare(`
        SELECT id, role
        FROM users
        WHERE email = ?
    `).get(email);

    if (existingUser) {

        if (existingUser.role !== "admin") {
            throw new Error(
                "Admin email is already used by a regular user."
            );
        }

        return;
    }

    if (
        password.length < 12 ||
        Buffer.byteLength(password, "utf8") > 72
    ) {
        throw new Error(
            "Admin password must contain at least 12 characters and max 72 bytes."
        );
    }

    const passwordHash = bcrypt.hashSync(password, 12);

    db.prepare(`
        INSERT INTO users (
            name,
            email,
            password_hash,
            role
        )
        VALUES (?, ?, ?, 'admin')
    `).run(name, email, passwordHash);

    console.log("Eventa: Admin account created.");

}

/* ========================================
   NOTIFICATION READ STATUS
======================================== */

db.exec(`

    CREATE TABLE IF NOT EXISTS notification_reads (

        user_id INTEGER NOT NULL,

        notification_id INTEGER NOT NULL,

        read_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

        PRIMARY KEY (user_id, notification_id),

        FOREIGN KEY (user_id)
            REFERENCES users(id)
            ON DELETE CASCADE,

        FOREIGN KEY (notification_id)
            REFERENCES notifications(id)
            ON DELETE CASCADE

    );

`);