const app = document.querySelector("#app");
const header = document.querySelector("#header");
const navigation = document.querySelector("#navigation");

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
   MOCK DATA
======================================== */

const featuredEvents = [
    {
        id: 1,
        title: "Nikolaj Stokholm",
        location: "Tivoli, København",
        date: "Jan 20 - 18.00",
        price: "Fra 375kr",
        image: "./assets/images/event1.png"
    },
    {
        id: 2,
        title: "Malte Ebert",
        location: "RA, København",
        date: "Nov 27 - 20.00",
        price: "Fra 700kr",
        image: "./assets/images/event2.png"
    }
];

const weekendEvents = [
    {
        id: 3,
        title: "The Minds of 99",
        location: "Parken, København",
        date: "Jun 18 - 20.00",
        price: "Fra 495kr",
        image: "./assets/images/event3.png"
    },
    {
        id: 4,
        title: "Jan Hellesøe – HVEM ER DU?",
        location: "Bremen, København",
        date: "Sep 12 - 19.00",
        price: "425kr",
        image: "./assets/images/event4.png"
    },
    {
        id: 5,
        title: "Kan man tænke sig rask?",
        location: "Nørrebro, København",
        date: "Dec 14 - 19.00",
        price: "Fra 299kr",
        image: "./assets/images/event5.png"
    },
    {
        id: 6,
        title: "Hvad venter os i 2027?",
        location: "DT, København",
        date: "Jan 6 - 19.00",
        price: "329kr",
        image: "./assets/images/event6.png"
    }
];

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

function renderNavigation(activeRoute) {
    navigation.innerHTML = navigationItems.map((item) => {
        const isActive = item.route === activeRoute;

        return `
            <a
                href="#${item.route}"
                class="nav-item ${isActive ? "active" : ""}"
                ${isActive ? 'aria-current="page"' : ""}
            >
                <span class="nav-icon">
                    ${icon(item.icon)}
                </span>
                <span class="nav-label">${item.name}</span>
            </a>
        `;
    }).join("");
}

/* ========================================
   HEADER
======================================== */

function renderHeaderHome() {
    header.innerHTML = `
        <div class="header-content">

            <div class="header-text">
                <h1>Godaften, Navn</h1>

                <button class="city-button" type="button">
                    <span>Udforsk oplevelser i</span>
                    <span class="city-name">København</span>
                    ${icon("lille-pil", "icon-small")}
                </button>
            </div>

            <button
                class="notification-button"
                aria-label="Notifikationer"
                type="button"
            >
                ${icon("notifikation")}
            </button>

        </div>
    `;
}

function renderHeader(title) {
    header.innerHTML = `
        <div class="header-content">
            <div class="header-text">
                <h1>${title}</h1>
            </div>

            <button
                class="notification-button"
                aria-label="Notifikationer"
                type="button"
            >
                ${icon("notifikation")}
            </button>
        </div>
    `;
}

/* ========================================
   COMPONENTS
======================================== */

function renderCategory(name, iconName) {
    return `
        <a href="#explore" class="category-item">
            <div class="category-icon">
                ${icon(iconName)}
            </div>
            <span>${name}</span>
        </a>
    `;
}

function renderEventCard(event) {
    return `
        <article class="event-card">
            <div class="event-card-image-wrapper">
                <img
                    src="${event.image}"
                    alt="${event.title}"
                    class="event-card-image"
                >

                <button
                    class="favorite-button"
                    type="button"
                    aria-label="Tilføj til favoritter"
                >
                    ${icon("likefør")}
                </button>
            </div>

            <div class="event-card-content">
                <h3 class="event-card-title">${event.title}</h3>

                <div class="event-card-meta">
                    <span class="event-meta-item">
                        ${icon("udforsk", "icon-small meta-icon")}
                        ${event.location}
                    </span>

                    <span class="event-meta-item">
                        ${icon("ur", "icon-small meta-icon")}
                        ${event.date}
                    </span>
                </div>

                <p class="event-card-price">
                    ${event.price}
                    <span>/pr. person</span>
                </p>
            </div>
        </article>
    `;
}

function renderEventGrid(events) {
    return `
        <div class="event-grid">
            ${events.map(renderEventCard).join("")}
        </div>
    `;
}

/* ========================================
   VIEWS
======================================== */

function renderHome() {
    renderHeaderHome();

    app.innerHTML = `
        <section class="search-section">
            <form class="search-bar">
                ${icon("search", "icon-medium")}
                <input
                    type="search"
                    placeholder="Søg events, arrangører m.m."
                    aria-label="Søg events"
                >
            </form>

            <button
                class="filter-button"
                type="button"
                aria-label="Filtrer"
            >
                ${icon("filter")}
            </button>
        </section>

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
    `;
}

function renderExplore() {
    renderHeader("Udforsk kategorier");

    app.innerHTML = `
        <section class="section">
            <div class="category-grid">
                ${renderCategory("Musik", "musik")}
                ${renderCategory("Foredrag", "foredrag")}
                ${renderCategory("Comedy", "comedy")}
                ${renderCategory("Udstillinger", "udstillinger")}
            </div>
        </section>

        <section class="section">
            <div class="section-heading">
                <h2>Populære events</h2>
            </div>

            ${renderEventGrid([...featuredEvents, ...weekendEvents])}
        </section>
    `;
}

function renderFavorites() {
    renderHeader("Dine favoritter");
    app.innerHTML = `
        <section class="section empty-state">
            <p>Du har ingen favoritter endnu.</p>
        </section>
    `;
}

function renderTickets() {
    renderHeader("Dine billetter");
    app.innerHTML = `
        <section class="section empty-state">
            <p>Du har ingen billetter endnu.</p>
        </section>
    `;
}

function renderProfile() {
    renderHeader("Profil");
    app.innerHTML = `
        <section class="section empty-state">
            <p>Profilindhold kommer her.</p>
        </section>
    `;
}

function renderNotifications() {
    renderHeader("Notifikationer");
    app.innerHTML = `
        <section class="section empty-state">
            <p>Ingen nye notifikationer.</p>
        </section>
    `;
}

/* ========================================
   ROUTER
======================================== */

const routes = {
    home: renderHome,
    explore: renderExplore,
    favorites: renderFavorites,
    tickets: renderTickets,
    profile: renderProfile,
    notifications: renderNotifications
};

function router() {
    const hash = window.location.hash.slice(1) || "home";
    const route = routes[hash] ? hash : "home";

    routes[route]();
    renderNavigation(route);
    window.scrollTo(0, 0);
}

window.addEventListener("hashchange", router);
document.addEventListener("DOMContentLoaded", router);