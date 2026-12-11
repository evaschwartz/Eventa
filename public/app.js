/* ========================================
   DOM ELEMENTS
======================================== */

const app = document.querySelector("#app");
const header = document.querySelector("#header");
const navigation = document.querySelector("#navigation");


/* ========================================
   ICON COMPONENT
======================================== */

export function icon(name, className = "") {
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
   NAVIGATION
======================================== */

const navigationItems = [
    {
        name: "Hjem",
        route: "home",
        icon: "hjem"
    },
    {
        name: "Udforsk",
        route: "explore",
        icon: "udforsk"
    },
    {
        name: "Favoritter",
        route: "favorites",
        icon: "favorit"
    },
    {
        name: "Billetter",
        route: "tickets",
        icon: "billetter"
    },
    {
        name: "Profil",
        route: "profile",
        icon: "profil"
    }
];


function renderNavigation(activeRoute) {

    navigation.innerHTML = navigationItems.map(item => {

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

function renderHeader(title, subtitle = "") {

    header.innerHTML = `
        <div class="header-content">

            <div class="header-text">
                <h1>${title}</h1>

                ${subtitle ? `<p>${subtitle}</p>` : ""}
            </div>

            <a
                href="#notifications"
                class="notification-button"
                aria-label="Notifikationer"
            >
                ${icon("notifikation")}
            </a>

        </div>
    `;

}


/* ========================================
   HOME VIEW
======================================== */

function renderHome() {

    renderHeader(
        "Velkommen til Eventa",
        "Find oplevelser i nærheden af dig"
    );

    app.innerHTML = `
        <section class="search-section">

            <form class="search-bar" id="home-search">

                ${icon("search", "icon-medium")}

                <input
                    type="search"
                    name="query"
                    aria-label="Søg efter events"
                    placeholder="Søg events, arrangører m.m."
                >

            </form>

            <button
                class="filter-button"
                aria-label="Filtrer events"
                type="button"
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

            <div id="recommended-events"></div>

        </section>

        <section class="section">

            <div class="section-heading">
                <h2>Det sker i weekenden</h2>
                <a href="#explore">Se alle</a>
            </div>

            <div id="weekend-events"></div>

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
   EXPLORE VIEW
======================================== */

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

        <section id="explore-events"></section>
    `;

}


/* ========================================
   FAVORITES VIEW
======================================== */

function renderFavorites() {

    renderHeader("Dine favoritter");

    app.innerHTML = `
        <section id="favorite-events"></section>
    `;

}


/* ========================================
   TICKETS VIEW
======================================== */

function renderTickets() {

    renderHeader("Dine billetter");

    app.innerHTML = `
        <section id="user-tickets"></section>
    `;

}


/* ========================================
   PROFILE VIEW
======================================== */

function renderProfile() {

    renderHeader("Profil");

    app.innerHTML = `
        <section id="user-profile"></section>
    `;

}


/* ========================================
   NOTIFICATIONS VIEW
======================================== */

function renderNotifications() {

    renderHeader("Notifikationer");

    app.innerHTML = `
        <section id="user-notifications"></section>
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

    const hash = window.location.hash.slice(1);
    const route = hash.split("?")[0] || "home";

    const renderView = routes[route] || renderHome;

    renderView();

    renderNavigation(routes[route] ? route : "home");

    window.scrollTo(0, 0);

}


/* ========================================
   INITIALIZATION
======================================== */

window.addEventListener("hashchange", router);

document.addEventListener("DOMContentLoaded", router);