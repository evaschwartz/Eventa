import {
    apiRequest,
    currentUser,
    escapeHTML
} from "./auth.js";

import {
    getEvent,
    formatDate
} from "./events.js";


/* ========================================
   DOM ELEMENTS
======================================== */

const app = document.querySelector("#app");

const header = document.querySelector("#header");

let adminContext = null;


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
   ADMIN NAVIGATION
======================================== */

export const adminNavigationItems = [

    {
        name: "Overblik",
        route: "admin",
        icon: "dashboard"
    },

    {
        name: "Events",
        route: "admin-events",
        icon: "calendar"
    },

    {
        name: "Brugere",
        route: "admin-users",
        icon: "users"
    },

    {
        name: "Profil",
        route: "profile",
        icon: "profil"
    }

];


/* ========================================
   ADMIN HEADER
======================================== */

function renderAdminHeader(title, subtitle = "") {

    header.hidden = false;

    header.innerHTML = `

        <div class="header-content">

            <div class="header-text">

                <h1>${escapeHTML(title)}</h1>

                ${subtitle ? `
                    <p>${escapeHTML(subtitle)}</p>
                ` : ""}

            </div>

            <div class="admin-header-icon">
                ${icon("dashboard")}
            </div>

        </div>

    `;

}


/* ========================================
   ADMIN COMPONENTS
======================================== */

function renderStat(title, value, iconName) {

    return `

        <article class="admin-stat">

            ${icon(iconName)}

            <strong>
                ${Number(value).toLocaleString("da-DK")}
            </strong>

            <span>${title}</span>

        </article>

    `;

}


function renderCreateButton() {

    return `

        <a
            href="#admin-event-form"
            class="primary-button admin-create-button"
        >

            ${icon("plus", "icon-medium")}

            Opret nyt event

        </a>

    `;

}


function renderAdminEmpty(message) {

    return `

        <div class="admin-empty">

            <p>${escapeHTML(message)}</p>

        </div>

    `;

}


/* ========================================
   ADMIN EVENT CARD
======================================== */

function renderAdminEventCard(event) {

    const eventId = Number(event.id);

    const image = event.image
        ? `./assets/images/${escapeHTML(event.image)}`
        : "";


    let status = "Åben for tilmelding";

    let statusClass = "open";


    if (event.is_past) {

        status = "Tidligere event";
        statusClass = "closed";

    } else if (event.available_spots <= 0) {

        status = "Udsolgt";
        statusClass = "closed";

    } else if (!event.registration_open) {

        status = "Tilmelding lukket";
        statusClass = "closed";

    }


    return `

        <article class="admin-event-card">

            <div class="admin-event-main">

                <div class="admin-event-image">

                    ${image ? `
                        <img
                            src="${image}"
                            alt="${escapeHTML(event.title)}"
                        >
                    ` : icon("calendar")}

                </div>

                <div class="admin-event-info">

                    <h3>${escapeHTML(event.title)}</h3>

                    <p>
                        ${escapeHTML(event.category)}
                        ·
                        ${escapeHTML(event.city)}
                    </p>

                    <p>
                        ${escapeHTML(formatDate(event.event_date))}
                    </p>

                </div>

            </div>


            <div class="admin-event-status">

                <span class="admin-status ${statusClass}">
                    ${status}
                </span>

                <span>
                    ${event.participant_count}
                    /
                    ${event.max_participants} tilmeldte
                </span>

            </div>


            <div class="admin-event-actions">

                <a
                    href="#event?id=${eventId}"
                    class="admin-action-button"
                >

                    Vis event

                </a>

                <a
                    href="#admin-event-form?id=${eventId}"
                    class="admin-action-button"
                >

                    ${icon("edit", "icon-small")}

                    Rediger

                </a>

                <button
                    class="admin-action-button danger"
                    data-admin-action="delete-event"
                    data-id="${eventId}"
                    type="button"
                >

                    ${icon("trash", "icon-small")}

                    Slet

                </button>

            </div>

        </article>

    `;

}


/* ========================================
   ADMIN DASHBOARD
======================================== */

async function renderDashboard(context) {

    const [stats, events] = await Promise.all([

        apiRequest("/api/admin/dashboard"),

        apiRequest("/api/admin/events")

    ]);


    if (!context.isCurrent()) return;


    renderAdminHeader(

        "Administration",

        `Velkommen tilbage, ${currentUser.name}`

    );


    app.innerHTML = `

        <section class="admin-view">

            <div class="admin-stats-grid">

                ${renderStat(
                    "Events",
                    stats.events,
                    "calendar"
                )}

                ${renderStat(
                    "Brugere",
                    stats.users,
                    "users"
                )}

                ${renderStat(
                    "Tilmeldinger",
                    stats.registrations,
                    "billetter"
                )}

                ${renderStat(
                    "Ledige pladser",
                    stats.availableSpots,
                    "check"
                )}

            </div>


            ${renderCreateButton()}


            <section class="section">

                <div class="section-heading">

                    <h2>Administrer events</h2>

                    <a href="#admin-events">
                        Se alle
                    </a>

                </div>


                <div class="admin-event-list">

                    ${events.length

                        ? events
                            .slice(0, 3)
                            .map(renderAdminEventCard)
                            .join("")

                        : renderAdminEmpty(
                            "Der er ingen events endnu."
                        )

                    }

                </div>

            </section>

        </section>

    `;

}


/* ========================================
   ADMIN EVENTS VIEW
======================================== */

async function renderAdminEvents(context) {

    const events = await apiRequest(
        "/api/admin/events"
    );

    if (!context.isCurrent()) return;


    renderAdminHeader("Administrer events");


    app.innerHTML = `

        <section class="admin-view">

            <div class="admin-search">

                ${icon("search", "icon-medium")}

                <input
                    type="search"
                    id="admin-event-search"
                    placeholder="Søg efter events..."
                    aria-label="Søg efter events"
                >

            </div>


            ${renderCreateButton()}


            <div class="admin-list-heading">

                <h2>Alle events</h2>

                <span id="admin-event-count">
                    ${events.length} events
                </span>

            </div>


            <div
                class="admin-event-list"
                id="admin-event-list"
            >

                ${events.length

                    ? events.map(renderAdminEventCard).join("")

                    : renderAdminEmpty(
                        "Der er ingen events endnu."
                    )

                }

            </div>

        </section>

    `;


    const search = document.querySelector(
        "#admin-event-search"
    );

    const list = document.querySelector(
        "#admin-event-list"
    );

    const count = document.querySelector(
        "#admin-event-count"
    );


    search.addEventListener("input", () => {

        const query = search.value.toLowerCase().trim();


        const filtered = events.filter(event => {

            return [
                event.title,
                event.category,
                event.location,
                event.city
            ].some(value =>

                String(value)
                    .toLowerCase()
                    .includes(query)

            );

        });


        count.textContent = `${filtered.length} events`;


        list.innerHTML = filtered.length

            ? filtered.map(renderAdminEventCard).join("")

            : renderAdminEmpty(
                "Ingen events matcher din søgning."
            );

    });

}


/* ========================================
   DATE FORMATTING FOR INPUTS
======================================== */

function toLocalDateTime(value) {

    if (!value) return "";


    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "";


    const pad = number => String(number).padStart(2, "0");


    return (
        `${date.getFullYear()}-` +
        `${pad(date.getMonth() + 1)}-` +
        `${pad(date.getDate())}T` +
        `${pad(date.getHours())}:` +
        `${pad(date.getMinutes())}`
    );

}


/* ========================================
   IMAGE UPLOAD
======================================== */

async function uploadImage(file) {

    const allowedTypes = [
        "image/png",
        "image/jpeg",
        "image/webp"
    ];


    if (!allowedTypes.includes(file.type)) {

        throw new Error(
            "Vælg et billede i PNG, JPG eller WebP."
        );

    }


    if (file.size > 5 * 1024 * 1024) {

        throw new Error(
            "Billedet må maksimalt fylde 5 MB."
        );

    }


    const response = await fetch(

        "/api/admin/upload",

        {
            method: "POST",

            credentials: "same-origin",

            headers: {
                "Content-Type": file.type
            },

            body: file
        }

    );


    const result = await response.json();


    if (!response.ok) {

        throw new Error(
            result.message || "Billedet kunne ikke uploades."
        );

    }


    return result.image;

}


/* ========================================
   CREATE / EDIT EVENT VIEW
======================================== */

async function renderEventForm(params, context) {

    const id = Number(params.get("id"));

    const isEdit = Number.isSafeInteger(id) && id > 0;


    const event = isEdit

        ? await getEvent(id)

        : {
            title: "",
            description: "",
            category: "Musik",
            location: "",
            city: "København",
            event_date: "",
            registration_deadline: "",
            max_participants: 100,
            price: 0,
            price_from: 0,
            image: ""
        };


    if (!context.isCurrent()) return;


    renderAdminHeader(

        isEdit ? "Rediger event" : "Opret event"

    );


    const categories = [
        "Musik",
        "Comedy",
        "Foredrag",
        "Udstillinger"
    ];


    app.innerHTML = `

        <section class="admin-view">

            <a href="#admin-events" class="admin-back-link">

                ${icon("arrow", "icon-small")}

                Tilbage til events

            </a>


            <form
                id="admin-event-form"
                class="admin-form auth-form"
            >


                <div class="admin-form-section">

                    <h2>Eventbillede</h2>


                    <label class="admin-upload">

                        <div
                            id="admin-image-preview"
                            class="admin-image-preview"
                        >

                            ${event.image ? `

                                <img
                                    src="./assets/images/${escapeHTML(event.image)}"
                                    alt="Eventbillede"
                                >

                            ` : `

                                ${icon("upload", "icon-large")}

                                <strong>Upload eventbillede</strong>

                                <span>PNG, JPG eller WebP · Maks. 5 MB</span>

                            `}

                        </div>


                        <input
                            type="file"
                            name="image"
                            accept="image/png,image/jpeg,image/webp"
                        >

                    </label>

                </div>


                <div class="admin-form-section">

                    <h2>Eventinformation</h2>


                    <label>

                        Eventtitel

                        <input
                            type="text"
                            name="title"
                            value="${escapeHTML(event.title)}"
                            placeholder="Indtast eventtitel"
                            maxlength="150"
                            required
                        >

                    </label>


                    <label>

                        Beskrivelse

                        <textarea
                            name="description"
                            placeholder="Beskriv eventet..."
                            rows="5"
                            maxlength="10000"
                            required
                        >${escapeHTML(event.description)}</textarea>

                    </label>


                    <label>

                        Kategori

                        <select name="category" required>

                            ${categories.map(category => `

                                <option
                                    value="${category}"
                                    ${event.category === category
                                        ? "selected"
                                        : ""}
                                >
                                    ${category}
                                </option>

                            `).join("")}

                        </select>

                    </label>

                </div>


                <div class="admin-form-section">

                    <h2>Lokation</h2>


                    <label>

                        Eventsted

                        <input
                            type="text"
                            name="location"
                            placeholder="F.eks. Tivoli"
                            value="${escapeHTML(event.location)}"
                            maxlength="200"
                            required
                        >

                    </label>


                    <label>

                        By

                        <input
                            type="text"
                            name="city"
                            value="${escapeHTML(event.city)}"
                            maxlength="100"
                            required
                        >

                    </label>

                </div>


                <div class="admin-form-section">

                    <h2>Dato og tilmelding</h2>


                    <label>

                        Dato og tidspunkt

                        <input
                            type="datetime-local"
                            name="event_date"
                            value="${toLocalDateTime(event.event_date)}"
                            required
                        >

                    </label>


                    <label>

                        Tilmeldingsfrist

                        <input
                            type="datetime-local"
                            name="registration_deadline"
                            value="${toLocalDateTime(event.registration_deadline)}"
                            required
                        >

                    </label>


                    <label>

                        Maks. antal deltagere

                        <input
                            type="number"
                            name="max_participants"
                            min="1"
                            step="1"
                            value="${event.max_participants}"
                            required
                        >

                    </label>

                </div>


                <div class="admin-form-section">

                    <h2>Pris</h2>


                    <label>

                        Pris pr. person (DKK)

                        <input
                            type="number"
                            name="price"
                            min="0"
                            step="1"
                            value="${event.price}"
                            required
                        >

                    </label>


                    <label class="admin-checkbox">

                        <input
                            type="checkbox"
                            name="price_from"
                            ${event.price_from ? "checked" : ""}
                        >

                        <span>Vis prisen som en fra-pris</span>

                    </label>

                </div>


                <p class="form-error" role="alert" hidden></p>


                <button type="submit" class="primary-button">

                    ${icon("check", "icon-medium")}

                    ${isEdit ? "Gem ændringer" : "Opret event"}

                </button>


                <a
                    href="#admin-events"
                    class="secondary-button"
                >

                    Annuller

                </a>

            </form>

        </section>

    `;


    const form = document.querySelector(
        "#admin-event-form"
    );

    const fileInput = form.querySelector('[name="image"]');

    const preview = document.querySelector(
        "#admin-image-preview"
    );


    /* Preview selected image */

    fileInput.addEventListener("change", () => {

        const file = fileInput.files[0];

        if (!file) return;


        const image = document.createElement("img");

        const url = URL.createObjectURL(file);

        image.src = url;

        image.alt = "Valgt eventbillede";

        image.onload = () => URL.revokeObjectURL(url);

        image.onerror = () => URL.revokeObjectURL(url);


        preview.replaceChildren(image);

    });


    /* Save event */

    form.addEventListener("submit", async submitEvent => {

        submitEvent.preventDefault();


        const data = new FormData(form);

        const errorMessage = form.querySelector(".form-error");

        const button = form.querySelector('[type="submit"]');


        button.disabled = true;

        errorMessage.hidden = true;


        try {

            const eventDate = new Date(
                data.get("event_date")
            );

            const deadline = new Date(
                data.get("registration_deadline")
            );


            if (
                !Number.isFinite(eventDate.getTime()) ||
                !Number.isFinite(deadline.getTime()) ||
                deadline >= eventDate
            ) {

                throw new Error(
                    "Tilmeldingsfristen skal være før eventstart."
                );

            }


            let image = event.image || "";


            const selectedImage = fileInput.files[0];


            if (selectedImage) {

                image = await uploadImage(selectedImage);

            }


            const eventData = {

                title: data.get("title"),

                description: data.get("description"),

                category: data.get("category"),

                location: data.get("location"),

                city: data.get("city"),

                event_date: eventDate.toISOString(),

                registration_deadline: deadline.toISOString(),

                max_participants: Number(
                    data.get("max_participants")
                ),

                price: Number(data.get("price")),

                price_from: data.has("price_from"),

                image

            };


            const result = await apiRequest(

                isEdit

                    ? `/api/admin/events/${id}`

                    : "/api/admin/events",

                isEdit ? "PUT" : "POST",

                eventData

            );


            context.showToast(result.message);


            if (context.isCurrent()) {

                window.location.hash = "admin-events";

            }


        } catch (error) {

            errorMessage.textContent = error.message;

            errorMessage.hidden = false;


        } finally {

            button.disabled = false;

        }

    });

}


/* ========================================
   USER COMPONENT
======================================== */

function getInitials(name) {

    return String(name)

        .trim()

        .split(/\s+/)

        .slice(0, 2)

        .map(part => part[0] || "")

        .join("")

        .toUpperCase();

}


function renderAdminUserCard(user) {

    return `

        <a
            href="#admin-user?id=${Number(user.id)}"
            class="admin-user-card"
        >

            <div class="admin-user-avatar">

                ${escapeHTML(getInitials(user.name))}

            </div>


            <div class="admin-user-info">

                <h3>${escapeHTML(user.name)}</h3>

                <p>${escapeHTML(user.email)}</p>

                <span>
                    ${user.registration_count} tilmeldinger
                </span>

            </div>


            ${icon("arrow", "icon-small")}

        </a>

    `;

}


/* ========================================
   ADMIN USERS VIEW
======================================== */

async function renderAdminUsers(context) {

    const users = await apiRequest(
        "/api/admin/users"
    );


    if (!context.isCurrent()) return;


    renderAdminHeader("Registrerede brugere");


    app.innerHTML = `

        <section class="admin-view">

            <div class="admin-search">

                ${icon("search", "icon-medium")}

                <input
                    type="search"
                    id="admin-user-search"
                    placeholder="Søg efter brugere..."
                    aria-label="Søg efter brugere"
                >

            </div>


            <div class="admin-list-heading">

                <h2>Alle brugere</h2>

                <span id="admin-user-count">
                    ${users.length} brugere
                </span>

            </div>


            <div
                class="admin-user-list"
                id="admin-user-list"
            >

                ${users.length

                    ? users.map(renderAdminUserCard).join("")

                    : renderAdminEmpty(
                        "Der er ingen registrerede brugere endnu."
                    )

                }

            </div>

        </section>

    `;


    const search = document.querySelector(
        "#admin-user-search"
    );

    const list = document.querySelector(
        "#admin-user-list"
    );

    const count = document.querySelector(
        "#admin-user-count"
    );


    search.addEventListener("input", () => {

        const query = search.value.toLowerCase().trim();


        const filtered = users.filter(user =>

            user.name.toLowerCase().includes(query) ||

            user.email.toLowerCase().includes(query)

        );


        count.textContent = `${filtered.length} brugere`;


        list.innerHTML = filtered.length

            ? filtered.map(renderAdminUserCard).join("")

            : renderAdminEmpty(
                "Ingen brugere matcher din søgning."
            );

    });

}


/* ========================================
   ADMIN USER DETAILS
======================================== */

async function renderAdminUser(params, context) {

    const userId = Number(params.get("id"));


    if (!Number.isSafeInteger(userId) || userId < 1) {

        throw new Error("Ugyldig bruger.");

    }


    const { user, registrations } = await apiRequest(
        `/api/admin/users/${userId}`
    );


    if (!context.isCurrent()) return;


    renderAdminHeader("Brugeroplysninger");


    app.innerHTML = `

        <section class="admin-view">

            <a href="#admin-users" class="admin-back-link">

                ${icon("arrow", "icon-small")}

                Tilbage til brugere

            </a>


            <div class="profile-card">

                <div class="profile-avatar">

                    ${escapeHTML(getInitials(user.name))}

                </div>


                <div class="profile-card-info">

                    <h2>${escapeHTML(user.name)}</h2>

                    <p>${escapeHTML(user.email)}</p>

                </div>

            </div>


            <section class="section">

                <div class="section-heading">

                    <h2>Brugerinformation</h2>

                </div>


                <div class="admin-information-card">

                    <div class="detail-info-row">

                        <span>Bruger-ID</span>

                        <strong>${user.id}</strong>

                    </div>

                    <div class="detail-info-row">

                        <span>Rolle</span>

                        <strong>Registreret bruger</strong>

                    </div>

                    <div class="detail-info-row">

                        <span>Tilmeldinger</span>

                        <strong>${registrations.length}</strong>

                    </div>

                </div>

            </section>


            <section class="section">

                <div class="section-heading">

                    <h2>Tilmeldte events</h2>

                </div>


                <div class="admin-event-list">

                    ${registrations.length

                        ? registrations.map(event => `

                            <article class="admin-event-card">

                                <div class="admin-event-main">

                                    <div class="admin-event-image">

                                        ${event.image ? `

                                            <img
                                                src="./assets/images/${escapeHTML(event.image)}"
                                                alt=""
                                            >

                                        ` : icon("calendar")}

                                    </div>


                                    <div class="admin-event-info">

                                        <h3>
                                            ${escapeHTML(event.title)}
                                        </h3>

                                        <p>
                                            ${escapeHTML(
                                                formatDate(event.event_date)
                                            )}
                                        </p>

                                        <p>
                                            ${escapeHTML(event.location)}
                                        </p>

                                    </div>

                                </div>


                                <button

                                    type="button"

                                    class="admin-action-button danger full-width"

                                    data-admin-action="delete-registration"

                                    data-id="${event.registration_id}"

                                >

                                    ${icon("trash", "icon-small")}

                                    Fjern tilmelding

                                </button>

                            </article>

                        `).join("")

                        : renderAdminEmpty(
                            "Brugeren har ingen tilmeldinger."
                        )

                    }

                </div>

            </section>

        </section>

    `;

}


/* ========================================
   ADMIN ACTION HANDLER
======================================== */

app.addEventListener("click", async event => {

    const button = event.target.closest(
        "[data-admin-action]"
    );


    if (!button || button.disabled) return;


    if (currentUser?.role !== "admin") return;


    const action = button.dataset.adminAction;

    const id = Number(button.dataset.id);

    const context = adminContext;


    if (!context?.isCurrent()) return;


    if (!Number.isSafeInteger(id) || id < 1) return;


    event.preventDefault();


    button.disabled = true;


    try {

        if (action === "delete-event") {

            const confirmed = window.confirm(

                "Vil du slette dette event? Alle tilmeldinger til eventet bliver også fjernet."

            );


            if (!confirmed) return;


            const result = await apiRequest(

                `/api/admin/events/${id}`,

                "DELETE"

            );


            context.showToast(result.message);

        }


        else if (action === "delete-registration") {

            const confirmed = window.confirm(

                "Vil du fjerne brugerens tilmelding til dette event?"

            );


            if (!confirmed) return;


            const result = await apiRequest(

                `/api/admin/registrations/${id}`,

                "DELETE"

            );


            context.showToast(result.message);

        }


        else {

            return;

        }


        if (context.isCurrent()) {

            await context.refresh();

        }


    } catch (error) {

        context.showToast(error.message);


    } finally {

        button.disabled = false;

    }

});


/* ========================================
   ADMIN ROUTER
======================================== */

export async function renderAdmin(
    route,
    params,
    context
) {

    if (currentUser?.role !== "admin") {

        throw new Error(
            "Du har ikke administratoradgang."
        );

    }


    adminContext = context;


    switch (route) {

        case "admin":

            await renderDashboard(context);

            break;


        case "admin-events":

            await renderAdminEvents(context);

            break;


        case "admin-event-form":

            await renderEventForm(params, context);

            break;


        case "admin-users":

            await renderAdminUsers(context);

            break;


        case "admin-user":

            await renderAdminUser(params, context);

            break;


        default:

            await renderDashboard(context);

            break;

    }

}