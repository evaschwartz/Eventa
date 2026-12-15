import {
    getEvents,
    getEvent,
    formatEventCard,
    formatDate,
    getFavorites,
    addFavorite,
    removeFavorite,
    getRegistrations,
    registerEvent,
    cancelRegistration
} from "./events.js";

import {
    currentUser,
    loadCurrentUser,
    registerUser,
    loginUser,
    logoutUser,
    updateProfile,
    escapeHTML,
    apiRequest
} from "./auth.js";

import {
    renderAdmin,
    adminNavigationItems
} from "./admin.js";


/* ========================================
   DOM ELEMENTS
======================================== */

const app = document.querySelector("#app");
const header = document.querySelector("#header");
const navigation = document.querySelector("#navigation");

let allEvents = [];
let featuredEvents = [];
let weekendEvents = [];
let pastEvents = [];

let favoriteIds = new Set();
let registrationIds = new Set();

let navigationId = 0;
let returnRoute = "home";

let unreadNotifications = 0;
let notificationRequestId = 0;


/* ========================================
   THEME MANAGEMENT
======================================== */

const systemTheme = window.matchMedia(
    "(prefers-color-scheme: dark)"
);

let currentTheme =
    localStorage.getItem("eventa-theme") || "light";

if (!["light", "dark", "system"].includes(currentTheme)) {
    currentTheme = "light";
}

function applyTheme() {

    const theme = currentTheme === "system"
        ? (systemTheme.matches ? "dark" : "light")
        : currentTheme;

    document.documentElement.dataset.theme = theme;

}

function setTheme(theme) {

    if (!["light", "dark", "system"].includes(theme)) {
        return;
    }

    currentTheme = theme;

    localStorage.setItem("eventa-theme", theme);

    applyTheme();

}

function getThemeLabel() {

    const labels = {
        light: "Lyst",
        dark: "Mørkt",
        system: "System"
    };

    return labels[currentTheme];

}

systemTheme.addEventListener("change", () => {

    if (currentTheme === "system") {
        applyTheme();
    }

});

applyTheme();


/* ========================================
   ICONS
======================================== */

function icon(name, className = "") {

    return `
        <img
            src="./assets/icons/${name}.svg"
            class="icon ${className}"
            alt=""
            aria-hidden="true"
        >
    `;

}


/* ========================================
   EVENT DATA
======================================== */

async function loadEvents() {

    const events = await getEvents("all");

    allEvents = events
        .map(formatEventCard)
        .sort((a, b) => a.id - b.id);

    featuredEvents = allEvents.filter(
        event => [1, 2].includes(event.id)
    );

    weekendEvents = allEvents.filter(
        event => [3, 4, 5, 6].includes(event.id)
    );

    pastEvents = allEvents
        .filter(event =>
            new Date(event.event_date).getTime() <= Date.now()
        )
        .sort((a, b) =>
            new Date(b.event_date) - new Date(a.event_date)
        );

}

async function loadUserData() {

    const userId = currentUser?.id;

    favoriteIds = new Set();
    registrationIds = new Set();

    if (currentUser?.role !== "user") {
        return;
    }

    const [favorites, registrations] = await Promise.all([
        getFavorites(),
        getRegistrations()
    ]);

    if (currentUser?.id !== userId) return;

    favoriteIds = new Set(
        favorites.map(event => event.id)
    );

    registrationIds = new Set(
        registrations.map(event => event.id)
    );

}


/* ========================================
   NOTIFICATIONS / TOAST
======================================== */

let toastTimer;

function showToast(message) {

    const container = document.querySelector("#toast-container");

    if (!container) return;

    container.textContent = message;
    container.classList.add("visible");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        container.classList.remove("visible");
    }, 3500);

}


/* ========================================
   NOTIFICATION MANAGEMENT
======================================== */

async function refreshNotificationCount() {

    const requestId = ++notificationRequestId;
    const userId = currentUser?.id;

    if (currentUser?.role !== "user") {

        unreadNotifications = 0;

        updateNotificationBadge();

        return;

    }

    try {

        const result = await apiRequest(
            "/api/notifications/unread-count"
        );

        if (
            currentUser?.id !== userId ||
            requestId !== notificationRequestId
        ) {
            return;
        }

        unreadNotifications = result.unread_count;

        updateNotificationBadge();

    } catch (error) {

        console.error(
            "Kunne ikke hente notifikationer:",
            error
        );

    }

}


/* Update notification indicator */

function updateNotificationBadge() {

    const hasUnread =
        currentUser?.role === "user" &&
        unreadNotifications > 0;

    document.querySelectorAll(
        ".notification-indicator"
    ).forEach(indicator => {

        indicator.hidden = !hasUnread;

    });

    document.querySelectorAll(
        ".notification-button"
    ).forEach(button => {

        button.setAttribute(
            "aria-label",
            hasUnread
                ? `Notifikationer, ${unreadNotifications} ulæste`
                : "Notifikationer"
        );

    });

}


/* Notification button */

function renderNotificationButton() {

    const hasUnread =
        currentUser?.role === "user" &&
        unreadNotifications > 0;

    return `
        <a
            href="#notifications"
            class="notification-button"
            aria-label="${
                hasUnread
                    ? `Notifikationer, ${unreadNotifications} ulæste`
                    : "Notifikationer"
            }"
        >

            ${icon("notifikation")}

            <span
                class="notification-indicator"
                aria-hidden="true"
                ${hasUnread ? "" : "hidden"}
            ></span>

        </a>
    `;

}


/* Notification icons */

function getNotificationIcon(type) {

    const icons = {
        event_created: "calendar",
        event_updated: "edit",
        event_deleted: "trash",
        registration_deleted: "billetter"
    };

    return icons[type] || "notifikation";

}


/* Format notification time */

function formatNotificationTime(value) {

    const normalizedValue =
        typeof value === "string" &&
        /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)

            ? value.replace(" ", "T") + "Z"

            : value;

    const date = new Date(normalizedValue);

    if (Number.isNaN(date.getTime())) {
        return "Ukendt tidspunkt";
    }

    const difference = Math.max(
        0,
        Date.now() - date.getTime()
    );

    const minutes = Math.floor(difference / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (minutes < 1) {
        return "Lige nu";
    }

    if (minutes < 60) {

        return minutes === 1
            ? "For 1 minut siden"
            : `For ${minutes} minutter siden`;

    }

    if (hours < 24) {

        return hours === 1
            ? "For 1 time siden"
            : `For ${hours} timer siden`;

    }

    if (days < 7) {

        return days === 1
            ? "For 1 dag siden"
            : `For ${days} dage siden`;

    }

    return date.toLocaleDateString("da-DK", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Europe/Copenhagen"
    });

}


/* ========================================
   NAVIGATION
======================================== */

const navigationItems = [
    { name: "Hjem", route: "home", icon: "hjem" },
    { name: "Udforsk", route: "explore", icon: "udforsk" },
    { name: "Favoritter", route: "favorites", icon: "favorit" },
    { name: "Billetter", route: "tickets", icon: "billetter" },
    { name: "Profil", route: "profile", icon: "profil" }
];


/* ========================================
   ROLE-BASED NAVIGATION
======================================== */

function renderNavigation(activeRoute) {

    const isAdmin = currentUser?.role === "admin";

    const items = isAdmin
        ? adminNavigationItems
        : navigationItems;

    navigation.hidden = [
        "event",
        "login",
        "register"
    ].includes(activeRoute);

    navigation.classList.toggle(
        "admin-navigation",
        isAdmin
    );

    const profileRoutes = [
        "profile",
        "edit-profile",
        "theme",
        "about",
        "notifications"
    ];

    let selectedRoute = activeRoute;

    if (profileRoutes.includes(activeRoute)) {
        selectedRoute = "profile";
    }

    if (activeRoute === "admin-event-form") {
        selectedRoute = "admin-events";
    }

    if (activeRoute === "admin-user") {
        selectedRoute = "admin-users";
    }

    navigation.innerHTML = items.map(item => {

        const isActive = item.route === selectedRoute;

        return `
            <a
                href="#${item.route}"
                class="nav-item ${isActive ? "active" : ""}"
                ${isActive ? 'aria-current="page"' : ""}
            >

                <span class="nav-icon">
                    ${icon(item.icon)}
                </span>

                <span class="nav-label">
                    ${item.name}
                </span>

            </a>
        `;

    }).join("");

}


/* ========================================
   HEADER
======================================== */

function renderHeader(title) {

    header.hidden = false;

    header.innerHTML = `
        <div class="header-content">

            <div class="header-text">
                <h1>${escapeHTML(title)}</h1>
            </div>

            ${renderNotificationButton()}

        </div>
    `;

}

function renderHeaderHome() {

    header.hidden = false;

    const greeting = currentUser
        ? `Godaften, ${currentUser.name.split(" ")[0]}`
        : "Velkommen til Eventa";

    header.innerHTML = `
        <div class="header-content">

            <div class="header-text">

                <h1>${escapeHTML(greeting)}</h1>

                <div class="city-button">
                    <span>Udforsk oplevelser i</span>
                    <span class="city-name">København</span>
                    ${icon("lille-pil", "icon-small")}
                </div>

            </div>

            ${renderNotificationButton()}

        </div>
    `;

}


/* ========================================
   SEARCH COMPONENT
======================================== */

function renderSearch() {

    return `
        <section class="search-section">

            <form class="search-bar" id="search-form">

                ${icon("search", "icon-medium")}

                <input
                    type="search"
                    name="query"
                    placeholder="Søg events, arrangører m.m."
                    aria-label="Søg events"
                >

            </form>

            <button
                class="filter-button"
                type="button"
                data-action="filter"
                aria-label="Filtrer events"
            >
                ${icon("filter")}
            </button>

        </section>
    `;

}


/* ========================================
   CATEGORY COMPONENT
======================================== */

function renderCategory(name, iconName) {

    return `
        <a
            href="#explore?category=${encodeURIComponent(name)}"
            class="category-item"
        >

            <div class="category-icon">
                ${icon(iconName)}
            </div>

            <span>${name}</span>

        </a>
    `;

}


/* ========================================
   FAVORITE BUTTON
======================================== */

function renderFavoriteButton(eventId, extraClass = "") {

    const isFavorite = favoriteIds.has(eventId);

    return `
        <button
            class="favorite-button ${extraClass}"
            type="button"
            data-action="favorite"
            data-id="${eventId}"
            aria-pressed="${isFavorite}"
            aria-label="${
                isFavorite
                    ? "Fjern fra favoritter"
                    : "Tilføj til favoritter"
            }"
        >
            ${icon(isFavorite ? "favorit" : "likefør")}
        </button>
    `;

}


/* ========================================
   EVENT CARD
======================================== */

function renderEventCard(event) {

    const id = Number(event.id);

    const isPast =
        new Date(event.event_date).getTime() <= Date.now();

    return `
        <article class="event-card ${isPast ? "past-event-card" : ""}">

            <div class="event-card-image-wrapper">

                <a href="#event?id=${id}">

                    ${event.image ? `

                        <img
                            src="${escapeHTML(event.image)}"
                            alt="${escapeHTML(event.title)}"
                            class="event-card-image"
                        >

                    ` : `

                        <div class="event-image-placeholder">

                            ${icon("calendar", "icon-large")}

                        </div>

                    `}

                </a>


                ${isPast ? `

                    <span class="past-event-badge">
                        Afholdt
                    </span>

                ` : ""}


                ${renderFavoriteButton(id)}

            </div>


            <a
                href="#event?id=${id}"
                class="event-card-content"
            >

                <h3 class="event-card-title">
                    ${escapeHTML(event.title)}
                </h3>


                <div class="event-card-meta">

                    <span class="event-meta-item">
                        ${icon("udforsk", "icon-small meta-icon")}
                        ${escapeHTML(event.location)}
                    </span>

                    <span class="event-meta-item">
                        ${icon("ur", "icon-small meta-icon")}
                        ${escapeHTML(event.date)}
                    </span>

                </div>


                ${isPast ? `

                    <p class="past-event-label">
                        Event afholdt
                    </p>

                ` : `

                    <p class="event-card-price">
                        ${escapeHTML(event.price)}
                        <span>/pr. person</span>
                    </p>

                `}

            </a>

        </article>
    `;

}


function renderEventGrid(events) {

    if (!events.length) {

        return `
            <div class="empty-state">
                <p>Ingen events at vise lige nu.</p>
            </div>
        `;

    }

    return `
        <div class="event-grid">
            ${events.map(renderEventCard).join("")}
        </div>
    `;

}


/* ========================================
   HOME VIEW
======================================== */

function renderHome() {

    renderHeaderHome();

    app.innerHTML = `

        ${renderSearch()}

        <section class="section">

            <div class="section-heading">
                <h2>Kategorier</h2>
                <a href="#explore">Se alle</a>
            </div>

            <div class="category-grid">

                ${renderCategory("Musik", "musik")}
                ${renderCategory("Foredrag", "foredrag")}
                ${renderCategory("Comedy", "comedy")}
                ${renderCategory("Udstillinger", "udstillinger")}

            </div>

        </section>


        <section class="section">

            <div class="section-heading">
                <h2>Specielt til dig</h2>
                <a href="#explore">Se alle</a>
            </div>

            ${renderEventGrid(featuredEvents)}

        </section>


        <section class="section">

            <div class="section-heading">
                <h2>Det sker i weekenden</h2>
                <a href="#explore">Se alle</a>
            </div>

            ${renderEventGrid(weekendEvents)}

        </section>


        <section class="section past-events-section">

            <div class="section-heading">
                <h2>Tidligere events</h2>
                <a href="#explore?status=past">Se alle</a>
            </div>

            ${pastEvents.length

                ? renderEventGrid(pastEvents)

                : `
                    <div class="past-events-empty">

                        ${icon("calendar")}

                        <p>
                            Der er endnu ingen tidligere events.
                        </p>

                    </div>
                `

            }

        </section>

    `;

}


/* ========================================
   EXPLORE VIEW
======================================== */

function renderExplore(params) {

    const status = params.get("status");

    const showPast = status === "past";

    renderHeader(
        showPast
            ? "Tidligere events"
            : "Udforsk kategorier"
    );


    const categories = [
        "Musik",
        "Comedy",
        "Foredrag",
        "Udstillinger"
    ];


    const selectedCategory = params.get("category");

    const query = params.get("query") || "";


    const sourceEvents = showPast

        ? pastEvents

        : allEvents.filter(event =>
            new Date(event.event_date).getTime() > Date.now()
        );


    const events = sourceEvents.filter(event => {

        return (

            event.title
                .toLowerCase()
                .includes(query.toLowerCase()) ||

            event.location
                .toLowerCase()
                .includes(query.toLowerCase()) ||

            event.category
                .toLowerCase()
                .includes(query.toLowerCase())

        );

    });


    const visibleCategories = categories.filter(category => {

        return !selectedCategory ||
            selectedCategory === category;

    });


    app.innerHTML = `

        ${renderSearch()}


        <div class="event-status-tabs">

            <a
                href="#explore"
                class="event-status-tab ${!showPast ? "active" : ""}"
                ${!showPast ? 'aria-current="page"' : ""}
            >
                Kommende events
            </a>

            <a
                href="#explore?status=past"
                class="event-status-tab ${showPast ? "active" : ""}"
                ${showPast ? 'aria-current="page"' : ""}
            >
                Tidligere events
            </a>

        </div>


        ${selectedCategory || query ? `

            <a
                class="clear-filter"
                href="#explore${showPast ? "?status=past" : ""}"
            >
                Vis alle events
            </a>

        ` : ""}


        ${events.length

            ? visibleCategories.map(category => {

                const categoryEvents = events.filter(
                    event => event.category === category
                );

                const categoryParams = new URLSearchParams();

                if (showPast) {
                    categoryParams.set("status", "past");
                }

                categoryParams.set("category", category);

                if (query) {
                    categoryParams.set("query", query);
                }

                return `

                    <section class="section">

                        <div class="section-heading">

                            <h2>${category}</h2>

                            <a href="#explore?${escapeHTML(categoryParams.toString())}">
                                Se alle
                            </a>

                        </div>

                        ${renderEventGrid(categoryEvents)}

                    </section>

                `;

            }).join("")

            : `

                <div class="past-events-empty">

                    ${icon("calendar")}

                    <p>
                        Ingen events matcher din søgning.
                    </p>

                </div>

            `

        }

    `;


    app.querySelector('[name="query"]').value = query;

}


/* ========================================
   AUTHENTICATION VIEW
======================================== */

function renderAuth(isRegister = false) {

    header.hidden = true;

    app.innerHTML = `

        <section class="auth-view">

            <a
                class="back-button"
                href="#profile"
                aria-label="Tilbage"
            >
                ${icon("arrow")}
            </a>

            <div class="auth-brand">eventa<span>.</span></div>

            <div class="auth-heading">

                <h1>
                    ${isRegister ? "Opret bruger" : "Velkommen tilbage"}
                </h1>

                <p>
                    ${isRegister
                        ? "Din næste oplevelse starter her."
                        : "Log ind på din Eventa-konto."
                    }
                </p>

            </div>

            <form id="auth-form" class="auth-form">

                ${isRegister ? `

                    <label>
                        Fulde navn
                        <input
                            type="text"
                            name="name"
                            placeholder="Dit navn"
                            autocomplete="name"
                            required
                            minlength="2"
                            maxlength="100"
                        >
                    </label>

                ` : ""}

                <label>
                    E-mail
                    <input
                        type="email"
                        name="email"
                        placeholder="Din e-mail"
                        autocomplete="email"
                        maxlength="254"
                        required
                    >
                </label>

                <label>
                    Adgangskode
                    <input
                        type="password"
                        name="password"
                        placeholder="Din adgangskode"
                        autocomplete="${
                            isRegister ? "new-password" : "current-password"
                        }"
                        required
                        ${isRegister ? 'minlength="8"' : ""}
                    >
                </label>

                <p class="form-error" role="alert" hidden></p>

                <button class="primary-button" type="submit">
                    ${isRegister ? "Opret bruger" : "Log ind"}
                </button>

            </form>

            <p class="auth-switch">

                ${isRegister
                    ? 'Har du allerede en bruger? <a href="#login">Log ind</a>'
                    : 'Har du ikke en bruger? <a href="#register">Opret bruger</a>'
                }

            </p>

        </section>

    `;

    const form = document.querySelector("#auth-form");

    form.addEventListener("submit", async event => {

        event.preventDefault();

        const data = new FormData(form);

        const errorMessage = form.querySelector(".form-error");
        const submitButton = form.querySelector('button[type="submit"]');

        errorMessage.hidden = true;
        submitButton.disabled = true;

        try {

            if (isRegister) {

                await registerUser(
                    data.get("name"),
                    data.get("email"),
                    data.get("password")
                );

            } else {

                await loginUser(
                    data.get("email"),
                    data.get("password")
                );

            }

            unreadNotifications = 0;
            notificationRequestId++;

            await refreshNotificationCount();

            showToast(
                isRegister
                    ? "Din bruger er nu oprettet."
                    : "Du er nu logget ind."
            );

            window.location.hash = currentUser?.role === "admin"
                ? "admin"
                : returnRoute;

            returnRoute = "home";

        } catch (error) {

            errorMessage.textContent = error.message;
            errorMessage.hidden = false;

        } finally {

            submitButton.disabled = false;

        }

    });

}


/* ========================================
   GUEST VIEW
======================================== */

function renderGuestView(title, message) {

    renderHeader(title);

    app.innerHTML = `

        <section class="guest-view">

            <div class="guest-icon">
                ${icon("profile-user", "icon-large")}
            </div>

            <h2>Bliv en del af Eventa</h2>

            <p>${escapeHTML(message)}</p>

            <a
                href="#login"
                class="primary-button"
                data-action="login-link"
            >
                Log ind
            </a>

            <a
                href="#register"
                class="secondary-button"
                data-action="login-link"
            >
                Opret bruger
            </a>

        </section>

    `;

}


/* ========================================
   EVENT DETAILS
======================================== */

async function renderEventDetails(params, requestId) {

    const id = Number(params.get("id"));

    if (!Number.isSafeInteger(id) || id < 1) {
        throw new Error("Ugyldigt event.");
    }

    const rawEvent = await getEvent(id);

    if (requestId !== navigationId) return;

    const event = formatEventCard(rawEvent);

    header.hidden = true;

    const isRegistered = registrationIds.has(id);

    const registrationOpen =
        rawEvent.registration_open &&
        rawEvent.available_spots > 0 &&
        new Date(rawEvent.registration_deadline).getTime() > Date.now() &&
        new Date(rawEvent.event_date).getTime() > Date.now();

    let buttonText = "Tilmeld dig";
    let action = "register-event";
    let disabled = false;

    const isPast =
    new Date(rawEvent.event_date).getTime() <= Date.now();


if (isPast) {

    buttonText = "Event afholdt";
    action = "";
    disabled = true;

} else if (isRegistered) {

        buttonText = "Afmeld event";
        action = "cancel-registration";

    } else if (currentUser?.role === "admin") {

        buttonText = "Administrator";
        disabled = true;

    } else if (!registrationOpen) {

        buttonText = rawEvent.available_spots <= 0
            ? "Udsolgt"
            : "Tilmelding lukket";

        disabled = true;

    }

    app.innerHTML = `

        <section class="event-detail">

            <div class="detail-hero">

                ${event.image ? `

                    <img
                        src="${escapeHTML(event.image)}"
                        class="detail-image"
                        alt="${escapeHTML(event.title)}"
                    >

                ` : `

                    <div class="event-image-placeholder">
                        ${icon("calendar", "icon-large")}
                    </div>

                `}

                <div class="detail-top-actions">

                    <button
                        class="round-button detail-back"
                        data-action="back"
                        aria-label="Tilbage"
                    >
                        ${icon("arrow")}
                    </button>

                    <div class="detail-right-actions">

                        <button
                            class="round-button share-button"
                            data-action="share"
                            aria-label="Del event"
                        >
                            ${icon("arrow")}
                        </button>

                        ${renderFavoriteButton(id, "detail-favorite")}

                    </div>

                </div>

            </div>

            <div class="detail-content">

                <span class="detail-category">
                    ${escapeHTML(event.category)}
                </span>

                <h1>${escapeHTML(event.title)}</h1>

                <div class="detail-meta">

                    <span>
                        ${icon("udforsk", "icon-small")}
                        ${escapeHTML(event.location)}
                    </span>

                    <span>
                        ${icon("ur", "icon-small")}
                        ${escapeHTML(event.date)}
                    </span>

                </div>

                ${isRegistered ? `

                    <div class="registered-badge">
                        Du er tilmeldt dette event
                    </div>

                ` : ""}

                <section class="detail-section">

                    <h2>Om eventet</h2>

                    <p>${escapeHTML(event.description)}</p>

                </section>

                <section class="detail-section">

                    <h2>Arrangør / eventsted</h2>

                    <div class="organizer-card">

                        <div class="organizer-icon">
                            ${icon("udforsk")}
                        </div>

                        <div>
                            <h3>${escapeHTML(rawEvent.location)}</h3>
                            <p>${escapeHTML(rawEvent.city)}</p>
                        </div>

                    </div>

                </section>

                <section class="detail-section">

                    <div class="section-heading">

                        <h2>Adresse</h2>

                        <a
                            href="https://www.google.com/maps/search/?api=1&query=${
                                encodeURIComponent(event.location)
                            }"
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            Se på kort
                        </a>

                    </div>

                    <p>${escapeHTML(event.location)}</p>

                </section>

                <section class="detail-section">

                    <h2>Praktisk information</h2>

                    <div class="detail-info-row">
                        <span>Ledige pladser</span>
                        <strong>${rawEvent.available_spots}</strong>
                    </div>

                    <div class="detail-info-row">
                        <span>Tilmeldingsfrist</span>
                        <strong>
                            ${escapeHTML(formatDate(rawEvent.registration_deadline))}
                        </strong>
                    </div>

                </section>

            </div>

            <div class="detail-bottom-bar">

                <div class="detail-price">

                    <span>Pris pr. person</span>

                    <strong>${escapeHTML(event.price)}</strong>

                </div>

                <button
                    class="primary-button booking-button ${
                        isRegistered ? "cancel-button" : ""
                    }"
                    data-action="${action}"
                    data-id="${id}"
                    ${disabled ? "disabled" : ""}
                >
                    ${buttonText}
                </button>

            </div>

        </section>

    `;

}


/* ========================================
   FAVORITES VIEW
======================================== */

async function renderFavorites(requestId) {

    if (!currentUser) {

        renderGuestView(
            "Dine favoritter",
            "Opret en bruger for at gemme dine yndlingsevents."
        );

        return;

    }

    if (currentUser.role !== "user") {

        renderHeader("Dine favoritter");

        app.textContent =
            "Favoritter er for registrerede brugere.";

        return;

    }

    const events = await getFavorites();

    if (requestId !== navigationId) return;

    renderHeader("Dine favoritter");

    app.innerHTML = `

        ${renderSearch()}

        ${events.length ? `

            <div class="favorites-list">

                ${events.map(event =>
                    renderEventCard(formatEventCard(event))
                ).join("")}

            </div>

        ` : `

            <section class="guest-view">

                <div class="guest-icon">
                    ${icon("favorit", "icon-large")}
                </div>

                <h2>Ingen favoritter endnu</h2>

                <p>
                    Gem de events, du gerne vil opleve senere.
                </p>

                <a href="#explore" class="primary-button">
                    Udforsk events
                </a>

            </section>

        `}

    `;

}


/* ========================================
   TICKETS VIEW
======================================== */

async function renderTickets(requestId) {

    if (!currentUser) {

        renderGuestView(
            "Dine billetter",
            "Log ind for at se og administrere dine tilmeldinger."
        );

        return;

    }

    if (currentUser.role !== "user") {

        renderHeader("Dine billetter");

        app.textContent =
            "Billetter er for registrerede brugere.";

        return;

    }

    const events = await getRegistrations();

    if (requestId !== navigationId) return;

    renderHeader("Dine billetter");

    app.innerHTML = `

        ${events.length ? `

            <div class="ticket-list">

                ${events.map(rawEvent => {

                    const event = formatEventCard(rawEvent);

                    return `
                        <article class="ticket-card">

                            <a
                                href="#event?id=${event.id}"
                                class="ticket-visual"
                            >

                                ${event.image ? `

                                    <img
                                        src="${escapeHTML(event.image)}"
                                        alt=""
                                    >

                                ` : ""}

                                <div class="ticket-overlay"></div>

                                <div class="ticket-symbol">
                                    ${icon("billetter", "icon-large")}
                                    <span>Tilmeldt</span>
                                </div>

                                <div class="ticket-information">

                                    <h3>${escapeHTML(event.title)}</h3>

                                    <p>${escapeHTML(event.category)}</p>

                                    <span>${escapeHTML(event.date)}</span>

                                    <strong>
                                        ${escapeHTML(event.location)}
                                    </strong>

                                    <small>Se eventinformation</small>

                                </div>

                            </a>

                            <button
                                class="ticket-cancel"
                                data-action="cancel-registration"
                                data-id="${event.id}"
                            >
                                Afmeld event
                            </button>

                        </article>
                    `;

                }).join("")}

            </div>

        ` : `

            <section class="guest-view">

                <div class="guest-icon">
                    ${icon("billetter", "icon-large")}
                </div>

                <h2>Ingen billetter endnu</h2>

                <p>
                    Dine tilmeldte events bliver vist her.
                </p>

                <a href="#explore" class="primary-button">
                    Find et event
                </a>

            </section>

        `}

    `;

}


/* ========================================
   PROFILE COMPONENT
======================================== */

function renderProfileItem(
    iconName,
    title,
    action,
    value = "",
    disabled = false
) {

    return `
        <button
            class="profile-item"
            data-action="${action}"
            ${disabled ? "disabled" : ""}
        >

            ${icon(iconName, "icon-medium")}

            <span>${title}</span>

            <span class="profile-item-value">
                ${value}
            </span>

            ${icon("arrow", "icon-small")}

        </button>
    `;

}


/* ========================================
   PROFILE VIEW
======================================== */

function renderProfile() {

    if (!currentUser) {

        renderGuestView(
            "Profil",
            "Log ind eller opret en bruger for at få din egen profil."
        );

        return;

    }

    renderHeader("Profil");

    const initials = currentUser.name
        .split(/\s+/)
        .slice(0, 2)
        .map(name => name[0])
        .join("")
        .toUpperCase();

    app.innerHTML = `

        <div class="profile-view">

            <div class="profile-card">

                <div class="profile-avatar">
                    ${escapeHTML(initials)}
                </div>

                <div class="profile-card-info">

                    <h2>${escapeHTML(currentUser.name)}</h2>

                    <p>${escapeHTML(currentUser.email)}</p>

                    ${currentUser.role === "admin"
                        ? "<small>Administrator</small>"
                        : ""
                    }

                </div>

            </div>

            <section class="profile-section">

                <h3 class="profile-section-title">Konto</h3>

                <div class="profile-group">

                    ${renderProfileItem(
                        "profile-user",
                        "Administrer profil",
                        "edit-profile"
                    )}

                    ${renderProfileItem(
                        "lock",
                        "Adgangskode & sikkerhed",
                        "unavailable",
                        "",
                        true
                    )}

                    ${renderProfileItem(
                        "bell",
                        "Notifikationer",
                        "notifications",
                        unreadNotifications > 0
                            ? `${unreadNotifications} ulæste`
                            : ""
                    )}

                    ${renderProfileItem(
                        "languages-world",
                        "Sprog",
                        "unavailable",
                        "Dansk",
                        true
                    )}

                </div>

            </section>

            <section class="profile-section">

                <h3 class="profile-section-title">
                    Præferencer
                </h3>

                <div class="profile-group">

                    ${renderProfileItem(
                        "info",
                        "Om os",
                        "about"
                    )}

                    ${renderProfileItem(
                        "bulb",
                        "Tema",
                        "theme",
                        getThemeLabel()
                    )}

                </div>

            </section>

            <section class="profile-section">

                <h3 class="profile-section-title">
                    Kundeservice
                </h3>

                <div class="profile-group">

                    ${renderProfileItem(
                        "interrogation",
                        "Hjælpecenter",
                        "unavailable",
                        "",
                        true
                    )}

                    ${renderProfileItem(
                        "headset",
                        "Kontakt os",
                        "unavailable",
                        "",
                        true
                    )}

                </div>

            </section>

            <button
                class="logout-button"
                data-action="logout"
            >
                Log ud
            </button>

        </div>

    `;

}


/* ========================================
   EDIT PROFILE VIEW
======================================== */

function renderEditProfile() {

    if (!currentUser) {

        window.location.hash = "login";

        return;

    }

    renderHeader("Administrer profil");

    app.innerHTML = `

        <form id="profile-form" class="auth-form">

            <label>
                Fulde navn

                <input
                    name="name"
                    value="${escapeHTML(currentUser.name)}"
                    minlength="2"
                    maxlength="100"
                    required
                >

            </label>

            <label>
                E-mail

                <input
                    value="${escapeHTML(currentUser.email)}"
                    type="email"
                    readonly
                >

            </label>

            <p class="form-error" role="alert" hidden></p>

            <button type="submit" class="primary-button">
                Gem ændringer
            </button>

            <a href="#profile" class="secondary-button">
                Annuller
            </a>

        </form>

    `;

    const form = document.querySelector("#profile-form");

    form.addEventListener("submit", async event => {

        event.preventDefault();

        const data = new FormData(form);
        const errorMessage = form.querySelector(".form-error");
        const submitButton = form.querySelector('[type="submit"]');

        submitButton.disabled = true;
        errorMessage.hidden = true;

        try {

            await updateProfile(data.get("name"));

            showToast("Din profil er opdateret.");

            window.location.hash = "profile";

        } catch (error) {

            errorMessage.textContent = error.message;
            errorMessage.hidden = false;

        } finally {

            submitButton.disabled = false;

        }

    });

}


/* ========================================
   THEME SETTINGS VIEW
======================================== */

function renderThemeSettings() {

    renderHeader("Tema");

    const themes = [

        {
            id: "light",
            title: "Lyst",
            description: "Brug Eventas lyse udseende.",
            symbol: "☀"
        },

        {
            id: "dark",
            title: "Mørkt",
            description: "Brug Eventas mørke udseende.",
            symbol: "☾"
        },

        {
            id: "system",
            title: "Følg system",
            description: "Tilpas automatisk til din enhed.",
            symbol: "◐"
        }

    ];

    app.innerHTML = `

        <section class="theme-view">

            <p class="theme-description">
                Tilpas Eventas udseende efter dine
                personlige præferencer.
            </p>

            <div class="theme-options">

                ${themes.map(theme => `

                    <button
                        type="button"
                        class="theme-option ${
                            currentTheme === theme.id
                                ? "selected"
                                : ""
                        }"
                        data-action="set-theme"
                        data-theme="${theme.id}"
                        aria-pressed="${
                            currentTheme === theme.id
                        }"
                    >

                        <span
                            class="theme-option-icon"
                            aria-hidden="true"
                        >
                            ${theme.symbol}
                        </span>

                        <span class="theme-option-text">

                            <strong>${theme.title}</strong>

                            <span>${theme.description}</span>

                        </span>

                        <span
                            class="theme-radio"
                            aria-hidden="true"
                        ></span>

                    </button>

                `).join("")}

            </div>

            <a href="#profile" class="secondary-button">
                Tilbage til profil
            </a>

        </section>

    `;

}


/* ========================================
   NOTIFICATION CARD
======================================== */

function renderNotificationCard(notification) {

    const isUnread = !notification.is_read;

    const eventId = notification.event_exists
        ? Number(notification.event_id)
        : 0;

    return `

        <button
            type="button"
            class="notification-card ${
                isUnread ? "unread" : ""
            }"
            data-action="read-notification"
            data-id="${Number(notification.id)}"
            data-event-id="${eventId}"
        >

            <div class="notification-card-icon">

                ${icon(
                    getNotificationIcon(notification.type)
                )}

            </div>

            <div class="notification-card-content">

                <div class="notification-card-heading">

                    <h3>
                        ${escapeHTML(notification.title)}
                    </h3>

                    ${isUnread ? `

                        <span
                            class="notification-unread-dot"
                            aria-label="Ulæst"
                        ></span>

                    ` : ""}

                </div>

                <p>
                    ${escapeHTML(notification.message)}
                </p>

                <span class="notification-time">

                    ${escapeHTML(
                        formatNotificationTime(
                            notification.created_at
                        )
                    )}

                </span>

                ${eventId ? `

                    <span class="notification-event-link">

                        Se event

                        ${icon("arrow", "icon-small")}

                    </span>

                ` : ""}

            </div>

        </button>

    `;

}


/* ========================================
   NOTIFICATIONS VIEW
======================================== */

async function renderNotifications(requestId) {

    if (!currentUser) {

        renderGuestView(
            "Notifikationer",
            "Log ind for at modtage opdateringer om events."
        );

        return;

    }

    if (currentUser.role !== "user") {

        renderHeader("Notifikationer");

        app.innerHTML = `

            <section class="guest-view">

                <h2>Ingen personlige notifikationer</h2>

                <p>
                    Du administrerer Eventa som administrator.
                </p>

            </section>

        `;

        return;

    }

    const userId = currentUser.id;

    const result = await apiRequest(
        "/api/notifications"
    );

    if (
        requestId !== navigationId ||
        currentUser?.id !== userId
    ) {
        return;
    }

    const notifications = result.notifications;

    unreadNotifications = result.unread_count;

    renderHeader("Notifikationer");

    if (!notifications.length) {

        app.innerHTML = `

            <section class="guest-view">

                <div class="guest-icon">
                    ${icon("bell", "icon-large")}
                </div>

                <h2>Ingen notifikationer endnu</h2>

                <p>
                    Her får du besked om nye events
                    og ændringer i dine tilmeldte events.
                </p>

                <a
                    href="#explore"
                    class="primary-button"
                >
                    Udforsk events
                </a>

            </section>

        `;

        updateNotificationBadge();

        return;

    }

    const recentNotifications = notifications.filter(
        notification => notification.since_last_login
    );

    const olderNotifications = notifications.filter(
        notification => !notification.since_last_login
    );

    app.innerHTML = `

        <section class="notifications-view">

            <div class="notification-toolbar">

                <span>

                    ${unreadNotifications}

                    ${
                        unreadNotifications === 1
                            ? "ulæst notifikation"
                            : "ulæste notifikationer"
                    }

                </span>

                ${unreadNotifications > 0 ? `

                    <button
                        type="button"
                        data-action="read-all-notifications"
                        class="notification-read-all"
                    >
                        Markér alle som læst
                    </button>

                ` : ""}

            </div>

            ${recentNotifications.length ? `

                <section class="notification-section">

                    <div class="section-heading">
                        <h2>Siden sidste login</h2>
                    </div>

                    <div class="notification-list">

                        ${recentNotifications
                            .map(renderNotificationCard)
                            .join("")}

                    </div>

                </section>

            ` : ""}

            ${olderNotifications.length ? `

                <section class="notification-section">

                    <div class="section-heading">
                        <h2>Tidligere notifikationer</h2>
                    </div>

                    <div class="notification-list">

                        ${olderNotifications
                            .map(renderNotificationCard)
                            .join("")}

                    </div>

                </section>

            ` : ""}

        </section>

    `;

    updateNotificationBadge();

}


/* ========================================
   ABOUT VIEW
======================================== */

function renderAbout() {

    renderHeader("Om Eventa");

    app.innerHTML = `

        <section class="detail-section">

            <h2>Oplevelser tæt på dig</h2>

            <p>
                Eventa gør det nemt at finde spændende
                oplevelser, aktiviteter og events.
            </p>

            <p>
                Find inspiration, gem dine favoritter og
                få overblik over dine tilmeldinger på én platform.
            </p>

        </section>

        <a href="#profile" class="secondary-button">
            Tilbage til profil
        </a>

    `;

}


/* ========================================
   ACTION HELPERS
======================================== */

function redirectToLogin() {

    returnRoute =
        window.location.hash.slice(1) || "home";

    window.location.hash = "login";

}

function canUseMemberFeatures() {

    if (!currentUser) {

        redirectToLogin();

        return false;

    }

    if (currentUser.role !== "user") {

        showToast(
            "Denne funktion er for registrerede brugere."
        );

        return false;

    }

    return true;

}


/* ========================================
   FAVORITE ACTION
======================================== */

async function toggleFavorite(eventId) {

    if (!canUseMemberFeatures()) return;

    if (favoriteIds.has(eventId)) {

        await removeFavorite(eventId);

        favoriteIds.delete(eventId);

        showToast("Eventet er fjernet fra favoritter.");

    } else {

        await addFavorite(eventId);

        favoriteIds.add(eventId);

        showToast("Eventet er gemt i dine favoritter.");

    }

    const isFavorite = favoriteIds.has(eventId);

    document.querySelectorAll(
        `[data-action="favorite"][data-id="${eventId}"]`
    ).forEach(button => {

        button.innerHTML = icon(
            isFavorite ? "favorit" : "likefør"
        );

        button.setAttribute(
            "aria-pressed",
            String(isFavorite)
        );

        button.setAttribute(
            "aria-label",
            isFavorite
                ? "Fjern fra favoritter"
                : "Tilføj til favoritter"
        );

    });

    if (window.location.hash === "#favorites") {
        await router();
    }

}


/* ========================================
   GLOBAL CLICK HANDLER
======================================== */

document.addEventListener("click", async event => {

    const button = event.target.closest("[data-action]");

    if (!button || button.disabled) return;

    const action = button.dataset.action;
    const eventId = Number(button.dataset.id);

    if (action === "login-link") {

        returnRoute =
            window.location.hash.slice(1) || "home";

        return;

    }

    event.preventDefault();

    if (button.dataset.busy === "true") return;

    button.dataset.busy = "true";

    if (button.tagName === "BUTTON") {
        button.disabled = true;
    }

    try {

        switch (action) {

            /* Favorite */

            case "favorite":

                await toggleFavorite(eventId);

                break;


            /* Register event */

            case "register-event": {

                if (!canUseMemberFeatures()) break;

                const freshEvent = await getEvent(eventId);

                const canRegister =
                    freshEvent.registration_open &&
                    freshEvent.available_spots > 0 &&
                    new Date(freshEvent.registration_deadline).getTime() > Date.now() &&
                    new Date(freshEvent.event_date).getTime() > Date.now();

                if (!canRegister) {
                    throw new Error("Tilmeldingen er lukket.");
                }

                await registerEvent(eventId);

                showToast("Du er nu tilmeldt eventet.");

                await router();

                break;

            }


            /* Cancel registration */

            case "cancel-registration":

                if (!canUseMemberFeatures()) break;

                if (!window.confirm(
                    "Er du sikker på, at du vil afmelde dig?"
                )) break;

                await cancelRegistration(eventId);

                showToast("Du er nu afmeldt eventet.");

                await router();

                break;


            /* Read single notification */

            case "read-notification": {

                if (!canUseMemberFeatures()) break;

                const notificationId = Number(
                    button.dataset.id
                );

                const linkedEventId = Number(
                    button.dataset.eventId
                );

                if (
                    !Number.isSafeInteger(notificationId) ||
                    notificationId < 1
                ) {
                    throw new Error("Ugyldig notifikation.");
                }

                const userId = currentUser.id;
                const currentNavigation = navigationId;

                await apiRequest(
                    `/api/notifications/${notificationId}/read`,
                    "PATCH"
                );

                await refreshNotificationCount();

                if (
                    currentUser?.id !== userId ||
                    currentNavigation !== navigationId
                ) {
                    break;
                }

                if (
                    Number.isSafeInteger(linkedEventId) &&
                    linkedEventId > 0
                ) {

                    window.location.hash =
                        `event?id=${linkedEventId}`;

                } else {

                    await router();

                }

                break;

            }


            /* Read all notifications */

            case "read-all-notifications":

                if (!canUseMemberFeatures()) break;

                await apiRequest(
                    "/api/notifications/read-all",
                    "PATCH"
                );

                await refreshNotificationCount();

                showToast(
                    "Alle notifikationer er markeret som læst."
                );

                await router();

                break;


            /* Logout */

            case "logout":

                await logoutUser();

                favoriteIds.clear();
                registrationIds.clear();

                unreadNotifications = 0;
                notificationRequestId++;

                updateNotificationBadge();

                returnRoute = "home";

                showToast("Du er nu logget ud.");

                window.location.hash = "home";

                break;


            /* Profile settings */

            case "edit-profile":

                window.location.hash = "edit-profile";

                break;


            /* Notifications */

            case "notifications":

                window.location.hash = "notifications";

                break;


            /* About */

            case "about":

                window.location.hash = "about";

                break;


            /* Theme */

            case "theme":

                window.location.hash = "theme";

                break;


            /* Set theme */

            case "set-theme":

                setTheme(button.dataset.theme);

                renderThemeSettings();

                break;


            /* Back */

            case "back":

                window.location.hash =
                    currentUser?.role === "admin"
                        ? "admin-events"
                        : "explore";

                break;


            /* Share event */

            case "share":

                if (navigator.share) {

                    try {

                        await navigator.share({
                            title: "Eventa",
                            url: window.location.href
                        });

                    } catch (error) {

                        if (error.name !== "AbortError") {
                            throw error;
                        }

                    }

                } else if (navigator.clipboard) {

                    await navigator.clipboard.writeText(
                        window.location.href
                    );

                    showToast("Linket er kopieret.");

                } else {

                    window.prompt(
                        "Kopier linket:",
                        window.location.href
                    );

                }

                break;


            /* Filter */

            case "filter":

                showToast("Vælg en kategori på Udforsk.");

                window.location.hash = "explore";

                break;

        }

    } catch (error) {

        showToast(error.message);

    } finally {

        button.dataset.busy = "false";

        if (button.tagName === "BUTTON") {
            button.disabled = false;
        }

    }

});


/* ========================================
   SEARCH HANDLER
======================================== */

document.addEventListener("submit", event => {

    if (event.target.id !== "search-form") return;

    event.preventDefault();


    const data = new FormData(event.target);

    const query = String(
        data.get("query") || ""
    ).trim();


    const currentHash =
        window.location.hash.slice(1) || "home";

    const [currentRoute, currentQuery = ""] =
        currentHash.split("?");

    const currentParams = new URLSearchParams(currentQuery);

    const params = new URLSearchParams();


    if (
        currentRoute === "explore" &&
        currentParams.get("status") === "past"
    ) {
        params.set("status", "past");
    }


    if (
        currentRoute === "explore" &&
        currentParams.has("category")
    ) {
        params.set(
            "category",
            currentParams.get("category")
        );
    }


    if (query) {
        params.set("query", query);
    }


    const route = params.toString()

        ? `explore?${params.toString()}`

        : "explore";


    if (window.location.hash.slice(1) === route) {

        router();

    } else {

        window.location.hash = route;

    }

});


/* ========================================
   ROUTER
======================================== */

async function router() {

    const requestId = ++navigationId;

    const hash =
        window.location.hash.slice(1) || "home";

    const [route, query = ""] = hash.split("?");

    const params = new URLSearchParams(query);

    const isAdmin = currentUser?.role === "admin";

    const adminRoutes = [
        "admin",
        "admin-events",
        "admin-event-form",
        "admin-users",
        "admin-user"
    ];


    /* Redirect administrators */

    if (
        isAdmin &&
        ["home", "explore", "favorites", "tickets"].includes(route)
    ) {

        window.location.hash = "admin";

        return;

    }


    /* Protect administrative routes */

    if (adminRoutes.includes(route) && !isAdmin) {

        if (!currentUser) {

            returnRoute = hash;

            window.location.hash = "login";

        } else {

            showToast("Du har ikke administratoradgang.");

            window.location.hash = "home";

        }

        return;

    }


    /* Prepare view */

    header.hidden = false;

    app.classList.toggle(
        "detail-mode",
        route === "event"
    );

    renderNavigation(route);

    try {

        /* Admin views */

        if (adminRoutes.includes(route)) {

            unreadNotifications = 0;

            await renderAdmin(
                route,
                params,
                {
                    showToast,
                    refresh: router,
                    isCurrent: () =>
                        requestId === navigationId
                }
            );

            if (requestId === navigationId) {
                window.scrollTo(0, 0);
            }

            return;

        }


        /* Regular user data and notifications */

        await Promise.all([

            loadUserData(),

            refreshNotificationCount()

        ]);

        if (requestId !== navigationId) return;


        /* Load events */

        if (route === "home" || route === "explore") {

            await loadEvents();

            if (requestId !== navigationId) return;

        }


        /* Render view */

        switch (route) {

            case "home":

                renderHome();

                break;


            case "explore":

                renderExplore(params);

                break;


            case "event":

                await renderEventDetails(params, requestId);

                break;


            case "favorites":

                await renderFavorites(requestId);

                break;


            case "tickets":

                await renderTickets(requestId);

                break;


            case "profile":

                renderProfile();

                break;


            case "login":

                renderAuth(false);

                break;


            case "register":

                renderAuth(true);

                break;


            case "edit-profile":

                renderEditProfile();

                break;


            case "notifications":

                await renderNotifications(requestId);

                break;


            case "about":

                renderAbout();

                break;


            case "theme":

                renderThemeSettings();

                break;


            default:

                window.location.hash =
                    isAdmin ? "admin" : "home";

                return;

        }

        if (requestId === navigationId) {

            updateNotificationBadge();

            window.scrollTo(0, 0);

        }

    } catch (error) {

        if (requestId !== navigationId) return;

        console.error(error);

        app.classList.remove("detail-mode");

        renderHeader("Eventa");

        renderNavigation(
            isAdmin ? "admin" : "home"
        );

        app.innerHTML = `

            <section class="empty-state">

                <h2>Der opstod en fejl</h2>

                <p>${escapeHTML(error.message)}</p>

                <a
                    href="#${isAdmin ? "admin" : "home"}"
                    class="secondary-button"
                >
                    Tilbage til forsiden
                </a>

            </section>

        `;

    }

}


/* ========================================
   INITIALIZATION
======================================== */

window.addEventListener("hashchange", router);

document.addEventListener("DOMContentLoaded", async () => {

    try {

        await loadCurrentUser();

    } catch (error) {

        console.error(error);

        showToast("Kunne ikke hente brugeroplysninger.");

    }

    await router();

});


/* ========================================
   AUTOMATIC NOTIFICATION CHECK
======================================== */

async function checkForNewNotifications() {

    if (
        currentUser?.role !== "user" ||
        document.hidden
    ) {
        return;
    }

    await refreshNotificationCount();

    const profileNotificationValue = document.querySelector(
        '[data-action="notifications"] .profile-item-value'
    );

    if (profileNotificationValue) {

        profileNotificationValue.textContent =
            unreadNotifications > 0
                ? `${unreadNotifications} ulæste`
                : "";

    }

}


setInterval(() => {

    checkForNewNotifications();

}, 30000);



document.addEventListener(
    "visibilitychange",
    () => {

        if (!document.hidden) {

            checkForNewNotifications();

        }

    }
);