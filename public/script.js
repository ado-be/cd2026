// ========================================
// MAPA – Leaflet sa načíta, až keď sa sekcia blíži
// ========================================
const ROUTES = { "10k": "export.gpx", "5k": "export2.gpx" };
const CDN = "https://unpkg.com/";

function loadAsset(tag, path, integrity) {
    return new Promise((resolve, reject) => {
        const el = document.createElement(tag);
        el.integrity = integrity;
        el.crossOrigin = "anonymous";
        el.referrerPolicy = "no-referrer";
        el.onload = resolve;
        el.onerror = () => reject(new Error(`Nenačítané: ${path}`));
        if (tag === "link") {
            el.rel = "stylesheet";
            el.href = CDN + path;
        } else {
            el.src = CDN + path;
        }
        document.head.append(el);
    });
}

function initRouteMap() {
    const el = document.getElementById("leafletMap");
    if (!el) return;

    const buttons = [...document.querySelectorAll("[data-route]")];
    let selected = "10k";
    let draw = null;

    const fail = err => {
        console.error(err);
        el.textContent = "Mapu sa nepodarilo načítať. Skúste obnoviť stránku.";
    };

    buttons.forEach(btn => btn.addEventListener("click", () => {
        selected = btn.dataset.route;
        buttons.forEach(b => b.setAttribute("aria-pressed", String(b === btn)));
        const gpxLink = document.getElementById("gpxLink");
        gpxLink.href = ROUTES[selected];
        gpxLink.download = `cilejkarska-desina-${selected === "10k" ? 10 : 5}km.gpx`;
        draw?.().catch(fail);
    }));

    // Karta disciplíny v úvode rovno vyberie svoju trať
    document.querySelectorAll("[data-pick]").forEach(card => card.addEventListener("click", () => {
        buttons.find(b => b.dataset.route === card.dataset.pick)?.click();
    }));

    async function start() {
        await Promise.all([
            loadAsset("link", "leaflet@1.9.4/dist/leaflet.css", "sha384-sHL9NAb7lN7rfvG5lfHpm643Xkcjzp4jFvuavGOndn6pjVqS6ny56CAt3nsEVT4H"),
            loadAsset("script", "leaflet@1.9.4/dist/leaflet.js", "sha384-cxOPjt7s7Iz04uaHJceBmS+qpjv2JkIHNVcuOrM+YHwZOmJGBXI00mdUXEq65HTH")
        ]);

        const map = L.map(el, { scrollWheelZoom: false, zoomControl: false });
        L.control.zoom({ zoomInTitle: "Priblížiť", zoomOutTitle: "Oddialiť" }).addTo(map);
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 19,
            attribution: "&copy; OpenStreetMap contributors"
        }).addTo(map);
        const layer = L.layerGroup().addTo(map);

        draw = async () => {
            const key = selected;
            const response = await fetch(ROUTES[key]);
            if (!response.ok) throw new Error(`GPX ${response.status}`);
            const gpx = new DOMParser().parseFromString(await response.text(), "application/xml");
            if (key !== selected) return; // medzitým kliknutá druhá trať

            const points = [...gpx.querySelectorAll("trkpt, rtept")]
                .map(p => [Number(p.getAttribute("lat")), Number(p.getAttribute("lon"))]);
            const line = L.polyline(points, { color: "#1d4fd8", weight: 5, lineCap: "round" });
            const pin = L.divIcon({ className: "route-pin", html: "Š", iconSize: [44, 44] });

            layer.clearLayers();
            layer.addLayer(line);
            layer.addLayer(L.marker(points[0], { icon: pin, alt: "Štart a cieľ" }).bindPopup("Štart a cieľ"));
            map.fitBounds(line.getBounds(), { padding: [24, 24], animate: false });
            // trať sa po výbere "prebehne" od štartu do cieľa
            if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
                const path = line.getElement();
                const length = path.getTotalLength();
                path.animate(
                    { strokeDasharray: [`0 ${length}`, `${length} ${length}`] },
                    { duration: 1400, easing: "cubic-bezier(.4, 0, .2, 1)" }
                );
            }
        };
        await draw();
    }

    new IntersectionObserver((entries, observer) => {
        if (!entries.some(e => e.isIntersecting)) return;
        observer.disconnect();
        start().catch(fail);
    }, { rootMargin: "600px" }).observe(el);
}

// ========================================
// GALÉRIA + PREHLIADAČ
// ========================================
// last = posledné číslo fotky (IMG_xxxx), ktoré ešte patrí do skupiny
const GROUPS = [
    { id: "deti", title: "Detské behy", last: 7455 },
    { id: "trat", title: "Na trati 5 a 10 km", last: 7737 },
    { id: "ciel", title: "V cieli", last: Infinity }
];

function initGallery() {
    const gallery = document.getElementById("gallery");
    const photos = window.galleryImages;
    if (!gallery || !Array.isArray(photos) || !photos.length) return;

    const lightbox = document.getElementById("lightbox");
    const lbImg = document.getElementById("lbImg");
    const lbCount = document.getElementById("lbCount");
    const lbDownload = document.getElementById("lbDownload");
    const jump = document.getElementById("galleryJump");
    let current = 0;

    function show(index) {
        current = (index + photos.length) % photos.length;
        lbImg.src = photos[current].src;
        lbImg.alt = `Fotka ${current + 1} z behu`;
        lbCount.textContent = `${current + 1} z ${photos.length}`;
        lbDownload.href = photos[current].src;
    }

    function groupOf(photo) {
        const number = Number(photo.title.match(/\d+/)?.[0] ?? Infinity);
        return GROUPS.find(g => number <= g.last);
    }

    function createTile(photo, index) {
        const tile = document.createElement("button");
        tile.type = "button";
        tile.className = "tile";
        const img = document.createElement("img");
        img.loading = "lazy"; // musí byť pred src
        img.alt = `Zväčšiť fotku ${index + 1}`;
        img.src = photo.src;
        tile.append(img);
        tile.addEventListener("click", () => {
            show(index);
            lightbox.showModal();
        });
        return tile;
    }

    const parts = [];
    for (const group of GROUPS) {
        const tiles = photos.flatMap((photo, index) => groupOf(photo) === group ? [createTile(photo, index)] : []);
        if (!tiles.length) continue;

        const link = document.createElement("a");
        link.className = "link";
        link.href = `#${group.id}`;
        link.textContent = group.title;
        jump.append(link);

        const heading = document.createElement("h2");
        heading.id = group.id;
        heading.textContent = group.title;
        const grid = document.createElement("div");
        grid.className = "gallery__grid";
        grid.dataset.group = group.id;
        grid.append(...tiles);
        parts.push(heading, grid);
    }
    gallery.replaceChildren(...parts);

    document.getElementById("lbClose").addEventListener("click", () => lightbox.close());
    document.getElementById("lbNext").addEventListener("click", () => show(current + 1));
    document.getElementById("lbPrev").addEventListener("click", () => show(current - 1));
    lightbox.addEventListener("click", e => {
        if (e.target.id === "lbStage") lightbox.close();
    });
    lightbox.addEventListener("keydown", e => {
        if (e.key === "ArrowRight") show(current + 1);
        if (e.key === "ArrowLeft") show(current - 1);
    });

    // Na dotykovom displeji sa fotky prepínajú potiahnutím
    const stage = document.getElementById("lbStage");
    let startX = null;
    stage.addEventListener("pointerdown", e => {
        startX = e.pointerType === "touch" && e.isPrimary ? e.clientX : null;
    });
    stage.addEventListener("pointercancel", () => { startX = null; });
    stage.addEventListener("pointerup", e => {
        if (startX === null) return;
        const moved = e.clientX - startX;
        startX = null;
        if (Math.abs(moved) > 48) show(current + (moved < 0 ? 1 : -1));
    });

    // Odkaz z úvodu: gallery.html#IMG_7472 otvorí danú fotku
    const linked = photos.findIndex(p => p.title === location.hash.slice(1));
    if (linked >= 0) {
        show(linked);
        lightbox.showModal();
    }
}

// V menu je podčiarknutá sekcia, ktorá je práve na obrazovke
function initNavCurrent() {
    const links = [...document.querySelectorAll('.nav__link[href^="#"]')];
    const observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
            const link = links.find(l => l.hash === `#${entry.target.id}`);
            if (entry.isIntersecting) link.setAttribute("aria-current", "true");
            else link.removeAttribute("aria-current");
        }
    }, { rootMargin: "-45% 0px -54% 0px" });
    links.forEach(l => observer.observe(document.querySelector(l.hash)));
}

initRouteMap();
initGallery();
initNavCurrent();
