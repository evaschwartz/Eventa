/* ========================================
   API REQUEST
======================================== */

export async function apiRequest(url, method = "GET", data) {

    const options = {
        method,
        credentials: "same-origin"
    };

    if (data !== undefined) {

        options.headers = {
            "Content-Type": "application/json"
        };

        options.body = JSON.stringify(data);

    }

    const response = await fetch(url, options);

    const result = await response.json();

    if (!response.ok) {
        throw new Error(
            result.message || "Der opstod en fejl."
        );
    }

    return result;

}


/* ========================================
   CURRENT USER
======================================== */

export let currentUser = null;


export async function loadCurrentUser() {

    const result = await apiRequest("/api/auth/me");

    currentUser = result.user;

    return currentUser;

}


/* ========================================
   REGISTER
======================================== */

export async function registerUser(name, email, password) {

    const result = await apiRequest(
        "/api/auth/register",
        "POST",
        { name, email, password }
    );

    currentUser = result.user;

    return currentUser;

}


/* ========================================
   LOGIN
======================================== */

export async function loginUser(email, password) {

    const result = await apiRequest(
        "/api/auth/login",
        "POST",
        { email, password }
    );

    currentUser = result.user;

    return currentUser;

}


/* ========================================
   LOGOUT
======================================== */

export async function logoutUser() {

    await apiRequest(
        "/api/auth/logout",
        "POST"
    );

    currentUser = null;

}


/* ========================================
   UPDATE PROFILE
======================================== */

export async function updateProfile(name) {

    const result = await apiRequest(
        "/api/auth/profile",
        "PATCH",
        { name }
    );

    currentUser = result.user;

    return currentUser;

}


/* ========================================
   ESCAPE HTML
======================================== */

export function escapeHTML(value) {

    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");

}