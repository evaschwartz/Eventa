import { apiRequest } from "./auth.js";

/* ========================================
   FETCH EVENTS
======================================== */

export async function getEvents(status = "upcoming") {

    const response = await fetch(
        `/api/events?status=${encodeURIComponent(status)}`
    );

    if (!response.ok) {

        throw new Error(
            "Kunne ikke hente events."
        );

    }

    return await response.json();

}


/* ========================================
   FETCH SINGLE EVENT
======================================== */

export async function getEvent(id) {

    const response = await fetch(
        `/api/events/${encodeURIComponent(id)}`
    );

    if (!response.ok) {

        throw new Error(
            "Kunne ikke hente eventet."
        );

    }

    return await response.json();

}


/* ========================================
   FORMAT EVENT DATE
======================================== */

export function formatDate(dateString) {

    const date = new Date(dateString);

    const formattedDate = date.toLocaleDateString(
        "da-DK",
        {
            day: "numeric",
            month: "short",
            timeZone: "Europe/Copenhagen"
        }
    );

    const formattedTime = date.toLocaleTimeString(
        "da-DK",
        {
            hour: "2-digit",
            minute: "2-digit",
            timeZone: "Europe/Copenhagen"
        }
    );

    return `${formattedDate} - ${formattedTime}`;

}


/* ========================================
   FORMAT EVENT PRICE
======================================== */

export function formatPrice(event) {

    if (event.price === 0) {

        return "Gratis";

    }

    const prefix = event.price_from ? "Fra " : "";

    return `${prefix}${event.price}kr`;

}


/* ========================================
   FORMAT EVENT CARD DATA
======================================== */

export function formatEventCard(event) {

    return {

        ...event,

        location: `${event.location}, ${event.city}`,

        date: formatDate(event.event_date),

        price: formatPrice(event),

        image: event.image
            ? `./assets/images/${event.image}`
            : ""

    };

}

/* ========================================
   FAVORITES
======================================== */

export async function getFavorites() {

    return await apiRequest("/api/favorites");

}


export async function addFavorite(eventId) {

    return await apiRequest(
        `/api/favorites/${eventId}`,
        "POST"
    );

}


export async function removeFavorite(eventId) {

    return await apiRequest(
        `/api/favorites/${eventId}`,
        "DELETE"
    );

}


/* ========================================
   REGISTRATIONS
======================================== */

export async function getRegistrations() {

    return await apiRequest("/api/registrations");

}


export async function registerEvent(eventId) {

    return await apiRequest(
        `/api/registrations/${eventId}`,
        "POST"
    );

}


export async function cancelRegistration(eventId) {

    return await apiRequest(
        `/api/registrations/${eventId}`,
        "DELETE"
    );

}