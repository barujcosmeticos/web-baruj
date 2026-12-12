/* ==========================================================================
   Servidor de Baruj Cosmetics
   --------------------------------------------------------------------------
   Sitio multipágina + administración con cuenta inicial y conexión al panel
   de Conecta2 (logo y color principal). El PDF del catálogo se genera en el
   servidor con Chromium (puppeteer-core); el resto no usa dependencias.

   Variables de entorno:
   - PORT           puerto (por defecto 3000)
   - DATA_DIR       carpeta de datos persistentes (por defecto ./datos)
   - CHROMIUM_PATH  navegador para el PDF (por defecto /usr/bin/chromium-browser)
   ========================================================================== */

"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const PUERTO = Number(process.env.PORT || 3000);
const RAIZ = __dirname;
const VISTAS = path.join(RAIZ, "servidor", "vistas");
const DATOS_DIR = process.env.DATA_DIR || path.join(RAIZ, "datos");
const ARCHIVO_DATOS = path.join(DATOS_DIR, "baruj.json");
const COOKIE = "baruj_sesion";
const DURACION = 8 * 60 * 60 * 1000;
const MAX_LOGO = 3 * 1024 * 1024;
const MAX_HERO = 10 * 1024 * 1024;
const UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

// Versión de los archivos estáticos para romper la caché al desplegar.
const VERSION =
  (() => {
    const archivos = [
      "css/estilos.css",
      "css/admin.css",
      "css/pdf.css",
      "js/productos.js",
      "js/efectos.js",
      "js/app.js",
      "js/admin.js",
      "js/pdf-categoria.js",
      "js/pdf-render.js",
    ];
    let marca = 0;
    for (const archivo of archivos) {
      try {
        marca = Math.max(marca, fs.statSync(path.join(RAIZ, archivo)).mtimeMs);
      } catch (_) {}
    }
    return String(Math.round(marca));
  })();

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
};

const IMAGENES = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

const NAV = [
  ["/", "Inicio"],
  ["/productos", "Productos"],
  ["/nosotros", "Nosotros"],
  ["/contacto", "Contacto"],
];

const CATEGORIAS_DEFECTO = [
  { id: "belleza", nombre: "Belleza", detalle: "Todo para tu cabello", icono: "tijeras" },
  { id: "unas", nombre: "Uñas", detalle: "Detalles que enamoran", icono: "esmalte" },
  { id: "cosmeticos", nombre: "Cosméticos", detalle: "Resalta tu belleza", icono: "labial" },
  { id: "fibras", nombre: "Kanekalon", detalle: "Calidad profesional", icono: "fibra" },
];

const MAX_CATEGORIA = 8 * 1024 * 1024;
const MAX_FOTO_PRODUCTO = 6 * 1024 * 1024;

const FLOR = `<svg class="marca__flor" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
          <g fill="none" stroke="currentColor" stroke-width="1.2">
            <circle cx="16" cy="8" r="5"/><circle cx="23.5" cy="13.5" r="5"/>
            <circle cx="20.6" cy="22.4" r="5"/><circle cx="11.4" cy="22.4" r="5"/>
            <circle cx="8.5" cy="13.5" r="5"/><circle cx="16" cy="16" r="2.4" fill="currentColor"/>
          </g>
        </svg>`;

const CHISPAS = `<span class="chispa chispa--1"></span>
          <span class="chispa chispa--2"></span>
          <span class="chispa chispa--3"></span>`;

const COLLAGE_ARCOS = `<div class="collage" aria-hidden="true">
          <div class="collage__tile collage__tile--a">
            <svg class="collage__dibujo" viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" focusable="false">
              <g fill="none" stroke="#a8792f" stroke-opacity=".6" stroke-width="1.35" stroke-linecap="round">
                <path d="M20 410c-28-70 30-105 2-175s30-105 2-175"/>
                <path d="M55 410c-28-70 30-105 2-175s30-105 2-175"/>
                <path d="M90 410c-28-70 30-105 2-175s30-105 2-175"/>
                <path d="M125 410c-28-70 30-105 2-175s30-105 2-175"/>
                <path d="M160 410c-28-70 30-105 2-175s30-105 2-175"/>
                <path d="M195 410c-28-70 30-105 2-175s30-105 2-175"/>
                <path d="M230 410c-28-70 30-105 2-175s30-105 2-175"/>
                <path d="M265 410c-28-70 30-105 2-175s30-105 2-175"/>
                <path d="M300 410c-28-70 30-105 2-175s30-105 2-175"/>
              </g>
            </svg>
          </div>
          <div class="collage__tile collage__tile--b">
            <svg class="collage__dibujo" viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" focusable="false">
              <g fill="none" stroke="#f3d9a4" stroke-opacity=".75" stroke-width="1.5" stroke-linecap="round">
                <path d="M60 90c30-22 60 22 90 0s60 22 90 0"/>
                <path d="M60 150c30-22 60 22 90 0s60 22 90 0"/>
                <path d="M60 210c30-22 60 22 90 0s60 22 90 0"/>
                <path d="M60 270c30-22 60 22 90 0s60 22 90 0"/>
                <path d="M30 50l7 17 17 7-17 7-7 17-7-17-17-7 17-7z"/>
                <path d="M250 300l6 14 14 6-14 6-6 14-6-14-14-6 14-6z"/>
                <path d="M215 95l5 12 12 5-12 5-5 12-5-12-12-5 12-5z"/>
                <path d="M70 330l5 12 12 5-12 5-5 12-5-12-12-5 12-5z"/>
                <path d="M135 210l4 9 9 4-9 4-4 9-4-9-9-4 9-4z"/>
              </g>
            </svg>
          </div>
          ${CHISPAS}
        </div>`;

const CSP = [
  "default-src 'self'",
  "img-src 'self' data:",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com",
  "script-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

/* ---------- datos persistentes ---------- */

// Efectos de temporada que se pueden activar desde el panel del super.
// Solo hay uno activo a la vez; id vacío significa "todo apagado".
const EFECTOS = [
  { id: "velitas", nombre: "Noche de Velitas", descripcion: "Luces cálidas flotando." },
  { id: "navidad", nombre: "Navidad", descripcion: "Nieve y destellos dorados." },
  { id: "anonuevo", nombre: "Año Nuevo", descripcion: "Fuegos artificiales y confeti." },
  { id: "flores", nombre: "Mujer y Madre", descripcion: "Pétalos rosados cayendo." },
  { id: "independencia", nombre: "Independencia", descripcion: "Confeti tricolor." },
  { id: "amor", nombre: "Amor y Amistad", descripcion: "Corazones y brillos." },
];
const INTENSIDADES = ["suave", "normal", "festiva"];

let datos = null;

const cargarDatos = () => {
  if (datos) return datos;
  try {
    datos = JSON.parse(fs.readFileSync(ARCHIVO_DATOS, "utf8"));
  } catch (_) {
    datos = {};
  }
  if (!datos || typeof datos !== "object") datos = {};
  if (!datos.panel || typeof datos.panel !== "object") datos.panel = {};
  if (!Array.isArray(datos.usuarios)) datos.usuarios = [];
  if (!datos.hero || typeof datos.hero !== "object") datos.hero = {};
  if (typeof datos.hero.reemplazado !== "boolean") datos.hero.reemplazado = false;
  if (typeof datos.hero.archivo !== "string") datos.hero.archivo = "";
  if (typeof datos.hero.escala !== "number") datos.hero.escala = 1;
  if (typeof datos.hero.x !== "number") datos.hero.x = 0;
  if (typeof datos.hero.y !== "number") datos.hero.y = 0;
  if (!datos.efecto || typeof datos.efecto !== "object") datos.efecto = {};
  if (!EFECTOS.some((e) => e.id === datos.efecto.id)) datos.efecto.id = "";
  if (!INTENSIDADES.includes(datos.efecto.intensidad)) {
    datos.efecto.intensidad = "normal";
  }
  if (!datos.textos || typeof datos.textos !== "object") datos.textos = {};
  if (!datos.textos.hero || typeof datos.textos.hero !== "object") {
    datos.textos.hero = {};
  }
  if (!datos.secreto) {
    datos.secreto = crypto.randomBytes(32).toString("hex");
    guardarDatos();
  }
  return datos;
};

const guardarDatos = () => {
  fs.mkdirSync(DATOS_DIR, { recursive: true, mode: 0o700 });
  const temporal = ARCHIVO_DATOS + ".tmp";
  fs.writeFileSync(temporal, JSON.stringify(datos, null, 2), { mode: 0o600 });
  fs.renameSync(temporal, ARCHIVO_DATOS);
};

const haySuper = () => Boolean(datos.super && datos.super.clave);

const buscarUsuario = (nombre, rol) =>
  datos.usuarios.find(
    (u) => u.usuario === String(nombre || "").toLowerCase() &&
      (!rol || u.rol === rol)
  );

const usuariosVisibles = (sesion) => {
  const lista = Array.isArray(datos.usuarios) ? datos.usuarios : [];
  if (!sesion) return [];
  if (sesion.rol === "super") {
    return lista.filter((u) => u.rol === "admin" || u.rol === "vendedor");
  }
  if (sesion.rol === "admin") {
    return lista.filter((u) => u.rol === "vendedor");
  }
  return [];
};

const puedeGestionar = (sesion, rol) => {
  if (!sesion) return false;
  if (sesion.rol === "super") {
    return rol === "admin" || rol === "vendedor";
  }
  return sesion.rol === "admin" && rol === "vendedor";
};

const minimoClave = (rol) => (rol === "vendedor" ? 2 : 8);

/* ---------- claves ---------- */

const hashClave = (clave) => {
  const sal = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(clave), sal, 64, {
    N: 16384,
    r: 8,
    p: 1,
  });
  return `scrypt$16384$8$1$${sal.toString("base64")}$${hash.toString("base64")}`;
};

const claveOk = (clave, guardado) => {
  try {
    const partes = String(guardado || "").split("$");
    if (partes.length !== 6 || partes[0] !== "scrypt") return false;
    const sal = Buffer.from(partes[4], "base64");
    const esperado = Buffer.from(partes[5], "base64");
    const calculado = crypto.scryptSync(String(clave), sal, esperado.length, {
      N: Number(partes[1]) || 16384,
      r: Number(partes[2]) || 8,
      p: Number(partes[3]) || 1,
    });
    return crypto.timingSafeEqual(calculado, esperado);
  } catch (_) {
    return false;
  }
};

/* ---------- sesión ---------- */

const firmar = (texto) =>
  crypto
    .createHmac("sha256", String(datos.secreto || ""))
    .update(texto)
    .digest("base64url");

const crearSesion = (rol, usuario, version = 0) => {
  const carga = Buffer.from(
    JSON.stringify({
      rol,
      u: usuario,
      v: Number(version) || 0,
      exp: Date.now() + DURACION,
    })
  ).toString("base64url");
  return `${carga}.${firmar(carga)}`;
};

const sesionDe = (req) => {
  const texto = leerCookies(req)[COOKIE] || "";
  const corte = texto.lastIndexOf(".");
  if (corte <= 0) return null;
  const carga = texto.slice(0, corte);
  const recibida = Buffer.from(texto.slice(corte + 1));
  const esperada = Buffer.from(firmar(carga));
  if (recibida.length !== esperada.length) return null;
  if (!crypto.timingSafeEqual(recibida, esperada)) return null;
  try {
    const valor = JSON.parse(Buffer.from(carga, "base64url").toString("utf8"));
    if (Number(valor.exp) <= Date.now()) return null;
    if (!["super", "admin", "vendedor"].includes(valor.rol)) return null;
    return valor;
  } catch (_) {
    return null;
  }
};

const sesionValida = (sesion) => {
  if (!sesion) return null;
  if (sesion.rol === "super") {
    return datos.super && datos.super.usuario === sesion.u ? sesion : null;
  }
  const usuario = datos.usuarios.find(
    (u) => u.usuario === sesion.u && u.rol === sesion.rol
  );
  if (!usuario) return null;
  return Number(usuario.v || 0) === Number(sesion.v || 0) ? sesion : null;
};

const leerCookies = (req) => {
  const salida = {};
  for (const parte of String(req.headers.cookie || "").split(";")) {
    const i = parte.indexOf("=");
    if (i < 0) continue;
    const nombre = parte.slice(0, i).trim();
    try {
      salida[nombre] = decodeURIComponent(parte.slice(i + 1).trim());
    } catch (_) {
      salida[nombre] = "";
    }
  }
  return salida;
};

const esHttps = (req) =>
  String(req.headers["x-forwarded-proto"] || "")
    .split(",")[0]
    .trim() === "https" || Boolean(req.socket.encrypted);

const cookieSesion = (req, valor, segundos) =>
  `${COOKIE}=${valor}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${segundos}` +
  (esHttps(req) ? "; Secure" : "");

/* ---------- intentos de acceso ---------- */

const intentos = new Map();
const VENTANA = 10 * 60 * 1000;
const MAXIMO = 8;

const ipDe = (req) =>
  String(
    req.headers["cf-connecting-ip"] ||
      String(req.headers["x-forwarded-for"] || "").split(",")[0] ||
      req.socket.remoteAddress ||
      ""
  ).trim();

const bloqueado = (ip) => {
  const dato = intentos.get(ip);
  if (!dato) return false;
  if (Date.now() > dato.hasta) {
    intentos.delete(ip);
    return false;
  }
  return dato.n >= MAXIMO;
};

const anotarFallo = (ip) => {
  const ahora = Date.now();
  const dato = intentos.get(ip);
  if (!dato || ahora > dato.hasta) {
    intentos.set(ip, { n: 1, hasta: ahora + VENTANA });
  } else {
    dato.n += 1;
  }
};

/* ---------- utilidades HTTP ---------- */

const cabeceras = (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Permissions-Policy", "geolocation=(), microphone=(), camera=()");
  res.setHeader("Content-Security-Policy", CSP);
  if (esHttps(req)) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000");
  }
};

const responder = (req, res, codigo, tipo, cuerpo, extra = {}) => {
  cabeceras(req, res);
  res.writeHead(codigo, { "Content-Type": tipo, ...extra });
  if (req.method === "HEAD") res.end();
  else res.end(cuerpo);
};

const responderJson = (req, res, codigo, cuerpo) =>
  responder(req, res, codigo, "application/json; charset=utf-8",
    JSON.stringify(cuerpo));

const redirigir = (req, res, destino, extra = {}) => {
  cabeceras(req, res);
  res.writeHead(303, { Location: destino, ...extra });
  res.end();
};

const leerCuerpo = (req, limite = 20000) =>
  new Promise((resolver, rechazar) => {
    const partes = [];
    let total = 0;
    req.on("data", (trozo) => {
      total += trozo.length;
      if (total > limite) {
        rechazar(new Error("cuerpo demasiado grande"));
        req.destroy();
        return;
      }
      partes.push(trozo);
    });
    req.on("end", () => resolver(Buffer.concat(partes).toString("utf8")));
    req.on("error", rechazar);
  });

const formulario = async (req) =>
  new URLSearchParams(await leerCuerpo(req));

const leerBinario = (req, limite) =>
  new Promise((resolver, rechazar) => {
    const partes = [];
    let total = 0;
    req.on("data", (trozo) => {
      total += trozo.length;
      if (total > limite) {
        rechazar(new Error("cuerpo demasiado grande"));
        req.destroy();
        return;
      }
      partes.push(trozo);
    });
    req.on("end", () => resolver(Buffer.concat(partes)));
    req.on("error", rechazar);
  });

const esPng = (bytes) =>
  bytes.length > 8 &&
  bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e &&
  bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a &&
  bytes[6] === 0x1a && bytes[7] === 0x0a;

const escapar = (texto) =>
  String(texto ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));

// En Colombia no se usa la palabra "fibra": siempre se muestra "kanekalon".
const sinFibras = (texto) =>
  String(texto ?? "")
    .replace(/\bFIBRAS\b/g, "KANEKALON")
    .replace(/\bFIBRA\b/g, "KANEKALON")
    .replace(/\bFibras\b/g, "Kanekalon")
    .replace(/\bFibra\b/g, "Kanekalon")
    .replace(/\bfibras\b/g, "kanekalon")
    .replace(/\bfibra\b/g, "kanekalon");

/* ---------- marca ---------- */

const archivoLogo = () => {
  const nombre = String((datos.panel && datos.panel.logo) || "");
  if (!/^logo\.(png|jpg|jpeg|webp|gif)$/i.test(nombre)) return "";
  const ruta = path.join(DATOS_DIR, nombre);
  return fs.existsSync(ruta) ? nombre : "";
};

const archivoHero = () => {
  const nombre = String((datos.hero && datos.hero.archivo) || "");
  if (!/^hero\.(png|webp)$/i.test(nombre)) return "";
  return fs.existsSync(path.join(DATOS_DIR, nombre)) ? nombre : "";
};

const simbolo = () => {
  const logo = archivoLogo();
  if (!logo) return FLOR;
  const info = fs.statSync(path.join(DATOS_DIR, logo));
  return `<img class="marca__logo" src="/media/${logo}?v=${Math.floor(
    info.mtimeMs
  )}" alt="" width="72" height="72">`;
};

const favicon = () => {
  const logo = archivoLogo();
  if (logo) {
    const ext = path.extname(logo).toLowerCase();
    const info = fs.statSync(path.join(DATOS_DIR, logo));
    return {
      href: `/media/${logo}?v=${Math.floor(info.mtimeMs)}`,
      tipo: MIME[ext] || "image/png",
    };
  }
  return { href: "/assets/favicon.svg", tipo: "image/svg+xml" };
};

const colorPrincipal = () => {
  const color = String((datos.panel && datos.panel.color) || "");
  return /^#[0-9a-f]{6}$/i.test(color) ? color : "#d92b6b";
};

const numeroHero = (valor, minimo, maximo, defecto) => {
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return defecto;
  return Math.max(minimo, Math.min(maximo, numero));
};

const FUENTES = {
  titulo: [
    { clave: "cormorant", nombre: "Cormorant Garamond", css: "'Cormorant Garamond', Georgia, serif" },
    { clave: "playfair", nombre: "Playfair Display", css: "'Playfair Display', Georgia, serif" },
    { clave: "lora", nombre: "Lora", css: "Lora, Georgia, serif" },
    { clave: "libre", nombre: "Libre Baskerville", css: "'Libre Baskerville', Georgia, serif" },
    { clave: "merriweather", nombre: "Merriweather", css: "Merriweather, Georgia, serif" },
    { clave: "prata", nombre: "Prata", css: "Prata, Georgia, serif" },
  ],
  script: [
    { clave: "parisienne", nombre: "Parisienne", css: "Parisienne, cursive" },
    { clave: "greatvibes", nombre: "Great Vibes", css: "'Great Vibes', cursive" },
    { clave: "dancing", nombre: "Dancing Script", css: "'Dancing Script', cursive" },
    { clave: "sacramento", nombre: "Sacramento", css: "Sacramento, cursive" },
    { clave: "allura", nombre: "Allura", css: "Allura, cursive" },
    { clave: "alexbrush", nombre: "Alex Brush", css: "'Alex Brush', cursive" },
  ],
  parrafo: [
    { clave: "manrope", nombre: "Manrope", css: "Manrope, 'Segoe UI', sans-serif" },
    { clave: "montserrat", nombre: "Montserrat", css: "Montserrat, 'Segoe UI', sans-serif" },
    { clave: "poppins", nombre: "Poppins", css: "Poppins, 'Segoe UI', sans-serif" },
    { clave: "raleway", nombre: "Raleway", css: "Raleway, 'Segoe UI', sans-serif" },
    { clave: "inter", nombre: "Inter", css: "Inter, 'Segoe UI', sans-serif" },
    { clave: "nunitosans", nombre: "Nunito Sans", css: "'Nunito Sans', 'Segoe UI', sans-serif" },
  ],
};

const FUENTE_DEFECTO = {
  titulo: "cormorant",
  script: "parisienne",
  parrafo: "manrope",
};

const fuenteValida = (grupo, clave) => {
  const lista = FUENTES[grupo] || [];
  const valor = String(clave || "");
  return lista.some((f) => f.clave === valor) ? valor : FUENTE_DEFECTO[grupo];
};

const fuenteCss = (grupo, clave) => {
  const elegida = fuenteValida(grupo, clave);
  const fuente = FUENTES[grupo].find((f) => f.clave === elegida);
  return fuente ? fuente.css : "";
};

const opcionesFuente = (grupo, actual) => {
  const elegida = fuenteValida(grupo, actual);
  return FUENTES[grupo]
    .map(
      (f) =>
        `<option value="${f.clave}" data-css="${f.css}" style="font-family: ${f.css}"${
          f.clave === elegida ? " selected" : ""
        }>${f.nombre}</option>`
    )
    .join("");
};

const TEXTO_HERO_DEFECTO = {
  linea: "Elegir calidad",
  scripto: "también es una forma de amor propio",
  parrafo:
    "Belleza, uñas, cosméticos y kanekalon premium elegidos para acompañarte " +
    "todos los días. Piezas que se sienten tan bien como se ven.",
  fuente_linea: "cormorant",
  fuente_scripto: "parisienne",
  fuente_parrafo: "manrope",
};

const textoHero = () => {
  const guardado = (datos.textos && datos.textos.hero) || {};
  const elegir = (clave) =>
    typeof guardado[clave] === "string"
      ? guardado[clave]
      : TEXTO_HERO_DEFECTO[clave];
  return {
    linea: sinFibras(elegir("linea")),
    scripto: sinFibras(elegir("scripto")),
    parrafo: sinFibras(elegir("parrafo")),
    fuente_linea: fuenteValida("titulo", elegir("fuente_linea")),
    fuente_scripto: fuenteValida("script", elegir("fuente_scripto")),
    fuente_parrafo: fuenteValida("parrafo", elegir("fuente_parrafo")),
  };
};

const TEXTO_CATEGORIAS_DEFECTO =
  "Cuatro líneas, una misma idea: que te sientas bien contigo.";

const MARCA_DEFECTO_1 =
  "En Baruj Cosmetics creemos que la belleza es una forma de expresión, " +
  "confianza y bienestar. Por eso ofrecemos productos de alta calidad, " +
  "con estilo y a la vanguardia de las últimas tendencias.";

const MARCA_DEFECTO_2 =
  "Cada producto que ves aquí pasa por una selección pensada para " +
  "acompañarte en tu rutina: desde el cuidado del cabello hasta el " +
  "detalle final de un look.";

const textoMarca = (numero) => {
  const guardado = datos.textos && datos.textos.marca;
  const clave = numero === 2 ? "p2" : "p1";
  const valor =
    guardado && typeof guardado[clave] === "string"
      ? guardado[clave]
      : numero === 2
        ? MARCA_DEFECTO_2
        : MARCA_DEFECTO_1;
  return sinFibras(valor);
};

const textoCategorias = () => {
  const guardado = datos.textos && datos.textos.categorias;
  return sinFibras(
    typeof guardado === "string" ? guardado : TEXTO_CATEGORIAS_DEFECTO
  );
};

const heroHTML = () => {
  const hero = datos.hero || {};
  if (!hero.reemplazado) return COLLAGE_ARCOS;
  const archivo = archivoHero();
  if (!archivo) {
    return '<div class="collage collage--foto collage--vacio" aria-hidden="true"></div>';
  }
  const info = fs.statSync(path.join(DATOS_DIR, archivo));
  const escala = numeroHero(hero.escala, 0.2, 2.5, 1);
  const x = numeroHero(hero.x, -50, 50, 0);
  const y = numeroHero(hero.y, -50, 50, 0);
  return `<div class="collage collage--foto" aria-hidden="true">
          <img class="collage__foto" src="/media/${archivo}?v=${Math.floor(
            info.mtimeMs
          )}" alt="" style="--escala:${escala};--x:${x}%;--y:${y}%">
          ${CHISPAS}
        </div>`;
};

const navHTML = (activo) =>
  NAV.map(
    ([href, texto]) =>
      `<li><a href="${href}"${
        activo === href ? ' class="activo" aria-current="page"' : ""
      }>${texto}</a></li>`
  ).join("");

const destinoCuenta = (sesion) =>
  sesion && (sesion.rol === "admin" || sesion.rol === "super")
    ? { href: "/admin", etiqueta: "Ir a la administración", titulo: "Admin" }
    : sesion && sesion.rol === "vendedor"
      ? { href: "/vendedor", etiqueta: "Ir a mi cuenta", titulo: "Mi cuenta" }
      : { href: "/entrar", etiqueta: "Iniciar sesión", titulo: "Entrar" };

const cuentaHTML = (sesion) => {
  const destino = destinoCuenta(sesion);
  return `<a class="cuenta" href="${destino.href}" aria-label="${destino.etiqueta}" title="${destino.titulo}">
      <svg class="icono" aria-hidden="true"><use href="#i-usuario"></use></svg>
      <span class="solo-lectores">${destino.titulo}</span>
    </a>`;
};

const cuentaMenuHTML = (sesion) => {
  const destino = destinoCuenta(sesion);
  return `<li class="menu__cuenta">
      <a href="${destino.href}" aria-label="${destino.etiqueta}">
        <svg class="icono" aria-hidden="true"><use href="#i-usuario"></use></svg>
        <span>${destino.titulo}</span>
      </a>
    </li>`;
};

const anio = () => String(new Date().getFullYear());

/* ---------- catálogo (espejo del panel de Baruj) ---------- */

const catalogoWeb = () =>
  datos.catalogo && typeof datos.catalogo === "object" ? datos.catalogo : null;

const categoriasCatalogo = () => {
  const cat = catalogoWeb();
  return cat && Array.isArray(cat.categorias) ? cat.categorias : [];
};

const ordenCategorias = () =>
  Array.isArray(datos.ordenCategorias)
    ? datos.ordenCategorias.map(String)
    : [];

const categoriasOrdenadas = () => {
  const lista = categoriasCatalogo();
  const indices = new Map(
    ordenCategorias().map((codigo, indice) => [codigo, indice])
  );
  return lista.slice().sort((a, b) => {
    const ia = indices.has(String(a.codigo)) ? indices.get(String(a.codigo)) : Infinity;
    const ib = indices.has(String(b.codigo)) ? indices.get(String(b.codigo)) : Infinity;
    if (ia !== ib) return ia - ib;
    return String(a.nombre || "").localeCompare(String(b.nombre || ""), "es");
  });
};

const productosCatalogo = () => {
  const cat = catalogoWeb();
  return cat && Array.isArray(cat.productos) ? cat.productos : [];
};

const categoriasHeredadas = () =>
  Array.isArray(datos.categorias) ? datos.categorias : CATEGORIAS_DEFECTO;

const extensionImagen = (bytes) => {
  if (esPng(bytes)) return "png";
  if (
    bytes.length > 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "webp";
  }
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "jpg";
  }
  return "";
};

const claveFoto = (codigo) =>
  crypto.createHash("sha1").update(String(codigo)).digest("hex").slice(0, 12);

const fotoCategoria = (categoria) => {
  const nombre = String((categoria && categoria.foto) || "");
  if (!/^cat-[a-z0-9-]+\.(webp|png|jpg|jpeg)$/i.test(nombre)) return "";
  const ruta = path.join(DATOS_DIR, "categorias", nombre);
  if (!fs.existsSync(ruta)) return "";
  const info = fs.statSync(ruta);
  return `/media/categorias/${nombre}?v=${Math.floor(info.mtimeMs)}`;
};

/* ---------- página 1 del PDF por categoría ---------- */

const CARPETA_PDF_CATEGORIAS = path.join(DATOS_DIR, "pdf-categorias");

const slugPdf = (texto) =>
  String(texto || "categoria")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "categoria";

const portadaPdf = (codigo) => {
  const clave = claveFoto(codigo);
  for (const extension of ["webp", "png", "jpg", "jpeg"]) {
    const nombre = `pdf-${clave}.${extension}`;
    const ruta = path.join(CARPETA_PDF_CATEGORIAS, nombre);
    if (!fs.existsSync(ruta)) continue;
    const info = fs.statSync(ruta);
    return `/media/pdf-categorias/${nombre}?v=${Math.floor(info.mtimeMs)}`;
  }
  return "";
};

const guardarPortadaPdf = (codigo, bytes) => {
  const extension = extensionImagen(bytes);
  if (!extension) return "";
  const clave = claveFoto(codigo);
  fs.mkdirSync(CARPETA_PDF_CATEGORIAS, { recursive: true, mode: 0o700 });
  const nombre = `pdf-${clave}.${extension}`;
  const destino = path.join(CARPETA_PDF_CATEGORIAS, nombre);
  const temporal = destino + ".tmp";
  fs.writeFileSync(temporal, bytes, { mode: 0o600 });
  fs.renameSync(temporal, destino);
  for (const otra of ["webp", "png", "jpg", "jpeg"]) {
    const anterior = `pdf-${clave}.${otra}`;
    if (anterior === nombre) continue;
    try { fs.unlinkSync(path.join(CARPETA_PDF_CATEGORIAS, anterior)); } catch (_) {}
  }
  return `/media/pdf-categorias/${nombre}?v=${Math.floor(Date.now())}`;
};

/* ---------- generación del PDF en Chromium (servidor) ---------- */

const CHROMIUM_PATH =
  process.env.CHROMIUM_PATH ||
  ["/usr/bin/chromium-browser", "/usr/bin/chromium",
   "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable"]
    .find((ruta) => fs.existsSync(ruta)) ||
  "/usr/bin/chromium-browser";
let navegadorPdf = null;
let colaPdf = Promise.resolve();

const lanzarNavegadorPdf = async () => {
  const puppeteer = require("puppeteer-core");
  if (navegadorPdf) {
    try {
      if (navegadorPdf.connected) return navegadorPdf;
    } catch (_) {}
    try { await navegadorPdf.close(); } catch (_) {}
    navegadorPdf = null;
  }
  const navegador = await puppeteer.launch({
    executablePath: CHROMIUM_PATH,
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
    ],
  });
  navegadorPdf = navegador;
  navegador.on("disconnected", () => {
    if (navegadorPdf === navegador) navegadorPdf = null;
  });
  return navegador;
};

// Una sola generación a la vez para no quedarse sin memoria en el contenedor.
const generarPdfHtml = (html) => {
  const tarea = colaPdf.then(async () => {
    const navegador = await lanzarNavegadorPdf();
    const pagina = await navegador.newPage();
    try {
      await pagina.setViewport({
        width: 820,
        height: 1000,
        deviceScaleFactor: 1,
      });
      // Navegar primero al propio servidor deja el documento en su origen:
      // así el lienzo puede leer las fotos de /media sin quedar contaminado.
      await pagina.goto(`http://127.0.0.1:${PUERTO}/health`, {
        waitUntil: "domcontentloaded",
        timeout: 30000,
      });
      await pagina.setContent(html, { waitUntil: "load", timeout: 60000 });
      await pagina.waitForFunction(
        () => window.__pdfListo === true || Boolean(window.__pdfError),
        { timeout: 120000, polling: 250 }
      );
      const error = await pagina.evaluate(() => window.__pdfError || "");
      if (error) throw new Error(error);
      const pdf = await pagina.pdf({
        printBackground: true,
        preferCSSPageSize: true,
        margin: { top: 0, right: 0, bottom: 0, left: 0 },
      });
      return Buffer.from(pdf);
    } catch (e) {
      // Si el navegador quedó en mal estado, se cierra para relanzarlo luego.
      try { await navegador.close(); } catch (_) {}
      if (navegadorPdf === navegador) navegadorPdf = null;
      throw e;
    } finally {
      try { await pagina.close(); } catch (_) {}
    }
  });
  colaPdf = tarea.catch(() => {});
  return tarea;
};

const borrarFotoCategoria = (clave, conservar = "") => {
  for (const extension of ["webp", "png", "jpg", "jpeg"]) {
    const nombre = `cat-${clave}.${extension}`;
    if (nombre === conservar) continue;
    try {
      fs.unlinkSync(path.join(DATOS_DIR, "categorias", nombre));
    } catch (_) {}
  }
};

const guardarFotoCategoria = (clave, bytes) => {
  const extension = extensionImagen(bytes);
  if (!extension) return "";
  const carpeta = path.join(DATOS_DIR, "categorias");
  fs.mkdirSync(carpeta, { recursive: true, mode: 0o700 });
  const nombre = `cat-${clave}.${extension}`;
  const destino = path.join(carpeta, nombre);
  const temporal = destino + ".tmp";
  fs.writeFileSync(temporal, bytes, { mode: 0o600 });
  fs.renameSync(temporal, destino);
  borrarFotoCategoria(clave, nombre);
  return nombre;
};

/* ---------- fotos de productos (por referencia de A2) ---------- */

const fotosProductos = new Map();

const normalizarRef = (ref) =>
  String(ref ?? "").trim().replace(/\s+/g, " ").toUpperCase();

const compactaRef = (ref) => normalizarRef(ref).replace(/[^A-Z0-9]/g, "");

const claveProducto = (ref) =>
  crypto.createHash("sha1").update(normalizarRef(ref)).digest("hex").slice(0, 12);

const fotoProducto = (ref) => {
  const foto = fotosProductos.get(claveProducto(ref));
  if (!foto) return "";
  return `/media/productos/${foto.archivo}?v=${foto.v}`;
};

const borrarFotoProducto = (clave, conservar = "") => {
  for (const extension of ["webp", "png", "jpg", "jpeg"]) {
    const nombre = `pro-${clave}.${extension}`;
    if (nombre === conservar) continue;
    try {
      fs.unlinkSync(path.join(DATOS_DIR, "productos", nombre));
    } catch (_) {}
  }
};

const guardarFotoProducto = (referencia, bytes) => {
  const extension = extensionImagen(bytes);
  if (!extension) return "";
  const carpeta = path.join(DATOS_DIR, "productos");
  fs.mkdirSync(carpeta, { recursive: true, mode: 0o700 });
  const clave = claveProducto(referencia);
  const nombre = `pro-${clave}.${extension}`;
  const destino = path.join(carpeta, nombre);
  const temporal = destino + ".tmp";
  fs.writeFileSync(temporal, bytes, { mode: 0o600 });
  fs.renameSync(temporal, destino);
  borrarFotoProducto(clave, nombre);
  const info = fs.statSync(destino);
  fotosProductos.set(clave, { archivo: nombre, v: Math.floor(info.mtimeMs) });
  return nombre;
};

const cargarFotosProductos = () => {
  fotosProductos.clear();
  let nombres = [];
  try {
    nombres = fs.readdirSync(path.join(DATOS_DIR, "productos"));
  } catch (_) {
    return;
  }
  for (const nombre of nombres) {
    if (!/^pro-[a-f0-9]{12}\.(webp|png|jpg|jpeg)$/i.test(nombre)) continue;
    try {
      const info = fs.statSync(path.join(DATOS_DIR, "productos", nombre));
      fotosProductos.set(nombre.slice(4, 16).toLowerCase(), {
        archivo: nombre,
        v: Math.floor(info.mtimeMs),
      });
    } catch (_) {}
  }
};

const categoriasPublicas = () => {
  const cat = categoriasOrdenadas();
  if (!cat.length) {
    return categoriasHeredadas().map((c) => ({
      id: String(c.id || c.codigo || ""),
      nombre: sinFibras(String(c.nombre || "")),
      detalle: sinFibras(String(c.detalle || "")),
      icono: String(c.icono || ""),
      foto: fotoCategoria(c),
    }));
  }
  return cat
    .filter((c) => c.presente !== false && c.visible === true)
    .map((c) => ({
      id: String(c.codigo || ""),
      nombre: sinFibras(String(c.nombre || "")),
      detalle: sinFibras(String(c.detalle || "")),
      icono: String(c.icono || ""),
      foto: fotoCategoria(c),
    }));
};

const minimoExistencia = () => {
  const n = Number(datos.minimoExistencia);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const efectoActual = () => {
  const e = datos.efecto || {};
  const def = EFECTOS.find((x) => x.id === e.id);
  if (!def) return null;
  return {
    id: def.id,
    intensidad: INTENSIDADES.includes(e.intensidad) ? e.intensidad : "normal",
  };
};

// Permite al super previsualizar cualquier efecto con ?efecto=<id> sin
// publicarlo. Para el resto de visitantes solo cuenta el efecto activo.
const efectoParaPagina = (req, sesion) => {
  const activo = efectoActual();
  if (!sesion || sesion.rol !== "super") return activo;
  let pedido = null;
  try {
    pedido = new URL(req.url, "http://local").searchParams.get("efecto");
  } catch (_) {
    return activo;
  }
  if (pedido === null) return activo;
  if (!pedido || pedido === "ninguno") return null;
  const def = EFECTOS.find((e) => e.id === pedido);
  if (!def) return activo;
  const intensidad =
    datos.efecto && INTENSIDADES.includes(datos.efecto.intensidad)
      ? datos.efecto.intensidad
      : "normal";
  return { id: def.id, intensidad };
};

const webConfig = () => {
  const cat = catalogoWeb();
  const web = (cat && cat.web) || {};
  return {
    monto_minimo: Number(web.monto_minimo || 0),
    cliente_nombre: String(web.cliente_nombre || ""),
    efecto: efectoActual(),
  };
};

const categoriasListaHTML = () => {
  const lista = categoriasPublicas();
  if (!lista.length) {
    return '<p class="categorias-pagina__vacio">Todavía no hay categorías publicadas.</p>';
  }
  return `<div class="categorias-pagina">${lista
    .map((c) => {
      const icono = escapar(c.icono || "paleta");
      return `<a class="categoria" href="/productos?categoria=${encodeURIComponent(
        c.id
      )}">
          <span class="categoria__media" data-cat="${escapar(c.id)}">
            ${
              c.foto
                ? `<img class="categoria__foto" src="${escapar(
                    c.foto
                  )}" alt="" loading="lazy" decoding="async">`
                : `<svg class="icono" aria-hidden="true"><use href="#i-${icono}"></use></svg>`
            }
            <span class="categoria__flecha" aria-hidden="true">
              <svg class="icono"><use href="#i-flecha"></use></svg>
            </span>
          </span>
          <h3>${escapar(c.nombre)}</h3>
          ${c.detalle ? `<p>${escapar(c.detalle)}</p>` : ""}
        </a>`;
    })
    .join("")}</div>`;
};

const productosOcultos = () =>
  new Set(
    (Array.isArray(datos.productosOcultos) ? datos.productosOcultos : []).map(
      normalizarRef
    )
  );

const productosDestacados = () =>
  new Set(
    (Array.isArray(datos.productosDestacados)
      ? datos.productosDestacados
      : []
    ).map(normalizarRef)
  );

const productosPublicos = () => {
  const visibles = new Set(categoriasPublicas().map((c) => c.id));
  const minimo = minimoExistencia();
  const ocultos = productosOcultos();
  const destacados = productosDestacados();
  return productosCatalogo()
    .filter((p) => visibles.has(String(p.categoria || "")))
    .filter((p) => Number(p.existencia || 0) >= minimo)
    .filter((p) => !ocultos.has(normalizarRef(p.referencia)))
    .map((p) => ({
      id: Number(p.id),
      nombre: sinFibras(String(p.nombre || "")),
      categoria: String(p.categoria || ""),
      descripcion: sinFibras(String(p.descripcion || "")),
      referencia: String(p.referencia || ""),
      marca: String(p.marca || ""),
      precio:
        p.precio == null || p.precio === "" ? null : Number(p.precio),
      existencia: Number(p.existencia || 0),
      icono: "paleta",
      etiqueta: "",
      imagen: fotoProducto(p.referencia),
      destacado: destacados.has(normalizarRef(p.referencia)),
    }))
    .filter((p) => Number.isFinite(p.id) && p.nombre);
};

/* Guarda lo que llega del panel conservando foto y visibilidad por código. */
const fusionarCatalogo = (remoto) => {
  const anteriores = new Map(
    categoriasCatalogo().map((c) => [String(c.codigo), c])
  );
  const porNombre = new Map(
    [...anteriores.values()].map((c) => [
      String(c.nombre || "").toLowerCase(),
      c,
    ])
  );
  for (const vieja of categoriasHeredadas()) {
    const clave = String(vieja.id || vieja.codigo || "");
    if (!clave || anteriores.has(clave)) continue;
    const entrada = {
      codigo: clave,
      nombre: String(vieja.nombre || clave),
      detalle: String(vieja.detalle || ""),
      foto: String(vieja.foto || ""),
      visible: vieja.visible !== false,
      presente: false,
      activo: true,
      icono: String(vieja.icono || ""),
    };
    anteriores.set(clave, entrada);
    porNombre.set(entrada.nombre.toLowerCase(), entrada);
  }

  const categorias = [];
  const vistos = new Set();
  for (const c of remoto.categorias) {
    const codigo = String(c.codigo ?? "").trim();
    if (!codigo) continue;
    vistos.add(codigo);
    const previa =
      anteriores.get(codigo) ||
      porNombre.get(String(c.nombre || "").toLowerCase());
    const detalleA2 = String(c.detalle || "");
    const detallePropio = previa ? previa.detallePropio === true : false;
    categorias.push({
      codigo,
      nombre: String(c.nombre || codigo),
      detalle: detallePropio
        ? String(previa.detalle || "")
        : detalleA2,
      detalleA2,
      detallePropio,
      activo: c.activo !== 0 && c.activo !== false,
      foto: previa ? String(previa.foto || "") : "",
      visible: previa ? previa.visible === true : false,
      presente: true,
      icono: previa ? String(previa.icono || "") : "",
    });
  }
  for (const [codigo, previa] of anteriores) {
    if (vistos.has(codigo)) continue;
    categorias.push({ ...previa, codigo, presente: false, visible: false });
  }

  const productos = (remoto.productos || [])
    .map((p) => ({
      id: Number(p.id),
      referencia: String(p.codigo || p.codigo_a2 || ""),
      nombre: String(p.descripcion || ""),
      descripcion: String(p.descripcion || ""),
      categoria: String(p.categoria || ""),
      marca: String(p.marca || ""),
      unidad: String(p.unidad || ""),
      moneda: Number(p.moneda || 1),
      precio: p.precio == null || p.precio === "" ? null : Number(p.precio),
      existencia: Number(p.existencia || 0),
    }))
    .filter((p) => Number.isFinite(p.id) && p.nombre);

  const webRemota = remoto.web && typeof remoto.web === "object"
    ? remoto.web
    : (datos.catalogo && datos.catalogo.web) || {};
  datos.catalogo = {
    sincronizado: new Date().toISOString(),
    categorias,
    productos,
    web: {
      monto_minimo: Number(webRemota.monto_minimo || 0),
      cliente_nombre: String(webRemota.cliente_nombre || ""),
    },
  };
};

/* ---------- vistas ---------- */

const leerVista = (nombre) =>
  fs.readFileSync(path.join(VISTAS, `${nombre}.html`), "utf8");

const aplicar = (html, variables) => {
  let salida = html;
  for (const [clave, valor] of Object.entries(variables)) {
    salida = salida.split(`{{${clave}}}`).join(String(valor));
  }
  return salida;
};

const variablesBase = (req, sesion) => {
  const icono = favicon();
  const efecto = efectoParaPagina(req, sesion);
  const configWeb = webConfig();
  configWeb.efecto = efecto;
  return {
    NAV: navHTML(""),
    CUENTA: cuentaHTML(sesion),
    CUENTA_MENU: cuentaMenuHTML(sesion),
    SIMBOLO: simbolo(),
    FAVICON: icono.href,
    FAVICON_TIPO: icono.tipo,
    COLOR: colorPrincipal(),
    COLOR_CSS: `<style>:root{--primario:${colorPrincipal()}}</style>`,
    HERO: heroHTML(),
    HERO_LINEA: escapar(textoHero().linea),
    HERO_SCRIPT: escapar(textoHero().scripto),
    HERO_PARRAFO: escapar(textoHero().parrafo),
    HERO_FUENTE_LINEA: fuenteCss("titulo", textoHero().fuente_linea),
    HERO_FUENTE_SCRIPT: fuenteCss("script", textoHero().fuente_scripto),
    HERO_FUENTE_PARRAFO: fuenteCss("parrafo", textoHero().fuente_parrafo),
    TEXTO_CATEGORIAS: escapar(textoCategorias()),
    MARCA_TEXTO_1: escapar(textoMarca(1)),
    MARCA_TEXTO_2: escapar(textoMarca(2)),
    CATEGORIAS_LISTA: categoriasListaHTML(),
    CATEGORIAS_JSON: JSON.stringify(categoriasPublicas()).replace(/</g, "\\u003c"),
    WEB_CONFIG_JSON: JSON.stringify(configWeb).replace(/</g, "\\u003c"),
    EFECTO_SCRIPT: efecto
      ? `<script src="/js/efectos.js?v=${VERSION}" defer></script>`
      : "",
    CSS_ESTILOS: `/css/estilos.css?v=${VERSION}`,
    CSS_ADMIN: `/css/admin.css?v=${VERSION}`,
    CSS_PDF: `/css/pdf.css?v=${VERSION}`,
    JS_ADMIN: `/js/admin.js?v=${VERSION}`,
    JS_PDF: `/js/pdf-categoria.js?v=${VERSION}`,
    JS_HTML2CANVAS: "/js/vendor/html2canvas.min.js?v=1",
    JS_JSPDF: "/js/vendor/jspdf.umd.min.js?v=1",
    JS_PRODUCTOS: `/js/productos.js?v=${VERSION}`,
    JS_APP: `/js/app.js?v=${VERSION}`,
    ANIO: anio(),
  };
};

const vista = (nombre, variables) =>
  aplicar(leerVista(nombre), variables);

const pagina = (req, res, vistaNombre, { titulo, descripcion, activo, sesion }) => {
  const base = variablesBase(req, sesion);
  const contenido = vista(vistaNombre, base);
  const html = aplicar(leerVista("base"), {
    ...base,
    TITULO: titulo,
    DESCRIPCION: descripcion,
    NAV: navHTML(activo),
    CONTENIDO: contenido,
    PRODUCTOS_JSON:
      vistaNombre === "inicio" ||
      vistaNombre === "productos" ||
      vistaNombre === "carrito"
        ? catalogoWeb()
          ? JSON.stringify(productosPublicos()).replace(/</g, "\\u003c")
          : "null"
        : "null",
  });
  responder(req, res, 200, MIME[".html"], html, {
    "Cache-Control": "no-store, max-age=0",
  });
};

const paginaSimple = (req, res, vistaNombre, variables) => {
  const html = vista(vistaNombre, { ...variablesBase(req, variables.SESION), ...variables });
  responder(req, res, 200, MIME[".html"], html, { "Cache-Control": "no-store" });
};

/* ---------- Conecta2 ---------- */

const urlPanel = () => String((datos.panel && datos.panel.url) || "").replace(/\/+$/, "");

const sincronizarPanel = async (url, token) => {
  const base = String(url || "").replace(/\/+$/, "");
  let destino;
  try {
    destino = new URL(base);
  } catch (_) {
    throw new Error("url");
  }
  if (destino.protocol !== "https:") throw new Error("url");
  const senal = AbortSignal.timeout(15000);

  let saludo;
  try {
    saludo = await fetch(`${base}/api/saludo`, {
      headers: { Authorization: `Bearer ${token}`, "User-Agent": UA },
      signal: senal,
    });
  } catch (_) {
    throw new Error("conexion");
  }
  if (saludo.status !== 200) throw new Error("token");
  let respuesta;
  try {
    respuesta = await saludo.json();
  } catch (_) {
    throw new Error("panel");
  }
  if (!respuesta || respuesta.ok !== true) throw new Error("token");

  let html = "";
  try {
    const login = await fetch(`${base}/login`, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(15000),
    });
    if (login.ok) html = await login.text();
  } catch (_) {
    html = "";
  }

  if (!html) throw new Error("panel");
  const color = (html.match(/--primario:\s*(#[0-9a-fA-F]{6})/) || [])[1] || "";
  const relativo = (html.match(/class="login-logo"[^>]*src="([^"]+)"/) || [])[1] || "";
  if (!color && !relativo) throw new Error("panel");
  let logo = null;

  if (relativo) {
    try {
      const urlLogo = new URL(relativo, `${base}/`).href;
      const descarga = await fetch(urlLogo, {
        headers: { "User-Agent": UA },
        signal: AbortSignal.timeout(15000),
      });
      if (descarga.ok) {
        const tipo = String(descarga.headers.get("content-type") || "")
          .split(";")[0]
          .trim()
          .toLowerCase();
        const extension = IMAGENES[tipo];
        const bytes = Buffer.from(await descarga.arrayBuffer());
        if (extension && bytes.length > 0 && bytes.length <= MAX_LOGO) {
          logo = { bytes, extension };
        }
      }
    } catch (_) {
      logo = null;
    }
  }

  return { color, logo };
};

const guardarLogo = (logo) => {
  if (!logo) return false;
  for (const extension of ["png", "jpg", "jpeg", "webp", "gif"]) {
    try {
      fs.unlinkSync(path.join(DATOS_DIR, `logo.${extension}`));
    } catch (_) {}
  }
  const nombre = `logo.${logo.extension}`;
  fs.writeFileSync(path.join(DATOS_DIR, nombre), logo.bytes, { mode: 0o600 });
  datos.panel.logo = nombre;
  return true;
};

/* Trae categorías y productos del panel de Baruj con el mismo token. */
const sincronizarCatalogo = async () => {
  const panel = datos.panel || {};
  if (!panel.url || !panel.token) throw new Error("panel_no");
  const base = String(panel.url).replace(/\/+$/, "");
  let respuesta;
  try {
    respuesta = await fetch(`${base}/api/web/catalogo`, {
      headers: {
        Authorization: `Bearer ${panel.token}`,
        "User-Agent": UA,
      },
      signal: AbortSignal.timeout(30000),
    });
  } catch (_) {
    throw new Error("conexion");
  }
  if (respuesta.status === 404) throw new Error("panel_viejo");
  if (respuesta.status === 401) throw new Error("token");
  if (!respuesta.ok) throw new Error("conexion");
  let remoto;
  try {
    remoto = await respuesta.json();
  } catch (_) {
    throw new Error("panel");
  }
  if (!remoto || remoto.ok !== true) throw new Error("panel");
  if (!Array.isArray(remoto.categorias) || !remoto.categorias.length) {
    throw new Error("panel");
  }
  fusionarCatalogo(remoto);
  guardarDatos();
  return datos.catalogo;
};

/* ---------- pedidos de la web ---------- */

const enviarPedidoPanel = async (pedido) => {
  const panel = datos.panel || {};
  if (!panel.url || !panel.token) throw new Error("panel_no");
  const base = String(panel.url).replace(/\/+$/, "");
  let respuesta;
  try {
    respuesta = await fetch(`${base}/api/web/pedido`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${panel.token}`,
        "Content-Type": "application/json",
        "User-Agent": UA,
      },
      body: JSON.stringify(pedido),
      signal: AbortSignal.timeout(30000),
    });
  } catch (_) {
    throw new Error("conexion");
  }
  if (respuesta.status === 401) throw new Error("token");
  const datosPanel = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok || !datosPanel.ok) {
    throw new Error(datosPanel.error || "panel");
  }
  return datosPanel;
};

/* ---------- estáticos ---------- */

const servirArchivo = (req, res, absoluto) => {
  let info;
  try {
    info = fs.statSync(absoluto);
  } catch (_) {
    responder(req, res, 404, "text/plain; charset=utf-8", "No encontrado");
    return;
  }
  if (!info.isFile()) {
    responder(req, res, 404, "text/plain; charset=utf-8", "No encontrado");
    return;
  }
  const extension = path.extname(absoluto).toLowerCase();
  const tipo = MIME[extension] || "application/octet-stream";
  const cache = extension === ".html" ? "no-cache" : "public, max-age=300";
  cabeceras(req, res);
  res.writeHead(200, {
    "Content-Type": tipo,
    "Content-Length": info.size,
    "Cache-Control": cache,
  });
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  fs.createReadStream(absoluto).pipe(res);
};

const servirPublico = (req, res, ruta) => {
  const publico = ["/css/", "/js/", "/assets/"];
  const nombre = ruta.toLowerCase();
  const permitido =
    publico.some((prefijo) => nombre.startsWith(prefijo)) ||
    nombre === "/robots.txt";
  if (!permitido) {
    responder(req, res, 404, "text/plain; charset=utf-8", "No encontrado");
    return;
  }
  const absoluto = path.join(RAIZ, ruta);
  if (!absoluto.startsWith(RAIZ + path.sep)) {
    responder(req, res, 403, "text/plain; charset=utf-8", "Prohibido");
    return;
  }
  servirArchivo(req, res, absoluto);
};

const servirMedia = (req, res, nombre) => {
  if (!/^(logo\.(png|jpg|jpeg|webp|gif)|hero\.(png|webp))$/i.test(nombre)) {
    responder(req, res, 404, "text/plain; charset=utf-8", "No encontrado");
    return;
  }
  servirArchivo(req, res, path.join(DATOS_DIR, nombre));
};

/* ---------- mensajes ---------- */

const ERRORES = {
  url: "La URL del panel debe empezar con https://",
  token: "El token no fue aceptado por el panel.",
  conexion: "No se pudo conectar con el panel. Revisa la URL.",
  panel: "El panel respondió algo inesperado.",
  admin: "Usuario o clave incorrectos.",
  vendedor: "Usuario o clave incorrectos.",
  panel_no: "El panel todavía no está conectado.",
  intentos: "Demasiados intentos. Espera unos minutos.",
  datos: "Revisa los datos del formulario.",
  clave:
    "Las claves no coinciden o son muy cortas (vendedores: mínimo 2; administradores: mínimo 8).",
  usuario: "El usuario debe tener entre 3 y 30 caracteres.",
  existe: "Ese usuario ya existe.",
  permiso: "No tienes permiso para esa acción.",
  imagen: "El archivo debe ser un PNG de máximo 10 MB.",
  hero: "No hay una imagen guardada para ajustar.",
  categoria: "Escribe un nombre de al menos 2 letras.",
  foto: "La foto no es válida. Usa JPG, PNG o WebP.",
  panel_viejo:
    "El panel aún no tiene las categorías. Actualiza el agente y el panel.",
  sincronizar: "No se pudo sincronizar. Revisa la conexión con el panel.",
  producto: "Esa referencia no está en el catálogo.",
  efecto: "Ese efecto de temporada no existe.",
};

const avisoError = (codigo) =>
  codigo && ERRORES[codigo]
    ? `<p class="aviso aviso--error" role="alert">${escapar(
        ERRORES[codigo]
      )}</p>`
    : "";

const AVISOS_OK = {
  "1": "Panel guardado y sincronizado.",
  panel: "Panel guardado y sincronizado.",
  usuario: "Usuario creado.",
  clave: "Clave actualizada.",
  eliminado: "Usuario eliminado.",
  hero: "Imagen del inicio publicada.",
  "hero-quitada": "Imagen quitada.",
  textos: "Textos guardados.",
  catalogo: "Catálogo sincronizado desde el panel.",
  foto: "Foto de la categoría actualizada.",
  "foto-quitada": "Foto de la categoría quitada.",
  visible: "Visibilidad de la categoría actualizada.",
  detalle: "Texto de la categoría actualizado.",
  minimo: "Existencia mínima actualizada.",
  orden: "Orden de categorías actualizado.",
  efecto: "Efecto de temporada actualizado.",
};

const avisoOk = (codigo) =>
  codigo && AVISOS_OK[codigo]
    ? `<p class="aviso aviso--ok" role="status">${escapar(
        AVISOS_OK[codigo]
      )}</p>`
    : "";

const efectosBloqueHTML = () => {
  const e = datos.efecto || {};
  const actual = EFECTOS.find((x) => x.id === e.id) || null;
  const intensidad = INTENSIDADES.includes(e.intensidad) ? e.intensidad : "normal";
  const opciones = [
    { id: "", nombre: "Ninguno", descripcion: "Todo apagado." },
    ...EFECTOS,
  ];
  const opcionesHTML = opciones
    .map((o) => {
      const marcado = (e.id || "") === o.id ? " checked" : "";
      const probar = o.id
        ? `<a class="admin__efecto-probar" href="/?efecto=${encodeURIComponent(
            o.id
          )}&movimiento=1" target="_blank" rel="noopener"
            data-efecto-probar>Probar</a>`
        : "";
      const clave = o.id || "ninguno";
      return `<div class="admin__efecto">
          <input id="efecto-${clave}" type="radio" name="id"
                 value="${escapar(o.id)}"${marcado}>
          <label class="admin__efecto-texto" for="efecto-${clave}">
            <strong>${escapar(o.nombre)}</strong>
            <small>${escapar(o.descripcion)}</small>
          </label>
          ${probar}
        </div>`;
    })
    .join("");
  const intensidadHTML = INTENSIDADES.map(
    (v) =>
      `<option value="${v}"${v === intensidad ? " selected" : ""}>${v}</option>`
  ).join("");
  return `<section class="admin__bloque" aria-labelledby="efectos-titulo">
      <h2 id="efectos-titulo">Efectos de temporada</h2>
      <p class="admin__texto">
        Solo puede haber <strong>uno activo a la vez</strong>. Selecciona una
        opción y pulsa <strong>Aplicar efecto</strong>; para apagar todo usa
        <strong>Desactivar todo</strong>. Esta sección solo la ves tú; la cuenta
        de administración de la clienta no tiene acceso.
      </p>
      <p class="admin__estado">Ahora: ${
        actual ? escapar(actual.nombre) : "Todo apagado"
      }</p>
      <p class="admin__sub" id="efecto-movimiento" hidden></p>
      <form class="admin__form" method="post" action="/admin/efectos">
        <fieldset class="admin__efectos">
          <legend>Efecto</legend>
          ${opcionesHTML}
        </fieldset>
        <label for="efecto-intensidad">Intensidad</label>
        <select id="efecto-intensidad" name="intensidad">${intensidadHTML}</select>
        <div class="admin__efecto-botones">
          <button class="boton boton--rosa" type="submit">Aplicar efecto</button>
          <button class="boton boton--contorno" type="submit" name="accion"
                  value="apagar">Desactivar todo</button>
        </div>
      </form>
      <p class="admin__sub">
        “Probar” abre el sitio con tu sesión de super; los visitantes no ven el
        efecto hasta que lo guardes como activo.
      </p>
    </section>`;
};

const panelBloqueHTML = () => {
  const panel = datos.panel || {};
  const logo = archivoLogo();
  const logoTxt = logo
    ? `<img class="admin__logo" src="/media/${logo}?v=${Date.now()}" alt="Logo del panel">`
    : '<span class="admin__logo admin__logo--vacio">Sin logo</span>';
  return `<section class="admin__tarjetas" aria-label="Estado">
        <article class="admin__tarjeta">
          <h2>Panel</h2>
          <p class="admin__estado">${panel.url ? "Conectado" : "Sin conectar"}</p>
          <p class="admin__sub">
            ${escapar(panel.url || "")}<br>
            Última sincronización: ${escapar(panel.sincronizado || "")}
          </p>
        </article>
        <article class="admin__tarjeta">
          <h2>Color principal</h2>
          <p class="admin__color-fila">
            <span class="admin__color" style="background:${colorPrincipal()}"></span>
            <span>${colorPrincipal()}</span>
          </p>
          <p class="admin__sub">Se usa en botones, enlaces y detalles de la web.</p>
        </article>
        <article class="admin__tarjeta">
          <h2>Logo</h2>
          ${logoTxt}
          <p class="admin__sub">Se usa en la cabecera y como favicon.</p>
        </article>
      </section>

      <section class="admin__bloque">
        <h2>Conectar con el panel</h2>
        <form class="admin__form" method="post" action="/admin/panel">
          <label for="panel-url">URL del panel</label>
          <input id="panel-url" name="url" type="url" required
                 value="${escapar(panel.url || "")}" placeholder="https://panel.barujcosmetics.com">

          <label for="panel-token">Token del panel</label>
          <input id="panel-token" name="token" type="password"
                 autocomplete="off" spellcheck="false"
                 placeholder="Dejar vacío para conservar el actual">

          <p class="admin__sub">
            Usa el mismo token del agente de Conecta2. Si ya está guardado,
            deja el campo vacío.
          </p>

          <button class="boton boton--rosa" type="submit">Guardar y sincronizar</button>
        </form>
      </section>`;
};

const heroBloqueHTML = () => {
  const hero = datos.hero || {};
  const archivo = archivoHero();
  const info = archivo ? fs.statSync(path.join(DATOS_DIR, archivo)) : null;
  const escala = numeroHero(hero.escala, 0.2, 2.5, 1);
  const x = numeroHero(hero.x, -50, 50, 0);
  const y = numeroHero(hero.y, -50, 50, 0);
  const src = archivo
    ? ` src="/media/${archivo}?v=${Math.floor(info.mtimeMs)}"`
    : "";
  const t = textoHero();
  return `<section class="admin__bloque" aria-labelledby="hero-titulo">
        <h2 id="hero-titulo">Diseño del inicio</h2>
        <p class="admin__texto">
          La vista previa muestra el inicio completo: el texto a la izquierda y
          el PNG a la derecha. Puedes mover y ajustar el PNG, editar los textos
          y elegir la tipografía de cada uno; el color se mantiene.
        </p>

        <div class="admin__lienzo admin__hero-lienzo">
          <div class="hero admin__hero">
            <div class="contenedor hero__interior">
              <div class="hero__texto">
                <h1>
                  <span class="hero__linea" id="prev-linea" style="font-family: ${fuenteCss(
                    "titulo",
                    t.fuente_linea
                  )}">${escapar(t.linea)}</span>
                  <span class="hero__scripto" id="prev-scripto" style="font-family: ${fuenteCss(
                    "script",
                    t.fuente_scripto
                  )}">${escapar(t.scripto)}</span>
                </h1>
                <p class="hero__parrafo" id="prev-parrafo" style="font-family: ${fuenteCss(
                  "parrafo",
                  t.fuente_parrafo
                )}">${escapar(t.parrafo)}</p>
                <div class="hero__acciones" aria-hidden="true">
                  <span class="boton boton--rosa">Descubre Baruj</span>
                  <span class="boton boton--contorno">Ver categorías</span>
                </div>
              </div>

              <div class="collage collage--foto admin__collage" id="hero-preview" aria-hidden="true">
                <img class="collage__foto" id="hero-img"${src}
                     alt="" draggable="false"
                     style="--escala:${escala};--x:${x}%;--y:${y}%"
                     data-escala="${escala}" data-x="${x}" data-y="${y}"${archivo ? "" : " hidden"}>
                <span class="admin__sin-foto" id="hero-vacio"${archivo ? " hidden" : ""}>
                  Sube un PNG transparente para verlo aquí
                </span>
                ${CHISPAS}
              </div>
            </div>
          </div>
        </div>

        <div class="admin__hero-controles">
          <label class="admin__archivo" for="hero-archivo">Imagen PNG o WebP (máx. 10 MB)</label>
          <div class="admin__archivo-caja">
            <input id="hero-archivo" type="file" accept="image/png,image/webp"
                   class="admin__archivo-input">
            <label class="boton boton--contorno boton--compacto" for="hero-archivo">Elegir imagen</label>
            <span id="hero-archivo-nombre" class="admin__sub">Ningún archivo</span>
          </div>

          <label for="hero-escala">Tamaño</label>
          <input id="hero-escala" type="range" min="20" max="250" step="1"
                 value="${Math.round(escala * 100)}">
          <span class="admin__escala" id="hero-escala-valor">${Math.round(
            escala * 100
          )}%</span>

          <div class="admin__hero-botones">
            <button class="boton boton--rosa boton--compacto" id="hero-aplicar" type="button">Aplicar</button>
            <button class="boton boton--contorno boton--compacto" id="hero-reset" type="button">Restablecer</button>
            ${
              archivo
                ? `<button class="boton boton--contorno boton--compacto" id="hero-optimizar" type="button">Optimizar imagen actual</button>`
                : ""
            }
            <button class="boton boton--contorno boton--compacto" id="hero-quitar" type="button">Quitar imagen</button>
          </div>
          <p class="admin__sub" id="hero-estado" role="status"></p>
        </div>

        <p class="admin__sub">
          Si quitas la imagen, ese espacio queda vacío con el fondo normal y los
          arcos no vuelven.
        </p>

        <form class="admin__form admin__textos" method="post" action="/admin/textos/hero">
          <h3>Textos del inicio</h3>
          <p class="admin__sub">
            Cada bloque es un texto distinto del inicio. Escribe el texto y
            elige su tipografía; el color se mantiene.
          </p>

          <fieldset class="admin__campo">
            <legend>1. Título principal</legend>
            <label for="texto-linea">Texto del título</label>
            <input id="texto-linea" name="linea" type="text" maxlength="120"
                   value="${escapar(t.linea)}">
            <label for="fuente-linea">Tipografía</label>
            <select id="fuente-linea" name="fuente_linea">${opcionesFuente(
              "titulo",
              t.fuente_linea
            )}</select>
          </fieldset>

          <fieldset class="admin__campo">
            <legend>2. Frase</legend>
            <label for="texto-scripto">Texto de la frase</label>
            <input id="texto-scripto" name="scripto" type="text" maxlength="160"
                   value="${escapar(t.scripto)}">
            <label for="fuente-scripto">Tipografía</label>
            <select id="fuente-scripto" name="fuente_scripto">${opcionesFuente(
              "script",
              t.fuente_scripto
            )}</select>
          </fieldset>

          <fieldset class="admin__campo">
            <legend>3. Párrafo</legend>
            <label for="texto-parrafo">Texto del párrafo</label>
            <textarea id="texto-parrafo" name="parrafo" rows="4"
                      maxlength="600">${escapar(t.parrafo)}</textarea>
            <label for="fuente-parrafo">Tipografía</label>
            <select id="fuente-parrafo" name="fuente_parrafo">${opcionesFuente(
              "parrafo",
              t.fuente_parrafo
            )}</select>
          </fieldset>

          <fieldset class="admin__campo">
            <legend>4. Texto de categorías</legend>
            <label for="texto-categorias">
              Frase debajo de «Explora por categoría»
            </label>
            <input id="texto-categorias" name="categorias_texto" type="text"
                   maxlength="200" value="${escapar(textoCategorias())}">
            <p class="admin__sub">
              Solo cambia el texto; la tipografía y el tamaño se mantienen.
            </p>
          </fieldset>

          <fieldset class="admin__campo">
            <legend>5. Textos de la marca</legend>
            <label for="texto-marca-1">
              Primer párrafo (inicio y nosotros)
            </label>
            <textarea id="texto-marca-1" name="marca_1" rows="4"
                      maxlength="600">${escapar(textoMarca(1))}</textarea>
            <label for="texto-marca-2">
              Segundo párrafo (solo nosotros)
            </label>
            <textarea id="texto-marca-2" name="marca_2" rows="4"
                      maxlength="600">${escapar(textoMarca(2))}</textarea>
          </fieldset>

          <p class="admin__sub">
            Puedes cambiar el texto y la tipografía; el color se mantiene.
          </p>
          <button class="boton boton--rosa" type="submit">Guardar textos</button>
        </form>
      </section>`;
};

const fechaCatalogo = () => {
  const cat = catalogoWeb();
  const iso = cat && cat.sincronizado ? String(cat.sincronizado) : "";
  if (!iso) return "Todavía no se ha sincronizado";
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return iso;
  return fecha.toLocaleString("es-CO", {
    dateStyle: "medium",
    timeStyle: "short",
  });
};

/* Referencias de producto que usa el generador de PDF (panel y vendedores). */
const productosRefs = () => {
  const productos = productosCatalogo();
  const ocultos = productosOcultos();
  const destacados = productosDestacados();
  const publicos = new Set(
    productosPublicos().map((p) => normalizarRef(p.referencia))
  );
  return productos
    .filter((p) => p.referencia)
    .map((p) => {
      const normal = normalizarRef(p.referencia);
      const foto = fotoProducto(p.referencia);
      return {
        r: String(p.referencia),
        n: normal,
        c: compactaRef(p.referencia),
        f: Boolean(foto),
        img: foto,
        t: String(p.nombre || ""),
        pr: p.precio == null || p.precio === "" ? null : Number(p.precio),
        cat: String(p.categoria || ""),
        e: Number(p.existencia || 0),
        o: ocultos.has(normal),
        d: destacados.has(normal),
        pub: publicos.has(normal),
      };
    });
};

const productosBloqueHTML = () => {
  const lista = categoriasOrdenadas().filter((c) => c.presente !== false);
  const productos = productosCatalogo();
  const minimo = minimoExistencia();
  const refs = productosRefs();
  const conFoto = refs.filter((r) => r.f).length;
  const refsJson = JSON.stringify(refs).replace(/</g, "\\u003c");
  const tarjetaCategoria = (c, posicion) => {
    const codigo = escapar(c.codigo);
    const nombre = escapar(c.nombre);
    const detalle = escapar(c.detalle || "");
    const id = claveFoto(c.codigo);
    const foto = fotoCategoria(c);
    const portada = portadaPdf(c.codigo);
    const visible = c.visible === true;
    const cuenta = productos.filter(
      (p) => String(p.categoria || "") === String(c.codigo || "")
    ).length;
    const miniatura = foto
      ? `<img class="admin__categoria-img" src="${foto}" alt="" width="88" height="88" loading="lazy" decoding="async">`
      : '<span class="admin__categoria-img admin__categoria-img--vacia">Sin foto</span>';
    return `<article class="admin__categoria" data-codigo="${codigo}"
              data-categoria-card data-visible="${visible ? 1 : 0}">
            <div class="admin__categoria-media">${miniatura}</div>
            <div class="admin__categoria-datos">
              <strong>${nombre}</strong>
              <span class="admin__sub">
                Código ${codigo} · ${cuenta} ${
                  cuenta === 1 ? "producto" : "productos"
                }${c.activo ? "" : " · Inactiva en A2"}
              </span>
              ${detalle ? `<span class="admin__sub">${detalle}</span>` : ""}
            </div>
            <div class="admin__categoria-acciones">
              <div class="admin__orden">
                <button type="button" class="admin__orden-boton"
                        data-orden="subir" aria-label="Subir ${nombre}"
                        title="Subir" ${posicion === 0 ? "disabled" : ""}>
                  ↑
                </button>
                <button type="button" class="admin__orden-boton"
                        data-orden="bajar" aria-label="Bajar ${nombre}"
                        title="Bajar" ${
                          posicion === lista.length - 1 ? "disabled" : ""
                        }>
                  ↓
                </button>
              </div>
              <form class="admin__detalle" method="post"
                    action="/admin/categorias/detalle">
                <label for="cat-detalle-${id}">Texto debajo del nombre</label>
                <div class="admin__detalle-fila">
                  <input id="cat-detalle-${id}" name="detalle" type="text"
                         maxlength="80" value="${detalle}"
                         placeholder="Ej. Skin care">
                  <button class="boton boton--contorno boton--compacto"
                          type="submit">Guardar texto</button>
                </div>
                ${
                  c.detalleA2 && c.detalleA2 !== (c.detalle || "")
                    ? `<p class="admin__sub">En A2 dice «${escapar(
                        c.detalleA2
                      )}».
                         <button class="admin__enlace" type="submit"
                                 name="usarA2" value="1">Usar el del A2</button>
                       </p>`
                    : ""
                }
                <input type="hidden" name="codigo" value="${codigo}">
              </form>
              <form class="admin__visible" method="post"
                    action="/admin/categorias/visible">
                <input type="hidden" name="codigo" value="${codigo}">
                <label class="admin__switch">
                  <input type="checkbox" name="visible" value="1"
                         ${visible ? "checked" : ""} data-visible>
                  <span class="admin__switch-pista" aria-hidden="true">
                    <span class="admin__switch-bola"></span>
                  </span>
                  <span class="admin__switch-texto">${
                    visible ? "Visible" : "Oculta"
                  }</span>
                </label>
                <noscript>
                  <button class="boton boton--contorno boton--compacto"
                          type="submit">Aplicar</button>
                </noscript>
              </form>
              <form class="admin__foto" data-categoria-foto data-codigo="${codigo}">
                <input id="cat-foto-${id}" type="file" data-foto
                       accept="image/jpeg,image/png,image/webp"
                       class="admin__archivo-input">
                <label class="boton boton--contorno boton--compacto"
                       for="cat-foto-${id}">Poner foto</label>
                <span class="admin__sub" data-foto-nombre>${
                  foto ? "Foto actual" : "Sin foto"
                }</span>
                <p class="admin__sub" data-categoria-estado role="status"></p>
              </form>
              <form method="post"
                    action="/admin/categorias/foto/quitar"
                    data-categoria-quitar ${foto ? "" : "hidden"}
                    data-confirm="¿Quitar la foto de ${nombre}?">
                <input type="hidden" name="codigo" value="${codigo}">
                <button class="admin__enlace" type="submit">Quitar foto</button>
              </form>
              <div class="admin__pdf-categoria">
                <p class="admin__sub"><strong>PDF de la categoría</strong></p>
                <form class="admin__pdf-portada" data-pdf-portada data-codigo="${codigo}">
                  ${portada ? `<span class="admin__pdf-portada-mini"><img src="${escapar(portada)}" alt=""></span>` : ""}
                  <input id="pdf-${id}" type="file" data-pdf-portada-input
                         accept="image/jpeg,image/png,image/webp"
                         class="admin__archivo-input">
                  <label class="boton boton--contorno boton--compacto"
                         data-pdf-portada-boton
                         for="pdf-${id}">${
                           portada ? "Cambiar página 1" : "Subir página 1"
                         }</label>
                  <span class="admin__sub" data-pdf-portada-nombre>${
                    portada ? "Página 1 cargada" : "Sin página 1"
                  }</span>
                  <p class="admin__sub" data-pdf-portada-estado role="status"></p>
                </form>
                <a class="boton boton--rosa boton--compacto"
                   href="/pdf/categoria/${encodeURIComponent(c.codigo)}/${slugPdf(c.nombre)}.pdf">
                  Generar PDF
                </a>
              </div>
            </div>
          </article>`;
  };

  const visiblesCat = lista
    .map((c, posicion) => ({ c, posicion }))
    .filter(({ c }) => c.visible === true);
  const ocultasCat = lista
    .map((c, posicion) => ({ c, posicion }))
    .filter(({ c }) => c.visible !== true);
  const filasVisibles = visiblesCat
    .map(({ c, posicion }) => tarjetaCategoria(c, posicion))
    .join("");
  const filasOcultas = ocultasCat
    .map(({ c, posicion }) => tarjetaCategoria(c, posicion))
    .join("");
  const bloqueVisibles = filasVisibles
    ? filasVisibles
    : '<p class="admin__sub" data-categorias-vacio>No hay categorías visibles. Activa alguna desde «Categorías ocultas».</p>';
  const bloqueOcultas = `<details class="admin__categorias-ocultas"
              data-categorias-ocultas ${ocultasCat.length ? "" : "hidden"}>
            <summary>
              <span>Categorías ocultas</span>
              <span class="admin__ocultas-cuenta" data-ocultas-cuenta>${
                ocultasCat.length
              }</span>
            </summary>
            <p class="admin__sub">
              Estas categorías y sus productos no se muestran en la tienda.
              Activa una para publicarla en el carrusel.
            </p>
            <div class="admin__categorias" data-categorias-ocultas-lista>${
              filasOcultas
            }</div>
          </details>`;

  return `<section class="admin__bloque" aria-labelledby="productos-titulo">
        <h2 id="productos-titulo">Productos</h2>
        <p class="admin__texto">
          Las categorías y los productos vienen del A2. Aquí pones las fotos de
          las categorías y de los productos, eliges cuáles se muestran y desde
          qué existencia. Las fotos se reducen y optimizan solas antes de
          subirse.
        </p>

        <div class="admin__sync">
          <p class="admin__sub">
            <strong>Última sincronización:</strong> ${escapar(fechaCatalogo())}<br>
            ${lista.length} ${lista.length === 1 ? "categoría" : "categorías"} ·
            ${productos.length} ${
              productos.length === 1 ? "producto" : "productos"
            }
          </p>
          <form method="post" action="/admin/catalogo/sincronizar">
            <button class="boton boton--contorno boton--compacto" type="submit">
              Sincronizar ahora
            </button>
          </form>
        </div>

        <form class="admin__minimo" method="post"
              action="/admin/catalogo/minimo">
          <label for="minimo-existencia">
            Mostrar productos con existencia mínima
          </label>
          <div class="admin__minimo-fila">
            <input id="minimo-existencia" name="minimo" type="number"
                   min="0" max="99999" step="1" value="${minimo}">
            <button class="boton boton--contorno boton--compacto"
                    type="submit">Guardar</button>
          </div>
          <p class="admin__sub">
            Con 5 se muestran los productos que tengan 5 o más en existencia.
            Con 0 se muestran todos.
          </p>
        </form>

        <div class="admin__categorias" data-categorias-visibles>${bloqueVisibles}</div>
        ${bloqueOcultas}

        <div class="admin__productos">
          <h3>Productos de la tienda</h3>
          <p class="admin__texto">
            Busca por nombre o referencia. Desde aquí puedes ocultar o mostrar
            cada producto y marcar hasta <strong>10 destacados</strong> para el
            inicio.
          </p>
          <div class="admin__destacados">
            <div class="admin__destacados-cabecera">
              <h4>Destacados</h4>
              <span class="admin__sub" data-destacados-resumen></span>
            </div>
            <div class="admin__destacados-lista" data-destacados-lista></div>
          </div>
          <div class="admin__buscar">
            <input id="buscar-producto" type="search" autocomplete="off"
                   placeholder="Buscar por nombre o referencia…">
            <span class="admin__sub" data-productos-resumen></span>
          </div>
          <p class="admin__sub" data-productos-aviso role="status"></p>
          <div class="admin__productos-lista" data-productos-lista>
            <p class="admin__sub">Escribe al menos 2 letras para buscar.</p>
          </div>
        </div>

        <div class="admin__fotos-productos">
          <h3>Fotos de productos</h3>
          <p class="admin__texto">
            Sube las fotos nombradas con la referencia del producto
            (ejemplo: A001.jpg o A001.png). Se reducen y optimizan solas, y se
            enlazan por el código. Hay ${conFoto} de ${refs.length} con foto.
          </p>

          <fieldset class="admin__campo">
            <legend>Subir fotos</legend>
            <label for="fotos-archivos">Archivos</label>
            <input id="fotos-archivos" type="file" multiple
                   accept="image/jpeg,image/png,image/webp" data-fotos-multi>

            <label for="fotos-carpeta">O una carpeta completa</label>
            <input id="fotos-carpeta" type="file" multiple
                   webkitdirectory directory
                   accept="image/jpeg,image/png,image/webp" data-fotos-multi>

            <label class="admin__check">
              <input type="checkbox" data-reemplazar-fotos>
              Reemplazar las que ya tengan foto
            </label>

            <div class="admin__progreso" data-progreso hidden>
              <span class="admin__progreso-barra" data-progreso-barra></span>
            </div>
            <p class="admin__sub" data-fotos-estado role="status"></p>
            <p class="admin__sub" data-fotos-sin hidden></p>
            <button class="admin__enlace" type="button"
                    data-fotos-descargar hidden>Descargar nombres sin coincidencia</button>
          </fieldset>

          <script type="application/json"
                  id="productos-refs">${refsJson}</script>
        </div>
      </section>`;
};

const categoriasPdfVendedorHTML = () => {
  const lista = categoriasPublicas();
  if (!lista.length) {
    return '<p class="admin__sub">Todavía no hay categorías publicadas.</p>';
  }
  return `<div class="admin__pdf-catalogo">${lista
    .map((c) => {
      const codigo = escapar(c.id);
      const nombre = escapar(c.nombre);
      const portada = portadaPdf(c.id);
      return `<article class="admin__pdf-card">
          ${
            portada
              ? `<img class="admin__pdf-card__foto" src="${escapar(
                  portada
                )}" alt="" loading="lazy">`
              : '<span class="admin__pdf-card__vacia">Sin página 1</span>'
          }
          <h2>${nombre}</h2>
          ${
            portada
              ? `<a class="boton boton--rosa boton--compacto"
                     href="/pdf/categoria/${encodeURIComponent(c.id)}/${slugPdf(c.nombre)}.pdf">
                   Descargar PDF
                 </a>`
              : `<button type="button" class="boton boton--rosa boton--compacto"
                         disabled>Descargar PDF</button>`
          }
          ${
            portada
              ? ""
              : '<p class="admin__sub">La página 1 todavía no está cargada.</p>'
          }
        </article>`;
    })
    .join("")}</div>`;
};

const usuariosBloqueHTML = (sesion) => {
  const orden = { admin: 0, vendedor: 1 };
  const lista = usuariosVisibles(sesion).slice().sort(
    (a, b) =>
      (orden[a.rol] ?? 9) - (orden[b.rol] ?? 9) ||
      String(a.nombre || a.usuario).localeCompare(
        String(b.nombre || b.usuario), "es"
      )
  );
  const filas = lista.length
    ? lista
        .map((u) => {
          const nombre = escapar(u.nombre || u.usuario);
          const rol = u.rol === "admin" ? "Administrador" : "Vendedor";
          const minimo = minimoClave(u.rol);
          return `<article class="admin__usuario">
            <div class="admin__usuario-datos">
              <strong>${nombre}</strong>
              <span class="admin__sub">${escapar(u.usuario)} · ${rol}</span>
            </div>
            <div class="admin__usuario-acciones">
              <details class="admin__clave">
                <summary>Cambiar clave</summary>
                <form class="admin__form admin__form--fila" method="post" action="/admin/usuarios/clave">
                  <input type="hidden" name="id" value="${escapar(u.id)}">
                  <input type="password" name="clave" required minlength="${minimo}"
                         placeholder="Nueva clave" autocomplete="new-password">
                  <input type="password" name="repetir" required minlength="${minimo}"
                         placeholder="Repetir clave" autocomplete="new-password">
                  <button class="boton boton--contorno boton--compacto" type="submit">Guardar</button>
                </form>
              </details>
              <form method="post" action="/admin/usuarios/eliminar"
                    data-confirm="¿Eliminar a ${nombre}?">
                <input type="hidden" name="id" value="${escapar(u.id)}">
                <button class="boton boton--contorno boton--compacto" type="submit">Eliminar</button>
              </form>
            </div>
          </article>`;
        })
        .join("")
    : '<p class="admin__sub">Todavía no hay usuarios para mostrar.</p>';

  const selectorRol =
    sesion.rol === "super"
      ? `<label for="usuario-rol">Rol</label>
         <select id="usuario-rol" name="rol">
           <option value="vendedor">Vendedor</option>
           <option value="admin">Administrador</option>
         </select>`
      : '<input type="hidden" name="rol" value="vendedor">';

  const notaClave =
    sesion.rol === "super"
      ? '<p class="admin__sub">Vendedores: mínimo 2 caracteres. Administradores: mínimo 8.</p>'
      : '<p class="admin__sub">Mínimo 2 caracteres.</p>';

  return `<section class="admin__bloque" aria-labelledby="usuarios-titulo">
        <h2 id="usuarios-titulo">Usuarios</h2>
        <p class="admin__texto">
          ${
            sesion.rol === "super"
              ? "Puedes crear administradores y vendedores, cambiar sus claves y eliminarlos."
              : "Puedes crear vendedores, cambiar sus claves y eliminarlos."
          }
        </p>

        <form class="admin__form" method="post" action="/admin/usuarios/crear">
          <label for="usuario-nombre">Nombre</label>
          <input id="usuario-nombre" name="nombre" type="text" maxlength="60"
                 autocomplete="off" placeholder="Nombre completo">

          <label for="usuario-cuenta">Usuario</label>
          <input id="usuario-cuenta" name="usuario" type="text" required
                 minlength="3" maxlength="30" pattern="[A-Za-z0-9._-]{3,30}"
                 autocomplete="off" autocapitalize="none" spellcheck="false"
                 placeholder="Ej. vendedor03">

          <label for="usuario-clave">Clave</label>
          <input id="usuario-clave" name="clave" type="password" required
                 minlength="2" autocomplete="new-password">

          <label for="usuario-repetir">Repetir clave</label>
          <input id="usuario-repetir" name="repetir" type="password" required
                 minlength="2" autocomplete="new-password">

          ${notaClave}

          ${selectorRol}

          <button class="boton boton--rosa" type="submit">Crear usuario</button>
        </form>

        <div class="admin__usuarios">${filas}</div>
      </section>`;
};

const pieSesionHTML = (sesion) => {
  if (sesion.rol === "super") {
    return '<p class="admin__sub admin__cuenta">Sesión de administración.</p>';
  }
  const usuario = datos.usuarios.find((u) => u.usuario === sesion.u);
  const nombre = usuario ? usuario.nombre || usuario.usuario : sesion.u;
  return `<p class="admin__sub admin__cuenta">Sesión de administrador: <strong>${escapar(
    nombre
  )}</strong></p>`;
};

/* ---------- rutas ---------- */

const manejar = async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const ruta = url.pathname;
  const metodo = req.method;
  const sesion = sesionValida(sesionDe(req));

  if (metodo !== "GET" && metodo !== "HEAD" && metodo !== "POST") {
    responder(req, res, 405, "text/plain; charset=utf-8", "Método no permitido");
    return;
  }

  if (ruta === "/health") {
    responder(req, res, 200, "text/plain; charset=utf-8", "ok");
    return;
  }

  if (ruta.startsWith("/media/productos/")) {
    if (metodo !== "GET" && metodo !== "HEAD") {
      responder(req, res, 405, "text/plain; charset=utf-8", "Método no permitido");
      return;
    }
    const nombre = ruta.slice("/media/productos/".length);
    if (!/^pro-[a-f0-9]{12}\.(webp|png|jpg|jpeg)$/i.test(nombre)) {
      responder(req, res, 404, "text/plain; charset=utf-8", "No encontrado");
      return;
    }
    servirArchivo(req, res, path.join(DATOS_DIR, "productos", nombre));
    return;
  }

  if (ruta.startsWith("/media/categorias/")) {
    if (metodo !== "GET" && metodo !== "HEAD") {
      responder(req, res, 405, "text/plain; charset=utf-8", "Método no permitido");
      return;
    }
    const nombre = ruta.slice("/media/categorias/".length);
    if (!/^cat-[a-z0-9-]+\.(webp|png|jpg|jpeg)$/i.test(nombre)) {
      responder(req, res, 404, "text/plain; charset=utf-8", "No encontrado");
      return;
    }
    servirArchivo(req, res, path.join(DATOS_DIR, "categorias", nombre));
    return;
  }

  if (ruta.startsWith("/media/pdf-categorias/")) {
    if (metodo !== "GET" && metodo !== "HEAD") {
      responder(req, res, 405, "text/plain; charset=utf-8", "Método no permitido");
      return;
    }
    const nombre = ruta.slice("/media/pdf-categorias/".length);
    if (!/^pdf-[a-f0-9]{12}\.(webp|png|jpg|jpeg)$/i.test(nombre)) {
      responder(req, res, 404, "text/plain; charset=utf-8", "No encontrado");
      return;
    }
    servirArchivo(req, res, path.join(CARPETA_PDF_CATEGORIAS, nombre));
    return;
  }

  if (ruta.startsWith("/media/")) {
    if (metodo !== "GET" && metodo !== "HEAD") {
      responder(req, res, 405, "text/plain; charset=utf-8", "Método no permitido");
      return;
    }
    servirMedia(req, res, ruta.slice("/media/".length));
    return;
  }

  if (ruta === "/favicon.ico") {
    redirigir(req, res, favicon().href);
    return;
  }

  if (
    ruta.startsWith("/css/") ||
    ruta.startsWith("/js/") ||
    ruta.startsWith("/assets/") ||
    ruta === "/robots.txt"
  ) {
    if (metodo !== "GET" && metodo !== "HEAD") {
      responder(req, res, 405, "text/plain; charset=utf-8", "Método no permitido");
      return;
    }
    servirPublico(req, res, ruta);
    return;
  }

  // primera puesta en marcha
  if (!haySuper()) {
    if (ruta === "/instalar") {
      if (metodo === "GET" || metodo === "HEAD") {
        paginaSimple(req, res, "instalar", {
          ERROR: avisoError(url.searchParams.get("error")),
          SESION: null,
        });
        return;
      }
      if (metodo === "POST") {
        const campos = await formulario(req);
        const nombre = String(campos.get("nombre") || "").trim();
        const usuario = String(campos.get("usuario") || "").trim();
        const clave = String(campos.get("clave") || "");
        const repetir = String(campos.get("repetir") || "");
        if (!/^[a-zA-Z0-9._-]{3,30}$/.test(usuario)) {
          redirigir(req, res, "/instalar?error=usuario");
          return;
        }
        if (clave.length < 8 || clave !== repetir) {
          redirigir(req, res, "/instalar?error=clave");
          return;
        }
        if (haySuper()) {
          redirigir(req, res, "/entrar");
          return;
        }
        datos.super = {
          nombre: nombre.slice(0, 60) || usuario,
          usuario: usuario.toLowerCase(),
          clave: hashClave(clave),
          creado: new Date().toISOString(),
        };
        guardarDatos();
        const cookie = cookieSesion(
          req,
          crearSesion("super", datos.super.usuario, 0),
          DURACION / 1000
        );
        redirigir(req, res, "/admin", { "Set-Cookie": cookie });
        return;
      }
    }
    redirigir(req, res, "/instalar");
    return;
  }

  if (ruta === "/instalar") {
    redirigir(req, res, "/entrar");
    return;
  }

  // acceso
  if (ruta === "/entrar") {
    if (metodo === "GET" || metodo === "HEAD") {
      if (sesion && (sesion.rol === "admin" || sesion.rol === "super")) {
        redirigir(req, res, "/admin");
        return;
      }
      if (sesion?.rol === "vendedor") {
        redirigir(req, res, "/vendedor");
        return;
      }
      paginaSimple(req, res, "entrar", {
        ERROR: avisoError(url.searchParams.get("error")),
        SESION: null,
      });
      return;
    }
    responder(req, res, 405, "text/plain; charset=utf-8", "Método no permitido");
    return;
  }

  if (ruta === "/entrar/admin" && metodo === "POST") {
    const ip = ipDe(req);
    if (bloqueado(ip)) {
      redirigir(req, res, "/entrar?error=intentos");
      return;
    }
    const campos = await formulario(req);
    const usuario = String(campos.get("usuario") || "").trim().toLowerCase();
    const clave = String(campos.get("clave") || "");
    const raiz = datos.super || {};
    let rol = "";
    let version = 0;
    if (raiz.clave && raiz.usuario === usuario && claveOk(clave, raiz.clave)) {
      rol = "super";
    } else {
      const admin = buscarUsuario(usuario, "admin");
      if (admin && claveOk(clave, admin.clave)) {
        rol = "admin";
        version = Number(admin.v || 0);
      }
    }
    if (!rol) {
      anotarFallo(ip);
      redirigir(req, res, "/entrar?error=admin");
      return;
    }
    intentos.delete(ip);
    const cookie = cookieSesion(
      req,
      crearSesion(rol, usuario, version),
      DURACION / 1000
    );
    redirigir(req, res, "/admin", { "Set-Cookie": cookie });
    return;
  }

  if (ruta === "/entrar/vendedor" && metodo === "POST") {
    const ip = ipDe(req);
    if (bloqueado(ip)) {
      redirigir(req, res, "/entrar?error=intentos");
      return;
    }
    const campos = await formulario(req);
    const usuario = String(
      campos.get("usuario") || campos.get("codigo") || ""
    ).trim().toLowerCase();
    const clave = String(campos.get("clave") || "");
    const vendedor = usuario && clave ? buscarUsuario(usuario, "vendedor") : null;
    if (!vendedor || !claveOk(clave, vendedor.clave)) {
      anotarFallo(ip);
      redirigir(req, res, "/entrar?error=vendedor");
      return;
    }
    intentos.delete(ip);
    const cookie = cookieSesion(
      req,
      crearSesion("vendedor", vendedor.usuario, Number(vendedor.v || 0)),
      DURACION / 1000
    );
    redirigir(req, res, "/vendedor", { "Set-Cookie": cookie });
    return;
  }

  if (ruta === "/salir" && metodo === "POST") {
    redirigir(req, res, "/", { "Set-Cookie": cookieSesion(req, "", 0) });
    return;
  }

  // administración
  if (ruta === "/admin") {
    if (!sesion || (sesion.rol !== "admin" && sesion.rol !== "super")) {
      redirigir(
        req,
        res,
        sesion && sesion.rol === "vendedor" ? "/vendedor" : "/entrar"
      );
      return;
    }
    if (metodo !== "GET" && metodo !== "HEAD") {
      responder(req, res, 405, "text/plain; charset=utf-8", "Método no permitido");
      return;
    }
    const esSuper = sesion.rol === "super";
    const cuenta = esSuper
      ? null
      : datos.usuarios.find(
          (u) => u.usuario === sesion.u && u.rol === "admin"
        );
    const nombre = cuenta ? cuenta.nombre || cuenta.usuario : "";
    const secciones = esSuper
      ? [
          ["configuracion", "Configuración"],
          ["efectos", "Efectos"],
          ["diseno", "Diseño"],
          ["productos", "Productos"],
          ["usuarios", "Usuarios"],
        ]
      : [
          ["diseno", "Diseño"],
          ["productos", "Productos"],
          ["usuarios", "Usuarios"],
        ];
    const pedida = String(url.searchParams.get("tab") || "diseno");
    const tab = secciones.some(([id]) => id === pedida) ? pedida : "diseno";
    const bloques = {
      configuracion: esSuper ? panelBloqueHTML() : "",
      efectos: esSuper ? efectosBloqueHTML() : "",
      diseno: heroBloqueHTML(),
      productos: productosBloqueHTML(),
      usuarios: usuariosBloqueHTML(sesion),
    };
    const TABS = secciones
      .map(
        ([id, etiqueta]) =>
          `<a class="admin__tab${id === tab ? " activo" : ""}" href="/admin?tab=${id}"${
            id === tab ? ' aria-current="page"' : ""
          }>${etiqueta}</a>`
      )
      .join("");
    paginaSimple(req, res, "admin", {
      SESION: sesion,
      TITULO_ADMIN: esSuper ? "Administración" : `Hola, ${escapar(nombre)}`,
      TABS: TABS,
      BLOQUE: bloques[tab],
      PIE_SESION: pieSesionHTML(sesion),
      AVISO:
        avisoOk(url.searchParams.get("ok")) ||
        avisoError(url.searchParams.get("error")),
    });
    return;
  }

  if (ruta === "/admin/panel" && metodo === "POST") {
    if (!sesion) {
      redirigir(req, res, "/entrar");
      return;
    }
    if (sesion.rol !== "super") {
      redirigir(req, res, "/admin?error=permiso&tab=configuracion");
      return;
    }
    const campos = await formulario(req);
    const urlPanelNueva = String(campos.get("url") || "").trim();
    const tokenNuevo = String(campos.get("token") || "").trim();
    const token = tokenNuevo || String((datos.panel && datos.panel.token) || "");
    if (!urlPanelNueva || !token) {
      redirigir(req, res, "/admin?error=datos&tab=configuracion");
      return;
    }
    let resultado;
    try {
      resultado = await sincronizarPanel(urlPanelNueva, token);
    } catch (e) {
      const codigo = ["url", "token", "conexion", "panel"].includes(e.message)
        ? e.message
        : "conexion";
      redirigir(req, res, `/admin?error=${codigo}&tab=configuracion`);
      return;
    }
    datos.panel = {
      ...(datos.panel || {}),
      url: urlPanelNueva.replace(/\/+$/, ""),
      token,
      sincronizado: new Date().toISOString().slice(0, 19).replace("T", " "),
    };
    if (resultado.color) datos.panel.color = resultado.color;
    guardarLogo(resultado.logo);
    guardarDatos();
    try {
      await sincronizarCatalogo();
    } catch (_) {}
    redirigir(req, res, "/admin?ok=1&tab=configuracion");
    return;
  }

  // efectos de temporada (solo super)
  if (ruta === "/admin/efectos" && metodo === "POST") {
    if (!sesion) {
      redirigir(req, res, "/entrar");
      return;
    }
    if (sesion.rol !== "super") {
      redirigir(req, res, "/admin?error=permiso&tab=efectos");
      return;
    }
    const campos = await formulario(req);
    const accion = String(campos.get("accion") || "");
    let id = String(campos.get("id") || "").trim();
    if (accion === "apagar") id = "";
    if (id && !EFECTOS.some((e) => e.id === id)) {
      redirigir(req, res, "/admin?error=efecto&tab=efectos");
      return;
    }
    let intensidad = String(campos.get("intensidad") || "normal");
    if (!INTENSIDADES.includes(intensidad)) intensidad = "normal";
    datos.efecto = { id, intensidad };
    guardarDatos();
    console.log(`[efectos] guardado: ${id || "ninguno"} · ${intensidad}`);
    redirigir(req, res, "/admin?ok=efecto&tab=efectos");
    return;
  }

  // usuarios del sitio
  if (ruta === "/admin/usuarios/crear" && metodo === "POST") {
    if (!sesion || (sesion.rol !== "admin" && sesion.rol !== "super")) {
      redirigir(req, res, "/entrar");
      return;
    }
    const campos = await formulario(req);
    const nombre = String(campos.get("nombre") || "").trim().slice(0, 60);
    const usuario = String(campos.get("usuario") || "").trim().toLowerCase();
    const clave = String(campos.get("clave") || "");
    const repetir = String(campos.get("repetir") || "");
    const rol = String(campos.get("rol") || "vendedor");
    if (!puedeGestionar(sesion, rol)) {
      redirigir(req, res, "/admin?error=permiso&tab=usuarios");
      return;
    }
    const raiz = String((datos.super && datos.super.usuario) || "").toLowerCase();
    if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) {
      redirigir(req, res, "/admin?error=usuario&tab=usuarios");
      return;
    }
    if (usuario === raiz || buscarUsuario(usuario)) {
      redirigir(req, res, "/admin?error=existe&tab=usuarios");
      return;
    }
    if (clave.length < minimoClave(rol) || clave !== repetir) {
      redirigir(req, res, "/admin?error=clave&tab=usuarios");
      return;
    }
    datos.usuarios.push({
      id: crypto.randomUUID(),
      nombre: nombre || usuario,
      usuario,
      clave: hashClave(clave),
      rol,
      v: 1,
      creado: new Date().toISOString(),
    });
    guardarDatos();
    redirigir(req, res, "/admin?ok=usuario&tab=usuarios");
    return;
  }

  if (ruta === "/admin/usuarios/clave" && metodo === "POST") {
    if (!sesion || (sesion.rol !== "admin" && sesion.rol !== "super")) {
      redirigir(req, res, "/entrar");
      return;
    }
    const campos = await formulario(req);
    const id = String(campos.get("id") || "");
    const objetivo = datos.usuarios.find((u) => u.id === id);
    if (!objetivo || !puedeGestionar(sesion, objetivo.rol)) {
      redirigir(req, res, "/admin?error=permiso&tab=usuarios");
      return;
    }
    const clave = String(campos.get("clave") || "");
    const repetir = String(campos.get("repetir") || "");
    if (clave.length < minimoClave(objetivo.rol) || clave !== repetir) {
      redirigir(req, res, "/admin?error=clave&tab=usuarios");
      return;
    }
    objetivo.clave = hashClave(clave);
    objetivo.v = Number(objetivo.v || 0) + 1;
    guardarDatos();
    redirigir(req, res, "/admin?ok=clave&tab=usuarios");
    return;
  }

  if (ruta === "/admin/usuarios/eliminar" && metodo === "POST") {
    if (!sesion || (sesion.rol !== "admin" && sesion.rol !== "super")) {
      redirigir(req, res, "/entrar");
      return;
    }
    const campos = await formulario(req);
    const id = String(campos.get("id") || "");
    const objetivo = datos.usuarios.find((u) => u.id === id);
    if (!objetivo || !puedeGestionar(sesion, objetivo.rol)) {
      redirigir(req, res, "/admin?error=permiso&tab=usuarios");
      return;
    }
    datos.usuarios = datos.usuarios.filter((u) => u.id !== id);
    guardarDatos();
    redirigir(req, res, "/admin?ok=eliminado&tab=usuarios");
    return;
  }

  // categorías y catálogo del panel
  const puedeCategorias =
    sesion && (sesion.rol === "admin" || sesion.rol === "super");

  const categoriaPorCodigo = (codigo) =>
    categoriasCatalogo().find((c) => String(c.codigo) === String(codigo));

  // PDF del catálogo generado en el servidor (sin caché: se arma en cada clic).
  if (ruta.startsWith("/pdf/categoria/") && metodo === "GET") {
    if (!sesion) {
      redirigir(req, res, "/entrar");
      return;
    }
    let codigo = "";
    try {
      const partes = ruta.slice("/pdf/categoria/".length)
        .split("/").filter(Boolean);
      codigo = decodeURIComponent(partes[0] || "");
    } catch (_) {
      codigo = "";
    }
    const categoria = codigo
      ? categoriaPorCodigo(codigo) ||
        categoriasPublicas().find((c) => String(c.id) === String(codigo))
      : null;
    if (!categoria) {
      responder(req, res, 404, "text/plain; charset=utf-8",
        "Categoría no encontrada.");
      return;
    }
    const codigoCategoria = String(categoria.codigo ?? categoria.id ?? codigo);
    if (sesion.rol === "vendedor") {
      const visible = categoriasPublicas().some(
        (c) => String(c.id) === codigoCategoria
      );
      if (!visible) {
        responder(req, res, 403, "text/plain; charset=utf-8",
          "No tienes acceso a esta categoría.");
        return;
      }
    }
    const portada = portadaPdf(codigoCategoria);
    if (!portada) {
      responder(req, res, 409, "text/plain; charset=utf-8",
        "Primero sube la página 1 de esta categoría.");
      return;
    }
    const html = vista("pdf-render", {
      ...variablesBase(req, sesion),
      BASE_URL: `http://127.0.0.1:${PUERTO}/`,
      TITULO_PDF: escapar(categoria.nombre || "Catálogo"),
      JS_PDF_RENDER: `/js/pdf-render.js?v=${VERSION}`,
      REFS_JSON: JSON.stringify(productosRefs()).replace(/</g, "\\u003c"),
      PDF_DATOS_JSON: JSON.stringify({
        codigo: codigoCategoria,
        nombre: String(categoria.nombre || ""),
        portada,
      }).replace(/</g, "\\u003c"),
    });
    try {
      const pdf = await generarPdfHtml(html);
      responder(req, res, 200, "application/pdf", pdf, {
        "Content-Disposition":
          `inline; filename="${slugPdf(categoria.nombre)}.pdf"`,
        "Content-Length": pdf.length,
        "Accept-Ranges": "none",
        "Cache-Control": "no-store, max-age=0",
      });
    } catch (e) {
      console.error("PDF categoría", codigoCategoria, e);
      responder(req, res, 500, "text/plain; charset=utf-8",
        "No se pudo generar el PDF. Intenta de nuevo.");
    }
    return;
  }

  if (ruta === "/admin/catalogo/minimo" && metodo === "POST") {
    if (!puedeCategorias) {
      redirigir(req, res, "/entrar");
      return;
    }
    const campos = await formulario(req);
    const valor = Number(String(campos.get("minimo") || "").replace(",", "."));
    datos.minimoExistencia = Number.isFinite(valor)
      ? Math.max(0, Math.min(99999, Math.floor(valor)))
      : 0;
    guardarDatos();
    if (url.searchParams.get("ajax") === "1") {
      responderJson(req, res, 200, {
        ok: true,
        minimo: datos.minimoExistencia,
      });
      return;
    }
    redirigir(req, res, "/admin?ok=minimo&tab=productos");
    return;
  }

  if (ruta === "/admin/productos/foto" && metodo === "POST") {
    if (!puedeCategorias) {
      responderJson(req, res, 401, { error: "sesion" });
      return;
    }
    const referencia = String(url.searchParams.get("referencia") || "");
    const buscada = normalizarRef(referencia);
    const producto = productosCatalogo().find(
      (p) => normalizarRef(p.referencia) === buscada
    );
    if (!producto) {
      responderJson(req, res, 404, { error: "producto" });
      return;
    }
    let bytes = Buffer.alloc(0);
    try {
      bytes = await leerBinario(req, MAX_FOTO_PRODUCTO);
    } catch (_) {
      responderJson(req, res, 413, { error: "foto" });
      return;
    }
    if (!bytes.length || !extensionImagen(bytes)) {
      responderJson(req, res, 400, { error: "foto" });
      return;
    }
    const nombre = guardarFotoProducto(producto.referencia, bytes);
    if (!nombre) {
      responderJson(req, res, 400, { error: "foto" });
      return;
    }
    responderJson(req, res, 200, {
      ok: true,
      foto: fotoProducto(producto.referencia),
    });
    return;
  }

  if (ruta === "/admin/categorias/foto/quitar" && metodo === "POST") {
    if (!puedeCategorias) {
      redirigir(req, res, "/entrar");
      return;
    }
    const campos = await formulario(req);
    const codigo = String(campos.get("codigo") || "");
    const categoria = categoriaPorCodigo(codigo);
    if (!categoria) {
      redirigir(req, res, "/admin?error=categoria&tab=productos");
      return;
    }
    const archivo = String(categoria.foto || "");
    if (/^cat-[a-z0-9-]+\.(webp|png|jpg|jpeg)$/i.test(archivo)) {
      try {
        fs.unlinkSync(path.join(DATOS_DIR, "categorias", archivo));
      } catch (_) {}
    }
    borrarFotoCategoria(claveFoto(codigo));
    categoria.foto = "";
    guardarDatos();
    if (url.searchParams.get("ajax") === "1") {
      responderJson(req, res, 200, { ok: true });
      return;
    }
    redirigir(req, res, "/admin?ok=foto-quitada&tab=productos");
    return;
  }

  if (ruta === "/admin/productos/estado" && metodo === "POST") {
    if (!puedeCategorias) {
      responderJson(req, res, 401, { error: "sesion" });
      return;
    }
    const campos = await formulario(req);
    const normal = normalizarRef(campos.get("referencia") || "");
    const campo = String(campos.get("campo") || "");
    const valor = campos.get("valor") === "1";
    const existe = productosCatalogo().some(
      (p) => normalizarRef(p.referencia) === normal
    );
    if (!existe) {
      responderJson(req, res, 404, { error: "producto" });
      return;
    }
    if (campo === "oculto") {
      const ocultos = productosOcultos();
      if (valor) ocultos.add(normal);
      else ocultos.delete(normal);
      datos.productosOcultos = [...ocultos];
    } else if (campo === "destacado") {
      const destacados = productosDestacados();
      if (valor && !destacados.has(normal) && destacados.size >= 10) {
        responderJson(req, res, 409, {
          error: "maximo",
          destacados: destacados.size,
        });
        return;
      }
      if (valor) destacados.add(normal);
      else destacados.delete(normal);
      datos.productosDestacados = [...destacados];
    } else {
      responderJson(req, res, 400, { error: "campo" });
      return;
    }
    guardarDatos();
    responderJson(req, res, 200, {
      ok: true,
      oculto: productosOcultos().has(normal),
      destacado: productosDestacados().has(normal),
      totalDestacados: productosDestacados().size,
    });
    return;
  }

  if (ruta === "/admin/categorias/detalle" && metodo === "POST") {
    if (!puedeCategorias) {
      redirigir(req, res, "/entrar");
      return;
    }
    const campos = await formulario(req);
    const codigo = String(campos.get("codigo") || "");
    const categoria = categoriaPorCodigo(codigo);
    if (!categoria) {
      redirigir(req, res, "/admin?error=categoria&tab=productos");
      return;
    }
    if (campos.get("usarA2") === "1") {
      categoria.detalle = String(categoria.detalleA2 || "");
      categoria.detallePropio = false;
    } else {
      categoria.detalle = String(campos.get("detalle") || "")
        .trim()
        .slice(0, 80);
      categoria.detallePropio = true;
    }
    guardarDatos();
    if (url.searchParams.get("ajax") === "1") {
      responderJson(req, res, 200, {
        ok: true,
        detalle: categoria.detalle,
        detalleA2: String(categoria.detalleA2 || ""),
        detallePropio: categoria.detallePropio === true,
      });
      return;
    }
    redirigir(req, res, "/admin?ok=detalle&tab=productos");
    return;
  }

  if (ruta === "/admin/categorias/orden" && metodo === "POST") {
    if (!puedeCategorias) {
      redirigir(req, res, "/entrar");
      return;
    }
    const campos = await formulario(req);
    const codigo = String(campos.get("codigo") || "");
    const direccion = String(campos.get("direccion") || "");
    const lista = categoriasOrdenadas().filter(
      (c) => c.presente !== false
    );
    const indice = lista.findIndex(
      (c) => String(c.codigo) === codigo
    );
    if (indice < 0) {
      redirigir(req, res, "/admin?error=categoria&tab=productos");
      return;
    }
    const destino = direccion === "subir" ? indice - 1 : indice + 1;
    if (destino >= 0 && destino < lista.length) {
      const cambiado = lista[indice];
      lista[indice] = lista[destino];
      lista[destino] = cambiado;
    }
    datos.ordenCategorias = lista.map((c) => String(c.codigo));
    guardarDatos();
    if (url.searchParams.get("ajax") === "1") {
      responderJson(req, res, 200, {
        ok: true,
        orden: datos.ordenCategorias,
      });
      return;
    }
    redirigir(req, res, "/admin?ok=orden&tab=productos");
    return;
  }

  if (ruta === "/admin/categorias/visible" && metodo === "POST") {
    if (!puedeCategorias) {
      redirigir(req, res, "/entrar");
      return;
    }
    const campos = await formulario(req);
    const codigo = String(campos.get("codigo") || "");
    const visible =
      campos.get("visible") === "1" ||
      campos.get("visible") === "on" ||
      campos.get("visible") === "true";
    const categoria = categoriaPorCodigo(codigo);
    if (!categoria) {
      redirigir(req, res, "/admin?error=categoria&tab=productos");
      return;
    }
    categoria.visible = visible;
    guardarDatos();
    console.log(
      `Categoría ${codigo}: ${visible ? "visible" : "oculta"} en la tienda`
    );
    if (url.searchParams.get("ajax") === "1") {
      responderJson(req, res, 200, { ok: true, visible });
      return;
    }
    redirigir(req, res, "/admin?ok=visible&tab=productos");
    return;
  }

  if (ruta === "/admin/categorias/foto" && metodo === "POST") {
    if (!puedeCategorias) {
      responderJson(req, res, 401, { error: "sesion" });
      return;
    }
    const codigo = String(url.searchParams.get("codigo") || "");
    const categoria = categoriaPorCodigo(codigo);
    if (!categoria) {
      responderJson(req, res, 404, { error: "categoria" });
      return;
    }
    let bytes = Buffer.alloc(0);
    try {
      bytes = await leerBinario(req, MAX_CATEGORIA);
    } catch (_) {
      responderJson(req, res, 413, { error: "foto" });
      return;
    }
    if (!bytes.length || !extensionImagen(bytes)) {
      responderJson(req, res, 400, { error: "foto" });
      return;
    }
    const nombre = guardarFotoCategoria(claveFoto(codigo), bytes);
    if (!nombre) {
      responderJson(req, res, 400, { error: "foto" });
      return;
    }
    categoria.foto = nombre;
    guardarDatos();
    responderJson(req, res, 200, { ok: true, foto: fotoCategoria(categoria) });
    return;
  }

  if (ruta === "/admin/categorias/pdf" && metodo === "POST") {
    if (!puedeCategorias) {
      responderJson(req, res, 401, { error: "sesion" });
      return;
    }
    const codigo = String(url.searchParams.get("codigo") || "");
    if (!categoriaPorCodigo(codigo)) {
      responderJson(req, res, 404, { error: "categoria" });
      return;
    }
    let bytes = Buffer.alloc(0);
    try {
      bytes = await leerBinario(req, MAX_CATEGORIA);
    } catch (_) {
      responderJson(req, res, 413, { error: "imagen" });
      return;
    }
    if (!bytes.length || !extensionImagen(bytes)) {
      responderJson(req, res, 400, { error: "imagen" });
      return;
    }
    const imagen = guardarPortadaPdf(codigo, bytes);
    if (!imagen) {
      responderJson(req, res, 400, { error: "imagen" });
      return;
    }
    responderJson(req, res, 200, { ok: true, imagen });
    return;
  }

  if (ruta === "/admin/catalogo/sincronizar" && metodo === "POST") {
    if (!puedeCategorias) {
      redirigir(req, res, "/entrar");
      return;
    }
    try {
      await sincronizarCatalogo();
    } catch (e) {
      const codigo = ["panel_no", "token", "conexion", "panel", "panel_viejo"]
        .includes(e.message)
        ? e.message
        : "sincronizar";
      redirigir(req, res, `/admin?error=${codigo}&tab=productos`);
      return;
    }
    redirigir(req, res, "/admin?ok=catalogo&tab=productos");
    return;
  }

  // imagen del inicio
  if (ruta === "/admin/hero" && metodo === "POST") {
    if (!sesion) {
      responder(req, res, 401, "application/json; charset=utf-8",
        JSON.stringify({ error: "sesion" }));
      return;
    }
    if (sesion.rol !== "admin" && sesion.rol !== "super") {
      responder(req, res, 403, "application/json; charset=utf-8",
        JSON.stringify({ error: "permiso" }));
      return;
    }
    let bytes;
    try {
      bytes = await leerBinario(req, MAX_HERO);
    } catch (_) {
      responder(req, res, 413, "application/json; charset=utf-8",
        JSON.stringify({ error: "imagen" }));
      return;
    }
    const extension = extensionImagen(bytes);
    if (!bytes.length || !["png", "webp"].includes(extension)) {
      responder(req, res, 400, "application/json; charset=utf-8",
        JSON.stringify({ error: "imagen" }));
      return;
    }
    const escala = numeroHero(url.searchParams.get("escala"), 0.2, 2.5, 1);
    const x = numeroHero(url.searchParams.get("x"), -50, 50, 0);
    const y = numeroHero(url.searchParams.get("y"), -50, 50, 0);
    fs.mkdirSync(DATOS_DIR, { recursive: true, mode: 0o700 });
    const archivo = `hero.${extension}`;
    const destino = path.join(DATOS_DIR, archivo);
    const temporal = destino + ".tmp";
    fs.writeFileSync(temporal, bytes, { mode: 0o600 });
    fs.renameSync(temporal, destino);
    for (const otra of ["hero.png", "hero.webp"]) {
      if (otra === archivo) continue;
      try {
        fs.unlinkSync(path.join(DATOS_DIR, otra));
      } catch (_) {}
    }
    datos.hero = {
      reemplazado: true,
      archivo,
      escala,
      x,
      y,
    };
    guardarDatos();
    responder(req, res, 200, "application/json; charset=utf-8",
      JSON.stringify({ ok: true }));
    return;
  }

  if (ruta === "/admin/hero/ajustar" && metodo === "POST") {
    if (!sesion) {
      responder(req, res, 401, "application/json; charset=utf-8",
        JSON.stringify({ error: "sesion" }));
      return;
    }
    if (sesion.rol !== "admin" && sesion.rol !== "super") {
      responder(req, res, 403, "application/json; charset=utf-8",
        JSON.stringify({ error: "permiso" }));
      return;
    }
    if (!archivoHero()) {
      responder(req, res, 400, "application/json; charset=utf-8",
        JSON.stringify({ error: "hero" }));
      return;
    }
    const cuerpo = await leerCuerpo(req, 20000);
    let ajuste;
    try {
      ajuste = JSON.parse(cuerpo);
    } catch (_) {
      ajuste = Object.fromEntries(new URLSearchParams(cuerpo));
    }
    const escala = numeroHero(
      ajuste.escala, 0.2, 2.5, datos.hero.escala
    );
    const x = numeroHero(ajuste.x, -50, 50, datos.hero.x);
    const y = numeroHero(ajuste.y, -50, 50, datos.hero.y);
    datos.hero = {
      reemplazado: true,
      archivo: String((datos.hero && datos.hero.archivo) || "hero.png"),
      escala,
      x,
      y,
    };
    guardarDatos();
    responder(req, res, 200, "application/json; charset=utf-8",
      JSON.stringify({ ok: true }));
    return;
  }

  if (ruta === "/admin/hero/quitar" && metodo === "POST") {
    if (!sesion) {
      responder(req, res, 401, "application/json; charset=utf-8",
        JSON.stringify({ error: "sesion" }));
      return;
    }
    if (sesion.rol !== "admin" && sesion.rol !== "super") {
      responder(req, res, 403, "application/json; charset=utf-8",
        JSON.stringify({ error: "permiso" }));
      return;
    }
    try {
      fs.unlinkSync(path.join(DATOS_DIR, "hero.png"));
    } catch (_) {}
    try {
      fs.unlinkSync(path.join(DATOS_DIR, "hero.webp"));
    } catch (_) {}
    datos.hero = {
      reemplazado: true,
      archivo: "",
      escala: 1,
      x: 0,
      y: 0,
    };
    guardarDatos();
    responder(req, res, 200, "application/json; charset=utf-8",
      JSON.stringify({ ok: true }));
    return;
  }

  // textos del inicio
  if (ruta === "/admin/textos/hero" && metodo === "POST") {
    if (!sesion || (sesion.rol !== "admin" && sesion.rol !== "super")) {
      redirigir(req, res, "/entrar");
      return;
    }
    const campos = await formulario(req);
    const linea = String(campos.get("linea") || "").trim().slice(0, 120);
    const scripto = String(campos.get("scripto") || "").trim().slice(0, 160);
    const parrafo = String(campos.get("parrafo") || "").trim().slice(0, 600);
    const categoriasTexto = String(campos.get("categorias_texto") || "")
      .trim()
      .slice(0, 200);
    const marca1 = String(campos.get("marca_1") || "")
      .trim()
      .slice(0, 600);
    const marca2 = String(campos.get("marca_2") || "")
      .trim()
      .slice(0, 600);
    const fuente_linea = fuenteValida(
      "titulo",
      String(campos.get("fuente_linea") || "")
    );
    const fuente_scripto = fuenteValida(
      "script",
      String(campos.get("fuente_scripto") || "")
    );
    const fuente_parrafo = fuenteValida(
      "parrafo",
      String(campos.get("fuente_parrafo") || "")
    );
    datos.textos = datos.textos && typeof datos.textos === "object"
      ? datos.textos
      : {};
    datos.textos.hero = {
      linea,
      scripto,
      parrafo,
      fuente_linea,
      fuente_scripto,
      fuente_parrafo,
    };
    datos.textos.categorias = categoriasTexto;
    datos.textos.marca = { p1: marca1, p2: marca2 };
    guardarDatos();
    redirigir(req, res, "/admin?ok=textos&tab=diseno");
    return;
  }

  // vendedor
  if (ruta === "/vendedor") {
    if (!sesion || sesion.rol !== "vendedor") {
      redirigir(req, res, "/entrar");
      return;
    }
    if (metodo !== "GET" && metodo !== "HEAD") {
      responder(req, res, 405, "text/plain; charset=utf-8", "Método no permitido");
      return;
    }
    const cuenta = datos.usuarios.find(
      (u) => u.usuario === sesion.u && u.rol === "vendedor"
    );
    paginaSimple(req, res, "vendedor", {
      SESION: sesion,
      NOMBRE: escapar(
        cuenta ? cuenta.nombre || cuenta.usuario : sesion.u
      ),
      PDF_CATEGORIAS: categoriasPdfVendedorHTML(),
      REFS_JSON: JSON.stringify(
        productosRefs().filter((r) => r.pub === true)
      ).replace(/</g, "\\u003c"),
    });
    return;
  }

  // pedido del carrito público
  if (ruta === "/carrito/pedido" && metodo === "POST") {
    let cuerpo;
    try {
      cuerpo = JSON.parse(await leerCuerpo(req, 30000));
    } catch (_) {
      responderJson(req, res, 400, { error: "datos" });
      return;
    }
    const cliente = cuerpo && cuerpo.cliente ? cuerpo.cliente : {};
    const nombre = String(cliente.nombre || "").trim().slice(0, 100);
    const ciudad = String(cliente.ciudad || "").trim().slice(0, 80);
    const direccion = String(cliente.direccion || "").trim().slice(0, 200);
    const telefono = String(cliente.telefono || "").trim().slice(0, 30);
    const digitos = telefono.replace(/\D/g, "");
    if (!nombre || !ciudad || !direccion || digitos.length < 7) {
      responderJson(req, res, 400, { error: "datos" });
      return;
    }
    const items = Array.isArray(cuerpo.items) ? cuerpo.items : [];
    if (!items.length) {
      responderJson(req, res, 400, { error: "vacio" });
      return;
    }
    const catalogo = productosCatalogo();
    const lineas = [];
    let total = 0;
    for (const item of items) {
      const referencia = String(item.referencia || "");
      const cantidad = Math.max(0, Math.floor(Number(item.cantidad || 0)));
      if (!referencia || cantidad <= 0) continue;
      const producto = catalogo.find(
        (p) => String(p.referencia || "") === referencia
      );
      if (!producto) {
        responderJson(req, res, 409, { error: "producto" });
        return;
      }
      if (cantidad > Number(producto.existencia || 0)) {
        responderJson(req, res, 409, {
          error: "existencia",
          producto: producto.nombre,
        });
        return;
      }
      const precio =
        producto.precio == null ? 0 : Number(producto.precio);
      total += precio * cantidad;
      lineas.push({ codigo: referencia, cantidad });
    }
    if (!lineas.length) {
      responderJson(req, res, 400, { error: "vacio" });
      return;
    }
    const minimo = webConfig().monto_minimo;
    if (minimo > 0 && total < minimo) {
      responderJson(req, res, 400, { error: "minimo", minimo });
      return;
    }
    try {
      const respuesta = await enviarPedidoPanel({
        cliente: { nombre, ciudad, direccion, telefono },
        items: lineas,
        uuid: String(cuerpo.uuid || crypto.randomUUID()).slice(0, 60),
      });
      responderJson(req, res, 200, {
        ok: true,
        numero: respuesta.numero,
        total: respuesta.total,
      });
    } catch (e) {
      const codigo = ["panel_no", "token", "conexion"].includes(e.message)
        ? e.message
        : "panel";
      responderJson(req, res, 502, { error: codigo });
    }
    return;
  }

  // páginas públicas
  if (metodo !== "GET" && metodo !== "HEAD") {
    responder(req, res, 405, "text/plain; charset=utf-8", "Método no permitido");
    return;
  }

  const paginas = {
    "/": {
      vista: "inicio",
      titulo: "Baruj Cosmetics — Belleza, uñas, cosméticos y kanekalon",
      descripcion:
        "Belleza, uñas, cosméticos y kanekalon premium. Calidad garantizada y envíos a todo Colombia.",
    },
    "/productos": {
      vista: "productos",
      titulo: "Productos — Baruj Cosmetics",
      descripcion:
        "Catálogo de belleza, uñas, cosméticos y kanekalon premium de Baruj Cosmetics.",
    },
    "/categorias": {
      vista: "categorias",
      titulo: "Categorías — Baruj Cosmetics",
      descripcion:
        "Todas las categorías de Baruj Cosmetics: belleza, uñas, cosméticos y más.",
    },
    "/carrito": {
      vista: "carrito",
      titulo: "Carrito — Baruj Cosmetics",
      descripcion: "Revisa tu pedido y envíalo a Baruj Cosmetics.",
    },
    "/nosotros": {
      vista: "nosotros",
      titulo: "Nosotros — Baruj Cosmetics",
      descripcion: "La historia y los valores de Baruj Cosmetics.",
    },
    "/contacto": {
      vista: "contacto",
      titulo: "Contacto — Baruj Cosmetics",
      descripcion: "Escríbenos por WhatsApp y síguenos en redes.",
    },
  };

  const paginaPedida = paginas[ruta];
  if (paginaPedida) {
    pagina(req, res, paginaPedida.vista, {
      titulo: paginaPedida.titulo,
      descripcion: paginaPedida.descripcion,
      activo: ruta,
      sesion,
    });
    return;
  }

  responder(
    req,
    res,
    404,
    MIME[".html"],
    aplicar(leerVista("base"), {
      ...variablesBase(req, sesion),
      TITULO: "Página no encontrada — Baruj Cosmetics",
      DESCRIPCION: "Esa página no existe.",
      NAV: navHTML(""),
      CONTENIDO:
        '<section class="seccion"><div class="contenedor"><h1>Página no encontrada</h1><p class="admin__texto">Esa dirección no existe.</p><a class="boton boton--rosa" href="/">Volver al inicio</a></div></section>',
    })
  );
};

/* ---------- arranque ---------- */

cargarDatos();
cargarFotosProductos();

const servidor = http.createServer((req, res) => {
  manejar(req, res).catch(() => {
    if (!res.headersSent) {
      responder(req, res, 500, "text/plain; charset=utf-8", "Error interno");
    } else {
      res.end();
    }
  });
});

setInterval(() => {
  const ahora = Date.now();
  for (const [ip, dato] of intentos) {
    if (ahora > dato.hasta) intentos.delete(ip);
  }
}, VENTANA).unref();

// Espejo del catálogo: al arrancar y cada 5 minutos. Es liviano y hace que
// un producto oculto desde el panel desaparezca rápido de la tienda.
setTimeout(() => {
  sincronizarCatalogo().catch(() => {});
}, 5000).unref();
setInterval(() => {
  sincronizarCatalogo().catch(() => {});
}, 5 * 60 * 1000).unref();

servidor.listen(PUERTO, () => {
  console.log(`Baruj Cosmetics en http://localhost:${PUERTO}`);
  if (!haySuper()) {
    console.log("Primera vez: crea la cuenta inicial en /instalar");
  }
  if (!urlPanel()) {
    console.log("Panel de Conecta2 sin conectar todavía.");
  }
});

const cerrar = () => {
  servidor.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
};
process.on("SIGTERM", cerrar);
process.on("SIGINT", cerrar);
