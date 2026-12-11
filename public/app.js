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