"use strict";
/* Generador de PDF por categoría, compartido por el panel y el vendedor. */
(() => {
  let REFS_CATALOGO = [];
  const nodoRefs = document.getElementById("productos-refs");
  if (nodoRefs) {
    try {
      REFS_CATALOGO = JSON.parse(nodoRefs.textContent) || [];
    } catch (_) {
      REFS_CATALOGO = [];
    }
  }

  /* ---------- PDF por categoría ---------- */

  const escaparPdf = (texto) => String(texto ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));

  const precioPdf = new Intl.NumberFormat("es-CO", {
    style: "currency", currency: "COP", maximumFractionDigits: 0
  });

  const iconoPdf = (tipo) => {
    if (tipo === "ref") return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/><circle cx="7.5" cy="7.5" r="1.3"/></svg>';
    if (tipo === "desc") return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 3h8l4 4v14H6Z"/><path d="M14 3v5h4M9 12h6M9 16h6"/></svg>';
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="8.5"/><path d="M12 7v10M15 9.5c0-1.3-1.3-2.4-3-2.4s-3 1-3 2.2c0 3.1 6 1.7 6 4.7 0 1.3-1.3 2.3-3 2.3s-3-1.1-3-2.4"/></svg>';
  };

  const sinCategoriaPdf = (texto, categoria) => {
    const palabras = String(categoria || "").split(/[\s-]+/)
      .filter(Boolean)
      .map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    if (!palabras.length) return String(texto || "");
    const prefijo = new RegExp("^" + palabras.join("[\\s-]+") + "[\\s-]+", "i");
    return String(texto || "").replace(prefijo, "").trim() || String(texto || "");
  };

  /* A2 entrega los nombres en mayúsculas; en el PDF se muestran en frase:
     primera letra en mayúscula y el resto en minúscula. */
  const enFrase = (texto) => {
    const limpio = String(texto || "").trim();
    if (!limpio) return "";
    return limpio.charAt(0).toLocaleUpperCase("es") +
      limpio.slice(1).toLocaleLowerCase("es");
  };

  const esperarImagenes = async (contenedor) => {
    await Promise.all([...contenedor.querySelectorAll("img")].map((img) => {
      if (img.complete && img.naturalWidth) return Promise.resolve();
      return new Promise((resolver) => {
        img.addEventListener("load", resolver, { once: true });
        img.addEventListener("error", resolver, { once: true });
      });
    }));
  };

  /* html2canvas 1.4.1 no respeta object-fit. Para que la foto se vea
     completa, sin estirarla y sin dejar blancos: se recorta el margen
     sobrante de la foto y los lados se rellenan con una copia desenfocada
     de la misma imagen. El área visible es 820 x 880 (el pie ocupa 120). */

  const cargarSrc = (imagen, url) =>
    new Promise((resolver) => {
      if (imagen.getAttribute("src") === url && imagen.complete && imagen.naturalWidth) {
        resolver();
        return;
      }
      imagen.addEventListener("load", resolver, { once: true });
      imagen.addEventListener("error", resolver, { once: true });
      imagen.src = url;
    });

  /* Busca el rectángulo del producto dentro de la foto, comparando contra
     el color del borde. Devuelve null si la foto ya ocupa casi todo. */
  const medirRecorte = (imagen) => {
    const LADO = 220;
    const escala = Math.min(1, LADO / Math.max(imagen.naturalWidth, imagen.naturalHeight));
    const w = Math.max(1, Math.round(imagen.naturalWidth * escala));
    const h = Math.max(1, Math.round(imagen.naturalHeight * escala));
    const lienzo = document.createElement("canvas");
    lienzo.width = w;
    lienzo.height = h;
    const ctx = lienzo.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(imagen, 0, 0, w, h);
    let datos;
    try {
      datos = ctx.getImageData(0, 0, w, h).data;
    } catch (_) {
      return null;
    }
    // Color medio del borde (ignorando transparencias) y su desviación.
    let fr = 0, fg = 0, fb = 0, vr = 0, vg = 0, vb = 0, n = 0;
    const sumar = (x, y) => {
      const i = (y * w + x) * 4;
      if (datos[i + 3] < 24) return;
      const r = datos[i], g = datos[i + 1], b = datos[i + 2];
      fr += r; fg += g; fb += b;
      vr += r * r; vg += g * g; vb += b * b;
      n++;
    };
    for (let x = 0; x < w; x += 2) { sumar(x, 0); sumar(x, h - 1); }
    for (let y = 0; y < h; y += 2) { sumar(0, y); sumar(w - 1, y); }
    const hayFondo = n > 0;
    if (hayFondo) { fr /= n; fg /= n; fb /= n; }
    const desvio = hayFondo
      ? Math.sqrt(
          Math.max(0, vr / n - fr * fr) +
          Math.max(0, vg / n - fg * fg) +
          Math.max(0, vb / n - fb * fb)
        )
      : 0;
    const umbral = 70;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const alfa = datos[i + 3];
        if (alfa < 24) continue;
        const distinto = !hayFondo ||
          Math.abs(datos[i] - fr) + Math.abs(datos[i + 1] - fg) + Math.abs(datos[i + 2] - fb) > umbral;
        if (!distinto) continue;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
    if (x1 < x0 || y1 < y0) return null;
    const ancho = (x1 - x0 + 1) / escala;
    const alto = (y1 - y0 + 1) / escala;
    // Si la foto ya ocupa casi todo, no se recorta.
    if (ancho >= imagen.naturalWidth * 0.8 && alto >= imagen.naturalHeight * 0.8) return null;
    if (ancho < imagen.naturalWidth * 0.2 || alto < imagen.naturalHeight * 0.2) return null;
    // Se come 1 % del borde para quitar el halo blanco del recorte.
    const borde = Math.max(1, Math.round(Math.min(ancho, alto) * 0.01));
    return {
      x: Math.max(0, Math.round(x0 / escala) + borde),
      y: Math.max(0, Math.round(y0 / escala) + borde),
      ancho: Math.max(1, Math.min(imagen.naturalWidth, Math.round(ancho) - borde * 2)),
      alto: Math.max(1, Math.min(imagen.naturalHeight, Math.round(alto) - borde * 2)),
      fondo: hayFondo ? [fr, fg, fb] : null,
      uniforme: hayFondo && desvio < 20,
    };
  };

  const recortarImagen = (imagen, corte) => {
    if (!corte) return null;
    const ancho = corte.ancho;
    const alto = corte.alto;
    const lienzo = document.createElement("canvas");
    lienzo.width = ancho;
    lienzo.height = alto;
    const ctx = lienzo.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(imagen, corte.x, corte.y, ancho, alto, 0, 0, ancho, alto);
    // Si el fondo es uniforme, se vuelve transparente desde los bordes:
    // así desaparecen las esquinas blancas y se ve el fondo desenfocado.
    if (corte.fondo && corte.uniforme) {
      try {
        const datos = ctx.getImageData(0, 0, ancho, alto);
        const d = datos.data;
        const [br, bg, bb] = corte.fondo;
        const tolerancia = 48;
        const visto = new Uint8Array(ancho * alto);
        const cola = [];
        const probar = (x, y) => {
          if (x < 0 || y < 0 || x >= ancho || y >= alto) return;
          const p = y * ancho + x;
          if (visto[p]) return;
          const i = p * 4;
          if (d[i + 3] < 24) {
            visto[p] = 1;
            cola.push(p);
            return;
          }
          const dif =
            Math.abs(d[i] - br) + Math.abs(d[i + 1] - bg) + Math.abs(d[i + 2] - bb);
          if (dif > tolerancia) return;
          visto[p] = 1;
          d[i + 3] = 0;
          cola.push(p);
        };
        for (let x = 0; x < ancho; x++) { probar(x, 0); probar(x, alto - 1); }
        for (let y = 0; y < alto; y++) { probar(0, y); probar(ancho - 1, y); }
        for (let i = 0; i < cola.length; i++) {
          const p = cola[i];
          const x = p % ancho;
          const y = (p / ancho) | 0;
          probar(x + 1, y);
          probar(x - 1, y);
          probar(x, y + 1);
          probar(x, y - 1);
        }
        ctx.putImageData(datos, 0, 0);
      } catch (_) {
        /* si falla, se deja la foto recortada sin transparencia */
      }
    }
    return { lienzo, ancho, alto };
  };

  /* Dibuja un fondo desenfocado de la misma foto en el contexto. */
  const pintarFondo = (ctx, imagen, ANCHO, ALTO) => {
    ctx.fillStyle = "#f7e8ee";
    ctx.fillRect(0, 0, ANCHO, ALTO);
    // Se reduce a un tamaño mínimo y se vuelve a ampliar: queda un
    // desenfoque suave y no depende de ctx.filter.
    const peq = document.createElement("canvas");
    peq.width = 28;
    peq.height = 30;
    const pctx = peq.getContext("2d");
    const escala = Math.max(28 / imagen.naturalWidth, 30 / imagen.naturalHeight);
    const w = imagen.naturalWidth * escala;
    const h = imagen.naturalHeight * escala;
    pctx.drawImage(imagen, (28 - w) / 2, (30 - h) / 2, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(peq, 0, 0, 28, 30, 0, 0, ANCHO, ALTO);
    ctx.fillStyle = "rgba(212, 77, 137, 0.16)";
    ctx.fillRect(0, 0, ANCHO, ALTO);
  };

  const ajustarFotoProductoPdf = async (contenedor) => {
    const ANCHO = 820;
    const ALTO = 880;
    const CAJA = ANCHO / ALTO;
    for (const seccion of contenedor.querySelectorAll(".pdf-producto")) {
      const imagen = seccion.querySelector(".pdf-foto");
      if (!imagen || !imagen.naturalWidth || !imagen.naturalHeight) continue;
      const src = imagen.getAttribute("src") || "";
      const marcador = src.includes("/assets/pdf/sin-foto.jpg");
      const recorte = marcador ? null : recortarImagen(imagen, medirRecorte(imagen));
      const fuente = recorte ? recorte.lienzo : imagen;
      const w = recorte ? recorte.ancho : imagen.naturalWidth;
      const h = recorte ? recorte.alto : imagen.naturalHeight;
      const relacion = w / h;
      const llenar =
        marcador ||
        (!recorte && relacion >= CAJA * 0.85 && relacion <= CAJA * 1.15);
      // La foto se compone en un lienzo exacto de 820 x 880: así la imagen
      // final cubre siempre el área, sin depender de cómo el navegador
      // aplique los tamaños al <img>.
      const lienzo = document.createElement("canvas");
      lienzo.width = ANCHO;
      lienzo.height = ALTO;
      const ctx = lienzo.getContext("2d");
      if (!llenar) pintarFondo(ctx, imagen, ANCHO, ALTO);
      const escala = llenar
        ? Math.max(ANCHO / w, ALTO / h)
        : Math.min(ANCHO / w, ALTO / h);
      const ancho = w * escala;
      const alto = h * escala;
      ctx.drawImage(fuente, (ANCHO - ancho) / 2, (ALTO - alto) / 2, ancho, alto);
      let url = "";
      try {
        url = lienzo.toDataURL("image/webp", 0.9);
      } catch (_) {
        url = "";
      }
      if (url) await cargarSrc(imagen, url);
      imagen.style.width = ANCHO + "px";
      imagen.style.height = ALTO + "px";
      imagen.style.left = "0px";
      imagen.style.top = "0px";
    }
  };

  const construirPaginasPdf = ({ codigo, nombre, portada }) => {
    const contenedor = document.createElement("div");
    contenedor.className = "pdf-pages";
    contenedor.innerHTML = `
      <section class="pdf-page"><img class="pdf-full" src="${escaparPdf(portada)}" alt=""></section>
      <section class="pdf-page"><img class="pdf-full" src="/assets/pdf/pagina-2.png" alt=""></section>
      ${REFS_CATALOGO.filter((r) => String(r.cat) === codigo && r.pub === true).map((r) => {
        const descripcion = enFrase(sinCategoriaPdf(r.t || "", nombre));
        const precio = r.pr == null ? "Precio por WhatsApp" : precioPdf.format(Number(r.pr) || 0);
        const imagen = r.img || "/assets/pdf/sin-foto.jpg";
        return `
          <section class="pdf-page pdf-producto">
            <img class="pdf-foto" src="${escaparPdf(imagen)}" alt="">
            <div class="pdf-pie">
              <div class="pdf-pie-item">
                <span class="pdf-pie-icono">${iconoPdf("ref")}</span>
                <div class="pdf-pie-texto"><span>Referencia</span><strong>${escaparPdf(r.r)}</strong></div>
              </div>
              <div class="pdf-pie-item">
                <span class="pdf-pie-icono">${iconoPdf("desc")}</span>
                <div class="pdf-pie-texto"><span>Descripción</span><strong class="pdf-desc">${escaparPdf(descripcion)}</strong></div>
              </div>
              <div class="pdf-pie-item">
                <span class="pdf-pie-icono">${iconoPdf("precio")}</span>
                <div class="pdf-pie-texto"><span>Precio</span><strong>${escaparPdf(precio)}</strong></div>
              </div>
              <span class="pdf-pie-logo"><img src="/assets/pdf/logo.png" alt=""></span>
            </div>
          </section>`;
      }).join("")}`;
    document.body.appendChild(contenedor);
    return contenedor;
  };

  const prepararPaginasPdf = async (datos) => {
    const contenedor = construirPaginasPdf(datos);
    try {
      await esperarImagenes(contenedor);
      await ajustarFotoProductoPdf(contenedor);
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      return contenedor;
    } catch (e) {
      contenedor.remove();
      throw e;
    }
  };

  window.__prepararPaginasPdf = prepararPaginasPdf;

  const generarPdfCategoria = async (boton) => {
    const codigo = String(boton.dataset.codigo || "");
    const nombre = String(boton.dataset.nombre || "");
    const portada = String(boton.dataset.portada || "");
    if (!portada) {
      window.alert("Primero sube la página 1 de esta categoría.");
      return;
    }
    if (!window.html2canvas || !window.jspdf) {
      window.alert("No se cargaron las librerías para generar el PDF. Recarga la página.");
      return;
    }
    const textoOriginal = boton.textContent;
    boton.disabled = true;
    boton.textContent = "Generando…";
    let contenedor = null;
    try {
      contenedor = await prepararPaginasPdf({ codigo, nombre, portada });
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({
        orientation: "portrait", unit: "px", format: [820, 1000],
        hotfixes: ["px_scaling"]
      });
      let primera = true;
      for (const pagina of contenedor.querySelectorAll(".pdf-page")) {
        const lienzo = await window.html2canvas(pagina, {
          scale: 2, useCORS: true, backgroundColor: "#fffaf7",
          logging: false, width: 820, height: 1000,
          windowWidth: 820, windowHeight: 1000
        });
        const imagen = lienzo.toDataURL("image/jpeg", 0.9);
        if (!primera) pdf.addPage([820, 1000], "portrait");
        // 1 px de sangrado por lado: evita la línea blanca que algunos
        // visores muestran en el borde derecho de la hoja.
        pdf.addImage(imagen, "JPEG", -1, -1, 822, 1002);
        primera = false;
      }
      const archivo = String(nombre || "categoria")
        .normalize("NFD").replace(/[̀-ͯ]/g, "")
        .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      pdf.save(`catalogo-${archivo || "categoria"}.pdf`);
    } catch (e) {
      window.alert("No se pudo generar el PDF. Intenta de nuevo.");
    } finally {
      contenedor?.remove();
      boton.disabled = false;
      boton.textContent = textoOriginal;
    }
  };


  window.__adminPdfReady = true;
  document.querySelectorAll("[data-pdf-generar]").forEach((boton) => {
    boton.addEventListener("click", () => generarPdfCategoria(boton));
  });

})();
