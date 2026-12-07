/* Administración: imagen del inicio, categorías y confirmaciones. */
(() => {
  "use strict";

  /* confirmaciones de eliminar */
  document.querySelectorAll("form[data-confirm]").forEach((form) => {
    form.addEventListener("submit", (evento) => {
      const texto = form.getAttribute("data-confirm") || "¿Eliminar?";
      if (!window.confirm(texto)) evento.preventDefault();
    });
  });

  /* ---------- imágenes: reducir antes de subir ---------- */

  const cargarConUrl = (file) =>
    new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const imagen = new Image();
      imagen.onload = () => {
        URL.revokeObjectURL(url);
        resolve(imagen);
      };
      imagen.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("imagen"));
      };
      imagen.src = url;
    });

  const cargarImagen = (file) => {
    if (typeof window.createImageBitmap === "function") {
      return window.createImageBitmap(file).catch(() => cargarConUrl(file));
    }
    return cargarConUrl(file);
  };

  const aBlob = (lienzo, tipo, calidad) =>
    new Promise((resolve) => lienzo.toBlob(resolve, tipo, calidad));

  const dibujar = (imagen, lienzo, sx, sy, sw, sh) => {
    const contexto = lienzo.getContext("2d");
    contexto.imageSmoothingQuality = "high";
    contexto.drawImage(imagen, sx, sy, sw, sh, 0, 0, lienzo.width, lienzo.height);
  };

  let REFS_CATALOGO = [];

  /* Categorías: recorte cuadrado de hasta 900 px en WebP. */
  const optimizarCategoria = async (file) => {
    const imagen = await cargarImagen(file);
    const ancho = imagen.width || imagen.naturalWidth;
    const alto = imagen.height || imagen.naturalHeight;
    const lado = Math.min(ancho, alto);
    const salida = Math.max(1, Math.min(900, lado));
    const lienzo = document.createElement("canvas");
    lienzo.width = salida;
    lienzo.height = salida;
    dibujar(
      imagen,
      lienzo,
      (ancho - lado) / 2,
      (alto - lado) / 2,
      lado,
      lado
    );
    return (
      (await aBlob(lienzo, "image/webp", 0.82)) ||
      (await aBlob(lienzo, "image/jpeg", 0.85))
    );
  };

  /* Productos: limita el lado mayor a 900 px conservando la proporción. */
  const optimizarProducto = async (file) => {
    const imagen = await cargarImagen(file);
    const ancho = imagen.width || imagen.naturalWidth;
    const alto = imagen.height || imagen.naturalHeight;
    const escala = Math.min(1, 900 / Math.max(ancho, alto));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.max(1, Math.round(ancho * escala));
    lienzo.height = Math.max(1, Math.round(alto * escala));
    dibujar(imagen, lienzo, 0, 0, ancho, alto);
    return (
      (await aBlob(lienzo, "image/webp", 0.82)) ||
      (await aBlob(lienzo, "image/jpeg", 0.85))
    );
  };

  /* Página 1 del PDF: imagen completa, hasta 1400 px de lado mayor. */
  const optimizarPortadaPdf = async (file) => {
    const imagen = await cargarImagen(file);
    const ancho = imagen.width || imagen.naturalWidth;
    const alto = imagen.height || imagen.naturalHeight;
    const escala = Math.min(1, 1400 / Math.max(ancho, alto));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.max(1, Math.round(ancho * escala));
    lienzo.height = Math.max(1, Math.round(alto * escala));
    dibujar(imagen, lienzo, 0, 0, ancho, alto);
    return (
      (await aBlob(lienzo, "image/webp", 0.84)) ||
      (await aBlob(lienzo, "image/jpeg", 0.86))
    );
  };

  /* Hero: mantiene la transparencia y limita el lado mayor a 1600 px. */
  const optimizarHero = async (file) => {
    const imagen = await cargarImagen(file);
    const ancho = imagen.width || imagen.naturalWidth;
    const alto = imagen.height || imagen.naturalHeight;
    const escala = Math.min(1, 1600 / Math.max(ancho, alto));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.max(1, Math.round(ancho * escala));
    lienzo.height = Math.max(1, Math.round(alto * escala));
    dibujar(imagen, lienzo, 0, 0, ancho, alto);
    return (
      (await aBlob(lienzo, "image/webp", 0.9)) ||
      (await aBlob(lienzo, "image/png"))
    );
  };

  /* ---------- categorías ---------- */

  const MENSAJES_CATEGORIA = {
    categoria: "Esa categoría ya no existe en A2. Sincroniza de nuevo.",
    foto: "La foto no es válida. Usa JPG, PNG o WebP.",
    sesion: "Tu sesión venció. Vuelve a entrar.",
  };

  const actualizarBotonesOrden = () => {
    const filas = document.querySelectorAll(
      ".admin__categorias > .admin__categoria"
    );
    filas.forEach((fila, indice) => {
      const subir = fila.querySelector('[data-orden="subir"]');
      const bajar = fila.querySelector('[data-orden="bajar"]');
      if (subir) subir.disabled = indice === 0;
      if (bajar) bajar.disabled = indice === filas.length - 1;
    });
  };

  document.querySelectorAll("[data-orden]").forEach((boton) => {
    boton.addEventListener("click", async () => {
      const fila = boton.closest(".admin__categoria");
      if (!fila) return;
      const direccion = boton.dataset.orden;
      const vecino =
        direccion === "subir"
          ? fila.previousElementSibling
          : fila.nextElementSibling;
      if (!vecino || !vecino.classList.contains("admin__categoria")) return;
      boton.disabled = true;
      try {
        const respuesta = await fetch("/admin/categorias/orden?ajax=1", {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({
            codigo: fila.dataset.codigo || "",
            direccion,
          }),
        });
        const datos = await respuesta.json().catch(() => ({}));
        if (respuesta.status === 401) {
          window.location.href = "/entrar";
          return;
        }
        if (respuesta.ok && datos.ok) {
          if (direccion === "subir") {
            fila.parentNode.insertBefore(fila, vecino);
          } else {
            fila.parentNode.insertBefore(vecino, fila);
          }
          actualizarBotonesOrden();
        }
      } catch (_) {
        /* sin recarga; se puede volver a intentar */
      } finally {
        actualizarBotonesOrden();
      }
    });
  });

  document.querySelectorAll("form.admin__visible").forEach((form) => {
    const casilla = form.querySelector("input[data-visible]");
    const texto = form.querySelector(".admin__switch-texto");
    if (!casilla) return;
    const pintar = () => {
      if (texto) texto.textContent = casilla.checked ? "Visible" : "Oculta";
    };
    casilla.addEventListener("change", async () => {
      const marcado = casilla.checked;
      pintar();
      // FormData ignora los controles deshabilitados: hay que armarlo antes
      // de bloquear la casilla, o el POST siempre llega como "oculta".
      const cuerpo = new URLSearchParams(new FormData(form));
      casilla.disabled = true;
      try {
        const respuesta = await fetch(`${form.action}?ajax=1`, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: cuerpo,
        });
        const tipo = respuesta.headers.get("content-type") || "";
        if (tipo.includes("text/html")) {
          window.location.href = "/entrar";
          return;
        }
        const datos = await respuesta.json().catch(() => ({}));
        if (respuesta.status === 401) {
          window.location.href = "/entrar";
          return;
        }
        if (!(respuesta.ok && datos.ok)) {
          casilla.checked = !marcado;
          pintar();
        } else {
          const tarjeta = form.closest("[data-categoria-card]");
          const visibles = document.querySelector("[data-categorias-visibles]");
          const ocultas = document.querySelector("[data-categorias-ocultas]");
          const listaOcultas = document.querySelector(
            "[data-categorias-ocultas-lista]"
          );
          if (tarjeta && visibles && ocultas && listaOcultas) {
            const destino = marcado ? visibles : listaOcultas;
            if (tarjeta.parentElement !== destino) {
              const vacio = destino.querySelector("[data-categorias-vacio]");
              if (vacio) vacio.remove();
              destino.appendChild(tarjeta);
            }
            tarjeta.dataset.visible = marcado ? "1" : "0";

            const totalOcultas = listaOcultas.querySelectorAll(
              "[data-categoria-card]"
            ).length;
            const cuenta = document.querySelector("[data-ocultas-cuenta]");
            if (cuenta) cuenta.textContent = String(totalOcultas);
            ocultas.hidden = totalOcultas === 0;
            if (totalOcultas === 0) {
              ocultas.open = false;
            } else if (!marcado) {
              ocultas.open = true;
            }

            if (
              !visibles.querySelector("[data-categoria-card]") &&
              !visibles.querySelector("[data-categorias-vacio]")
            ) {
              const aviso = document.createElement("p");
              aviso.className = "admin__sub";
              aviso.dataset.categoriasVacio = "";
              aviso.textContent =
                "No hay categorías visibles. Activa alguna desde «Categorías ocultas».";
              visibles.appendChild(aviso);
            }
          }
        }
      } catch (_) {
        casilla.checked = !marcado;
        pintar();
      } finally {
        casilla.disabled = false;
      }
    });
  });

  document.querySelectorAll("form.admin__detalle").forEach((form) => {
    form.addEventListener("submit", async (evento) => {
      evento.preventDefault();
      const campo = form.querySelector('input[name="detalle"]');
      const anterior = campo ? campo.value : "";
      const cuerpo = new URLSearchParams(new FormData(form));
      if (evento.submitter && evento.submitter.name) {
        cuerpo.set(evento.submitter.name, evento.submitter.value);
      }
      const boton = evento.submitter;
      if (boton) boton.disabled = true;
      try {
        const respuesta = await fetch(`${form.action}?ajax=1`, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: cuerpo,
        });
        const datos = await respuesta.json().catch(() => ({}));
        if (respuesta.status === 401) {
          window.location.href = "/entrar";
          return;
        }
        if (respuesta.ok && datos.ok) {
          if (campo) campo.value = datos.detalle || "";
          return;
        }
        if (campo) campo.value = anterior;
      } catch (_) {
        if (campo) campo.value = anterior;
      } finally {
        if (boton) boton.disabled = false;
      }
    });
  });

  const formMinimo = document.querySelector("form.admin__minimo");
  if (formMinimo) {
    formMinimo.addEventListener("submit", async (evento) => {
      evento.preventDefault();
      const campo = formMinimo.querySelector('input[name="minimo"]');
      const boton = formMinimo.querySelector('button[type="submit"]');
      if (boton) boton.disabled = true;
      try {
        const respuesta = await fetch(`${formMinimo.action}?ajax=1`, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams(new FormData(formMinimo)),
        });
        const datos = await respuesta.json().catch(() => ({}));
        if (respuesta.status === 401) {
          window.location.href = "/entrar";
          return;
        }
        if (respuesta.ok && datos.ok && campo) {
          campo.value = String(datos.minimo);
        }
      } catch (_) {
        /* sin recarga; se puede volver a intentar */
      } finally {
        if (boton) boton.disabled = false;
      }
    });
  }

  document.querySelectorAll("form[data-categoria-foto]").forEach((form) => {
    const entradaFoto = form.querySelector("input[data-foto]");
    const nombreFoto = form.querySelector("[data-foto-nombre]");
    const estadoCategoria = form.querySelector("[data-categoria-estado]");
    if (!entradaFoto) return;

    const mensaje = (texto) => {
      if (estadoCategoria) estadoCategoria.textContent = texto || "";
    };

    entradaFoto.addEventListener("change", async () => {
      const archivo = entradaFoto.files && entradaFoto.files[0];
      if (!archivo) return;
      if (!/^image\/(png|jpeg|webp)$/.test(archivo.type)) {
        mensaje(MENSAJES_CATEGORIA.foto);
        entradaFoto.value = "";
        return;
      }
      if (nombreFoto) nombreFoto.textContent = archivo.name;
      mensaje("Optimizando foto…");
      try {
        const blob = await optimizarCategoria(archivo);
        if (!blob) {
          mensaje(MENSAJES_CATEGORIA.foto);
          return;
        }
        mensaje("Subiendo…");
        const codigo = form.dataset.codigo || "";
        const respuesta = await fetch(
          `/admin/categorias/foto?codigo=${encodeURIComponent(codigo)}`,
          {
            method: "POST",
            headers: { "Content-Type": blob.type || "image/webp" },
            body: blob,
          }
        );
        const datos = await respuesta.json().catch(() => ({}));
        if (respuesta.status === 401) {
          window.location.href = "/entrar";
          return;
        }
        if (respuesta.ok && datos.ok) {
          const articulo = form.closest(".admin__categoria");
          const media =
            articulo && articulo.querySelector(".admin__categoria-media");
          if (media) {
            media.innerHTML =
              `<img class="admin__categoria-img" src="${datos.foto}" ` +
              'alt="" width="88" height="88" loading="lazy" decoding="async">';
          }
          if (nombreFoto) nombreFoto.textContent = "Foto actual";
          const quitar =
            articulo && articulo.querySelector("form[data-categoria-quitar]");
          if (quitar) quitar.hidden = false;
          mensaje("Foto actualizada.");
          entradaFoto.value = "";
          return;
        }
        mensaje(
          MENSAJES_CATEGORIA[datos.error] || "No se pudo subir la foto."
        );
        entradaFoto.value = "";
      } catch (_) {
        mensaje("No se pudo conectar. Intenta de nuevo.");
        entradaFoto.value = "";
      }
    });
  });

  document.querySelectorAll("form[data-categoria-quitar]").forEach((form) => {
    form.addEventListener("submit", async (evento) => {
      if (evento.defaultPrevented) return;
      evento.preventDefault();
      const boton = evento.submitter;
      if (boton) boton.disabled = true;
      try {
        const respuesta = await fetch(`${form.action}?ajax=1`, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams(new FormData(form)),
        });
        const datos = await respuesta.json().catch(() => ({}));
        if (respuesta.status === 401) {
          window.location.href = "/entrar";
          return;
        }
        if (respuesta.ok && datos.ok) {
          const articulo = form.closest(".admin__categoria");
          const media =
            articulo && articulo.querySelector(".admin__categoria-media");
          if (media) {
            media.innerHTML =
              '<span class="admin__categoria-img admin__categoria-img--vacia">' +
              "Sin foto</span>";
          }
          const nombreFoto =
            articulo && articulo.querySelector("[data-foto-nombre]");
          if (nombreFoto) nombreFoto.textContent = "Sin foto";
          form.hidden = true;
        }
      } catch (_) {
        /* sin recarga: si falla, se puede volver a intentar */
      } finally {
        if (boton) boton.disabled = false;
      }
    });
  });

  /* ---------- fotos de productos ---------- */

  const nodoRefs = document.getElementById("productos-refs");
  if (nodoRefs) {
    let refs = [];
    try {
      refs = JSON.parse(nodoRefs.textContent) || [];
    } catch (_) {
      refs = [];
    }
    REFS_CATALOGO = refs;

    const exactas = new Map();
    const compactas = new Map();
    const ambiguas = new Set();
    for (const ref of refs) {
      if (!ref || !ref.r) continue;
      exactas.set(ref.n, ref);
      if (ref.c) {
        if (compactas.has(ref.c) && compactas.get(ref.c).r !== ref.r) {
          ambiguas.add(ref.c);
        } else {
          compactas.set(ref.c, ref);
        }
      }
    }
    for (const clave of ambiguas) compactas.delete(clave);

    const buscarRef = (nombreArchivo) => {
      const base = String(nombreArchivo || "")
        .replace(/\.[^.]+$/, "")
        .trim();
      const normal = base.replace(/\s+/g, " ").toUpperCase();
      if (exactas.has(normal)) return exactas.get(normal);
      const compacta = normal.replace(/[^A-Z0-9]/g, "");
      if (compacta && compactas.has(compacta)) return compactas.get(compacta);
      return null;
    };

    /* buscador de productos: ocultar/mostrar y destacar */
    const esc = (texto) =>
      String(texto ?? "").replace(/[&<>"']/g, (c) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      }[c]));

    const buscarProducto = document.getElementById("buscar-producto");
    const listaProductos = document.querySelector("[data-productos-lista]");
    const resumenProductos = document.querySelector("[data-productos-resumen]");
    const avisoProductos = document.querySelector("[data-productos-aviso]");
    const listaDestacados = document.querySelector("[data-destacados-lista]");
    const resumenDestacados = document.querySelector(
      "[data-destacados-resumen]"
    );

    const resumenCatalogo = () => {
      if (!resumenProductos) return;
      const ocultos = refs.filter((r) => r.o).length;
      const destacados = refs.filter((r) => r.d).length;
      resumenProductos.textContent =
        `${refs.length - ocultos} visibles · ${ocultos} ocultos · ` +
        `${destacados}/10 destacados`;
    };
    resumenCatalogo();

    const filaProducto = (r, acciones) => `
      <article class="admin__producto" data-ref="${esc(r.r)}">
        <div class="admin__producto-media">${
          r.img
            ? `<img src="${esc(r.img)}" alt="" loading="lazy">`
            : "<span>Sin foto</span>"
        }</div>
        <div class="admin__producto-datos">
          <strong>${esc(r.t || r.r)}</strong>
          <span class="admin__sub">${esc(r.r)} · ${esc(
            r.cat
          )} · ${r.e} en existencia</span>
        </div>
        <div class="admin__producto-acciones">${acciones}</div>
      </article>`;

    const pintarDestacados = () => {
      const marcados = refs.filter((r) => r.d);
      if (resumenDestacados) {
        resumenDestacados.textContent = `${marcados.length} de 10`;
      }
      if (!listaDestacados) return;
      if (!marcados.length) {
        listaDestacados.innerHTML =
          '<p class="admin__sub">No hay destacados. Marca productos con «☆ Destacar».</p>';
        return;
      }
      listaDestacados.innerHTML = marcados
        .map((r) =>
          filaProducto(
            r,
            '<button type="button" class="admin__chip-boton activo" ' +
              'data-accion="quitar">Quitar ★</button>'
          )
        )
        .join("");
    };
    pintarDestacados();

    const pintarProductos = (filtro) => {
      if (!listaProductos) return;
      const q = String(filtro || "").trim().replace(/\s+/g, " ").toUpperCase();
      if (q.length < 2) {
        listaProductos.innerHTML =
          '<p class="admin__sub">Escribe al menos 2 letras para buscar.</p>';
        return;
      }
      const compacta = q.replace(/[^A-Z0-9]/g, "");
      const encontrados = refs
        .filter(
          (r) =>
            r.n.includes(q) ||
            (compacta && r.c.includes(compacta)) ||
            String(r.t || "").toUpperCase().includes(q)
        )
        .slice(0, 40);
      if (!encontrados.length) {
        listaProductos.innerHTML =
          '<p class="admin__sub">No hay productos que coincidan.</p>';
        return;
      }
      listaProductos.innerHTML = encontrados
        .map(
          (r, indice) => `<article class="admin__producto" data-ref="${esc(r.r)}">
            <div class="admin__producto-media">${
              r.img
                ? `<img src="${esc(r.img)}" alt="" loading="lazy">`
                : "<span>Sin foto</span>"
            }</div>
            <div class="admin__producto-datos">
              <strong>${esc(r.t || r.r)}</strong>
              <span class="admin__sub">${esc(r.r)} · ${esc(
                r.cat
              )} · ${r.e} en existencia</span>
            </div>
            <div class="admin__producto-acciones">
              <button type="button" class="admin__chip-boton${
                r.o ? "" : " activo"
              }" data-accion="oculto">${r.o ? "Oculto" : "Visible"}</button>
              <button type="button" class="admin__chip-boton${
                r.d ? " activo" : ""
              }" data-accion="destacado">${
                r.d ? "★ Destacado" : "☆ Destacar"
              }</button>
              <input id="prod-foto-${indice}" type="file"
                     class="admin__archivo-input"
                     accept="image/jpeg,image/png,image/webp"
                     data-foto-producto="${esc(r.r)}">
              <label class="admin__chip-boton" for="prod-foto-${indice}"
                     title="Subir la foto directamente a esta referencia">
                Subir foto
              </label>
            </div>
          </article>`
        )
        .join("");
    };

    if (listaProductos) {
      listaProductos.addEventListener("click", async (evento) => {
        const boton = evento.target.closest("button[data-accion]");
        const fila = boton && boton.closest("[data-ref]");
        if (!boton || !fila) return;
        const ref = refs.find((r) => r.r === fila.dataset.ref);
        if (!ref) return;
        const accion = boton.dataset.accion;
        const valor = accion === "oculto" ? !ref.o : !ref.d;
        boton.disabled = true;
        try {
          const respuesta = await fetch("/admin/productos/estado", {
            method: "POST",
            headers: {
              "Content-Type": "application/x-www-form-urlencoded",
            },
            body: new URLSearchParams({
              referencia: ref.r,
              campo: accion,
              valor: valor ? "1" : "0",
            }),
          });
          const datos = await respuesta.json().catch(() => ({}));
          if (respuesta.status === 401) {
            window.location.href = "/entrar";
            return;
          }
          if (respuesta.ok && datos.ok) {
            ref.o = datos.oculto;
            ref.d = datos.destacado;
            if (avisoProductos) avisoProductos.textContent = "";
            if (accion === "oculto") {
              boton.classList.toggle("activo", !ref.o);
              boton.textContent = ref.o ? "Oculto" : "Visible";
            } else {
              boton.classList.toggle("activo", ref.d);
              boton.textContent = ref.d ? "★ Destacado" : "☆ Destacar";
            }
            resumenCatalogo();
            pintarDestacados();
            return;
          }
          if (avisoProductos) {
            avisoProductos.textContent =
              datos.error === "maximo"
                ? "Ya tienes 10 destacados. Quita uno antes de marcar otro."
                : "No se pudo cambiar el producto.";
          }
        } catch (_) {
          if (avisoProductos) {
            avisoProductos.textContent =
              "No se pudo conectar. Intenta de nuevo.";
          }
        } finally {
          boton.disabled = false;
        }
      });
    }

    if (listaProductos) {
      listaProductos.addEventListener("change", async (evento) => {
        const entrada = evento.target.closest(
          "input[data-foto-producto]"
        );
        if (!entrada) return;
        const archivo = entrada.files && entrada.files[0];
        if (!archivo) return;
        const referencia = entrada.dataset.fotoProducto || "";
        const ref = refs.find((r) => r.r === referencia);
        if (!ref) return;
        if (!/^image\/(png|jpeg|webp)$/.test(archivo.type)) {
          if (avisoProductos) {
            avisoProductos.textContent =
              "La foto debe ser JPG, PNG o WebP.";
          }
          entrada.value = "";
          return;
        }
        if (avisoProductos) {
          avisoProductos.textContent = "Optimizando y subiendo foto…";
        }
        try {
          const blob = await optimizarProducto(archivo);
          if (!blob) throw new Error("foto");
          const respuesta = await fetch(
            `/admin/productos/foto?referencia=${encodeURIComponent(
              referencia
            )}`,
            {
              method: "POST",
              headers: { "Content-Type": blob.type || "image/webp" },
              body: blob,
            }
          );
          const datos = await respuesta.json().catch(() => ({}));
          if (respuesta.status === 401) {
            window.location.href = "/entrar";
            return;
          }
          if (respuesta.ok && datos.ok) {
            ref.img = datos.foto || "";
            ref.f = Boolean(datos.foto);
            if (avisoProductos) {
              avisoProductos.textContent = "Foto actualizada.";
            }
            pintarDestacados();
            pintarProductos(buscarProducto.value);
            return;
          }
          if (respuesta.status === 404) {
            throw new Error("producto");
          }
          throw new Error("foto");
        } catch (e) {
          if (avisoProductos) {
            avisoProductos.textContent =
              e.message === "producto"
                ? "Esa referencia ya no está en el catálogo."
                : "No se pudo subir la foto.";
          }
          entrada.value = "";
        }
      });
    }

    if (listaDestacados) {
      listaDestacados.addEventListener("click", async (evento) => {
        const boton = evento.target.closest("button[data-accion='quitar']");
        const fila = boton && boton.closest("[data-ref]");
        if (!boton || !fila) return;
        const ref = refs.find((r) => r.r === fila.dataset.ref);
        if (!ref) return;
        boton.disabled = true;
        try {
          const respuesta = await fetch("/admin/productos/estado", {
            method: "POST",
            headers: {
              "Content-Type": "application/x-www-form-urlencoded",
            },
            body: new URLSearchParams({
              referencia: ref.r,
              campo: "destacado",
              valor: "0",
            }),
          });
          const datos = await respuesta.json().catch(() => ({}));
          if (respuesta.status === 401) {
            window.location.href = "/entrar";
            return;
          }
          if (respuesta.ok && datos.ok) {
            ref.d = datos.destacado;
            pintarDestacados();
            resumenCatalogo();
            if (buscarProducto) pintarProductos(buscarProducto.value);
            if (avisoProductos) avisoProductos.textContent = "";
            return;
          }
          if (avisoProductos) {
            avisoProductos.textContent = "No se pudo quitar el destacado.";
          }
        } catch (_) {
          if (avisoProductos) {
            avisoProductos.textContent =
              "No se pudo conectar. Intenta de nuevo.";
          }
        } finally {
          boton.disabled = false;
        }
      });
    }

    if (buscarProducto) {
      let temporizador = null;
      buscarProducto.addEventListener("input", () => {
        clearTimeout(temporizador);
        temporizador = setTimeout(
          () => pintarProductos(buscarProducto.value),
          150
        );
      });
    }

    const entradasFotos = document.querySelectorAll("input[data-fotos-multi]");
    const estadoFotos = document.querySelector("[data-fotos-estado]");
    const progreso = document.querySelector("[data-progreso]");
    const barraProgreso = document.querySelector("[data-progreso-barra]");
    const sinNodo = document.querySelector("[data-fotos-sin]");
    const descargarSin = document.querySelector("[data-fotos-descargar]");
    const reemplazarFotos = document.querySelector("[data-reemplazar-fotos]");
    let archivosSin = [];

    const mensajeFotos = (texto) => {
      if (estadoFotos) estadoFotos.textContent = texto || "";
    };

    const pintarProgreso = (hechos, total) => {
      if (progreso) progreso.hidden = total === 0;
      if (barraProgreso) {
        barraProgreso.style.width = total
          ? `${Math.round((hechos / total) * 100)}%`
          : "0%";
      }
    };

    const subirFotoProducto = async (archivo) => {
      const ref = buscarRef(archivo.name);
      if (!ref) {
        archivosSin.push(archivo.name);
        return "sin";
      }
      if (ref.f && !(reemplazarFotos && reemplazarFotos.checked)) {
        return "salto";
      }
      const blob = await optimizarProducto(archivo);
      if (!blob) return "error";
      const respuesta = await fetch(
        `/admin/productos/foto?referencia=${encodeURIComponent(ref.r)}`,
        {
          method: "POST",
          headers: { "Content-Type": blob.type || "image/webp" },
          body: blob,
        }
      );
      if (respuesta.status === 401) {
        window.location.href = "/entrar";
        throw new Error("sesion");
      }
      const datos = await respuesta.json().catch(() => ({}));
      if (respuesta.ok && datos.ok) {
        ref.f = true;
        return "ok";
      }
      return "error";
    };

    const procesarFotos = async (lista) => {
      const archivos = [...lista].filter((f) =>
        /^image\/(png|jpeg|webp)$/.test(f.type)
      );
      if (!archivos.length) {
        mensajeFotos("No hay imágenes JPG, PNG o WebP en la selección.");
        return;
      }
      const total = archivos.length;
      const cola = archivos.slice();
      archivosSin = [];
      let hechos = 0;
      let subidas = 0;
      let saltadas = 0;
      let errores = 0;
      for (const entrada of entradasFotos) entrada.disabled = true;
      pintarProgreso(0, total);
      mensajeFotos(`Procesando 0 de ${total}…`);

      const trabajador = async () => {
        while (cola.length) {
          const archivo = cola.shift();
          let resultado = "error";
          try {
            resultado = await subirFotoProducto(archivo);
          } catch (e) {
            if (e.message === "sesion") return;
          }
          hechos += 1;
          if (resultado === "ok") subidas += 1;
          else if (resultado === "salto") saltadas += 1;
          else if (resultado !== "sin") errores += 1;
          pintarProgreso(hechos, total);
          mensajeFotos(
            `Procesando ${hechos} de ${total}: ${subidas} subidas, ` +
              `${saltadas} ya tenían, ${errores} con error.`
          );
        }
      };

      await Promise.all([trabajador(), trabajador(), trabajador()]);

      for (const entrada of entradasFotos) {
        entrada.disabled = false;
        entrada.value = "";
      }
      mensajeFotos(
        `Listo: ${subidas} fotos subidas, ${saltadas} se saltaron por ya ` +
          `tener foto, ${archivosSin.length} sin coincidencia, ` +
          `${errores} con error.`
      );
      if (archivosSin.length) {
        if (sinNodo) {
          sinNodo.hidden = false;
          sinNodo.textContent =
            `Sin coincidencia (${archivosSin.length}): ` +
            archivosSin.slice(0, 40).join(", ") +
            (archivosSin.length > 40 ? "…" : "");
        }
        if (descargarSin) descargarSin.hidden = false;
      }
    };

    entradasFotos.forEach((entrada) => {
      entrada.addEventListener("change", () => {
        if (entrada.files && entrada.files.length) {
          procesarFotos(entrada.files);
        }
      });
    });

    if (descargarSin) {
      descargarSin.addEventListener("click", () => {
        const url = URL.createObjectURL(
          new Blob([archivosSin.join("\n")], {
            type: "text/plain;charset=utf-8",
          })
        );
        const enlace = document.createElement("a");
        enlace.href = url;
        enlace.download = "fotos-sin-coincidencia.txt";
        document.body.appendChild(enlace);
        enlace.click();
        enlace.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      });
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
    try {
      return {
        url: lienzo.toDataURL("image/webp", 0.88),
        ancho,
        alto,
      };
    } catch (_) {
      return null;
    }
  };

  /* Copia desenfocada de la foto para rellenar el área detrás. */
  const fondoDifuminado = (imagen) => {
    const ANCHO = 410;
    const ALTO = 440;
    const lienzo = document.createElement("canvas");
    lienzo.width = ANCHO;
    lienzo.height = ALTO;
    const ctx = lienzo.getContext("2d");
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
    try {
      return lienzo.toDataURL("image/jpeg", 0.72);
    } catch (_) {
      return "";
    }
  };

  const ajustarFotoProductoPdf = async (contenedor) => {
    const ANCHO = 820;
    const ALTO = 880;
    const CAJA = ANCHO / ALTO;
    const colocar = (imagen, ancho, alto) => {
      imagen.style.width = ancho + "px";
      imagen.style.height = alto + "px";
      imagen.style.left = Math.round((ANCHO - ancho) / 2) + "px";
      imagen.style.top = Math.round((ALTO - alto) / 2) + "px";
    };
    for (const seccion of contenedor.querySelectorAll(".pdf-producto")) {
      const imagen = seccion.querySelector(".pdf-foto");
      if (!imagen || !imagen.naturalWidth || !imagen.naturalHeight) continue;
      const src = imagen.getAttribute("src") || "";
      // El marcador "sin foto" se deja como estaba, para no recortar el texto.
      if (src.includes("/assets/pdf/sin-foto.jpg")) {
        const escala = Math.max(ANCHO / imagen.naturalWidth, ALTO / imagen.naturalHeight);
        colocar(
          imagen,
          Math.round(imagen.naturalWidth * escala),
          Math.round(imagen.naturalHeight * escala)
        );
        continue;
      }
      // Recorte del margen sobrante.
      const recorte = recortarImagen(imagen, medirRecorte(imagen));
      let w = imagen.naturalWidth;
      let h = imagen.naturalHeight;
      if (recorte) {
        await cargarSrc(imagen, recorte.url);
        w = recorte.ancho;
        h = recorte.alto;
      }
      const relacion = w / h;
      if (!recorte && relacion >= CAJA * 0.85 && relacion <= CAJA * 1.15) {
        // Proporción parecida a la hoja y sin recorte: llena el área.
        const escala = Math.max(ANCHO / w, ALTO / h);
        colocar(imagen, Math.round(w * escala), Math.round(h * escala));
        continue;
      }
      // Foto más estrecha o más ancha: se muestra completa y los lados se
      // rellenan con una copia desenfocada de la misma foto.
      const urlFondo = fondoDifuminado(imagen);
      if (urlFondo) {
        let fondo = seccion.querySelector(".pdf-fondo");
        if (!fondo) {
          fondo = document.createElement("img");
          fondo.className = "pdf-fondo";
          fondo.alt = "";
          seccion.insertBefore(fondo, seccion.firstChild);
        }
        await cargarSrc(fondo, urlFondo);
        const ef = Math.max(ANCHO / fondo.naturalWidth, ALTO / fondo.naturalHeight);
        const wf = Math.round(fondo.naturalWidth * ef);
        const hf = Math.round(fondo.naturalHeight * ef);
        fondo.style.width = wf + "px";
        fondo.style.height = hf + "px";
        fondo.style.left = Math.round((ANCHO - wf) / 2) + "px";
        fondo.style.top = Math.round((ALTO - hf) / 2) + "px";
      }
      const escala = Math.min(ANCHO / w, ALTO / h);
      colocar(imagen, Math.round(w * escala), Math.round(h * escala));
    }
  };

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
    const contenedor = document.createElement("div");
    contenedor.className = "pdf-pages";
    contenedor.innerHTML = `
      <section class="pdf-page"><img class="pdf-full" src="${escaparPdf(portada)}" alt=""></section>
      <section class="pdf-page"><img class="pdf-full" src="/assets/pdf/pagina-2.png" alt=""></section>
      ${REFS_CATALOGO.filter((r) => String(r.cat) === codigo && r.pub === true).map((r) => {
        const descripcion = sinCategoriaPdf(r.t || "", nombre);
        const precio = r.pr == null ? "Precio por WhatsApp" : precioPdf.format(Number(r.pr) || 0);
        const imagen = r.img || "/assets/pdf/sin-foto.jpg";
        return `
          <section class="pdf-page pdf-producto">
            <img class="pdf-foto" src="${escaparPdf(imagen)}" alt="">
            <div class="pdf-marca">
              <img src="/assets/pdf/logo.png" alt="">
              <span>BARUJ <b>COSMETICS</b></span>
            </div>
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
            </div>
          </section>`;
      }).join("")}`;
    document.body.appendChild(contenedor);
    try {
      await esperarImagenes(contenedor);
      await ajustarFotoProductoPdf(contenedor);
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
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
      contenedor.remove();
      boton.disabled = false;
      boton.textContent = textoOriginal;
    }
  };

  document.querySelectorAll("form[data-pdf-portada]").forEach((form) => {
    const input = form.querySelector("[data-pdf-portada-input]");
    const nombre = form.querySelector("[data-pdf-portada-nombre]");
    const estado = form.querySelector("[data-pdf-portada-estado]");
    const etiqueta = form.querySelector("[data-pdf-portada-boton]");
    const boton = form.parentElement.querySelector("[data-pdf-generar]");
    if (!input) return;
    form.addEventListener("submit", (evento) => evento.preventDefault());
    input.addEventListener("change", async () => {
      const archivo = input.files && input.files[0];
      if (!archivo) return;
      if (estado) estado.textContent = "Subiendo…";
      input.disabled = true;
      try {
        const blob = await optimizarPortadaPdf(archivo);
        const respuesta = await fetch(
          `/admin/categorias/pdf?codigo=${encodeURIComponent(form.dataset.codigo || "")}`,
          { method: "POST", headers: { "Content-Type": blob.type || "application/octet-stream" }, body: blob }
        );
        const tipo = respuesta.headers.get("content-type") || "";
        if (tipo.includes("text/html")) {
          window.location.href = "/entrar";
          return;
        }
        const datos = await respuesta.json().catch(() => ({}));
        if (!respuesta.ok || !datos.ok) throw new Error(datos.error || "No se pudo subir.");
        if (nombre) nombre.textContent = "Página 1 cargada";
        if (etiqueta) etiqueta.textContent = "Cambiar página 1";
        let mini = form.querySelector(".admin__pdf-portada-mini");
        if (!mini) {
          mini = document.createElement("span");
          mini.className = "admin__pdf-portada-mini";
          mini.innerHTML = '<img alt="">';
          form.insertBefore(mini, input);
        }
        const miniatura = mini.querySelector("img");
        if (miniatura) miniatura.src = datos.imagen;
        if (boton) boton.dataset.portada = datos.imagen;
        if (estado) estado.textContent = "Guardada.";
      } catch (e) {
        if (estado) estado.textContent = String(e.message || "No se pudo subir.");
      } finally {
        input.disabled = false;
      }
    });
  });

  window.__adminPdfReady = true;
  document.querySelectorAll("[data-pdf-generar]").forEach((boton) => {
    boton.addEventListener("click", () => generarPdfCategoria(boton));
  });

  const img = document.getElementById("hero-img");
  const vacio = document.getElementById("hero-vacio");
  const archivo = document.getElementById("hero-archivo");
  const archivoNombre = document.getElementById("hero-archivo-nombre");
  const escala = document.getElementById("hero-escala");
  const escalaValor = document.getElementById("hero-escala-valor");
  const aplicar = document.getElementById("hero-aplicar");
  const reset = document.getElementById("hero-reset");
  const quitar = document.getElementById("hero-quitar");
  const estado = document.getElementById("hero-estado");
  const preview = document.getElementById("hero-preview");

  if (!img || !archivo || !escala || !aplicar || !preview) return;

  const camposTexto = {
    linea: document.getElementById("texto-linea"),
    scripto: document.getElementById("texto-scripto"),
    parrafo: document.getElementById("texto-parrafo"),
  };
  const textoPrevio = {
    linea: document.getElementById("prev-linea"),
    scripto: document.getElementById("prev-scripto"),
    parrafo: document.getElementById("prev-parrafo"),
  };
  Object.keys(camposTexto).forEach((clave) => {
    const campo = camposTexto[clave];
    const destino = textoPrevio[clave];
    if (!campo || !destino) return;
    campo.addEventListener("input", () => {
      destino.textContent = campo.value;
    });
  });

  const camposFuente = {
    linea: document.getElementById("fuente-linea"),
    scripto: document.getElementById("fuente-scripto"),
    parrafo: document.getElementById("fuente-parrafo"),
  };
  Object.keys(camposFuente).forEach((clave) => {
    const campo = camposFuente[clave];
    const destino = textoPrevio[clave];
    if (!campo || !destino) return;
    const pintarFuente = () => {
      const opcion = campo.selectedOptions && campo.selectedOptions[0];
      const css = opcion && opcion.dataset ? opcion.dataset.css : "";
      if (css) destino.style.fontFamily = css;
    };
    campo.addEventListener("change", pintarFuente);
    pintarFuente();
  });

  const MAXIMO = 10 * 1024 * 1024;
  let x = Number(img.dataset.x) || 0;
  let y = Number(img.dataset.y) || 0;
  let nuevo = null;
  let urlNueva = "";

  const limitar = (valor, minimo, maximo) =>
    Math.max(minimo, Math.min(maximo, valor));

  const aviso = (texto) => {
    if (estado) estado.textContent = texto || "";
  };

  const hayImagen = () => !img.hidden && Boolean(img.getAttribute("src"));

  const pintar = () => {
    img.style.setProperty("--escala", String(Number(escala.value) / 100));
    img.style.setProperty("--x", `${x}%`);
    img.style.setProperty("--y", `${y}%`);
    img.dataset.escala = String(Number(escala.value) / 100);
    img.dataset.x = String(x);
    img.dataset.y = String(y);
    if (escalaValor) escalaValor.textContent = `${escala.value}%`;
  };

  const mostrarImagen = (src) => {
    img.src = src;
    img.hidden = false;
    if (vacio) vacio.hidden = true;
  };

  const limpiarNueva = () => {
    if (urlNueva) URL.revokeObjectURL(urlNueva);
    urlNueva = "";
    nuevo = null;
  };

  pintar();

  archivo.addEventListener("change", async () => {
    aviso("");
    const file = archivo.files && archivo.files[0];
    if (!file) {
      if (archivoNombre) archivoNombre.textContent = "Ningún archivo";
      return;
    }
    const valido =
      /^image\/(png|webp)$/.test(file.type) ||
      /\.(png|webp)$/i.test(String(file.name || ""));
    if (!valido || file.size > MAXIMO) {
      aviso("El archivo debe ser PNG o WebP de máximo 10 MB.");
      archivo.value = "";
      if (archivoNombre) archivoNombre.textContent = "Ningún archivo";
      return;
    }
    if (archivoNombre) archivoNombre.textContent = `${file.name} · optimizando…`;
    try {
      const blob = await optimizarHero(file);
      if (!blob) {
        aviso("No se pudo procesar la imagen. Prueba con otro archivo.");
        if (archivoNombre) archivoNombre.textContent = "Ningún archivo";
        archivo.value = "";
        return;
      }
      limpiarNueva();
      nuevo = blob;
      urlNueva = URL.createObjectURL(blob);
      mostrarImagen(urlNueva);
      pintar();
      aviso("Imagen reducida para que la página cargue rápido.");
      if (archivoNombre) archivoNombre.textContent = file.name;
    } catch (_) {
      aviso("No se pudo leer la imagen. Prueba con otro archivo.");
      if (archivoNombre) archivoNombre.textContent = "Ningún archivo";
      archivo.value = "";
    }
  });

  escala.addEventListener("input", () => {
    pintar();
  });

  reset.addEventListener("click", () => {
    escala.value = "100";
    x = 0;
    y = 0;
    pintar();
    aviso("Vista previa restablecida. Pulsa Aplicar para guardar.");
  });

  let arrastre = null;
  preview.addEventListener("pointerdown", (evento) => {
    if (!hayImagen()) return;
    if (window.matchMedia("(max-width: 899px)").matches) return;
    const rect = preview.getBoundingClientRect();
    arrastre = {
      id: evento.pointerId,
      clientX: evento.clientX,
      clientY: evento.clientY,
      x,
      y,
      ancho: rect.width || 1,
      alto: rect.height || 1,
    };
    preview.setPointerCapture(evento.pointerId);
    evento.preventDefault();
  });

  preview.addEventListener("pointermove", (evento) => {
    if (!arrastre || evento.pointerId !== arrastre.id) return;
    const dx = ((evento.clientX - arrastre.clientX) / arrastre.ancho) * 100;
    const dy = ((evento.clientY - arrastre.clientY) / arrastre.alto) * 100;
    x = limitar(arrastre.x + dx, -50, 50);
    y = limitar(arrastre.y + dy, -50, 50);
    pintar();
  });

  const terminarArrastre = (evento) => {
    if (!arrastre || evento.pointerId !== arrastre.id) return;
    arrastre = null;
    try {
      preview.releasePointerCapture(evento.pointerId);
    } catch (_) {}
  };
  preview.addEventListener("pointerup", terminarArrastre);
  preview.addEventListener("pointercancel", terminarArrastre);

  const guardar = async (respuesta) => {
    let datos = {};
    try {
      datos = await respuesta.json();
    } catch (_) {}
    if (respuesta.ok && datos.ok) {
      window.location.href = "/admin?ok=hero&tab=diseno";
      return;
    }
    if (respuesta.status === 401) {
      window.location.href = "/entrar";
      return;
    }
    const mensajes = {
      imagen: "El archivo debe ser PNG o WebP de máximo 10 MB.",
      hero: "No hay una imagen guardada para ajustar.",
      permiso: "No tienes permiso para cambiar esta imagen.",
    };
    aviso(mensajes[datos.error] || "No se pudo guardar la imagen.");
  };

  const optimizar = document.getElementById("hero-optimizar");
  if (optimizar) {
    optimizar.addEventListener("click", async () => {
      if (!hayImagen()) {
        aviso("No hay una imagen para optimizar.");
        return;
      }
      optimizar.disabled = true;
      aviso("Optimizando la imagen actual…");
      try {
        const descarga = await fetch(img.src, { cache: "no-store" });
        if (!descarga.ok) throw new Error("imagen");
        const original = await descarga.blob();
        const blob = await optimizarHero(original);
        if (!blob) throw new Error("imagen");
        const params = new URLSearchParams({
          escala: String(Number(escala.value) / 100),
          x: String(x),
          y: String(y),
        });
        const respuesta = await fetch(`/admin/hero?${params}`, {
          method: "POST",
          headers: { "Content-Type": blob.type || "image/webp" },
          body: blob,
        });
        await guardar(respuesta);
      } catch (_) {
        aviso("No se pudo optimizar la imagen. Intenta de nuevo.");
      } finally {
        optimizar.disabled = false;
      }
    });
  }

  aplicar.addEventListener("click", async () => {
    if (!hayImagen()) {
      aviso("Selecciona primero un PNG.");
      return;
    }
    aplicar.disabled = true;
    aviso("Guardando…");
    const params = new URLSearchParams({
      escala: String(Number(escala.value) / 100),
      x: String(x),
      y: String(y),
    });
    try {
      const respuesta = nuevo
        ? await fetch(`/admin/hero?${params}`, {
            method: "POST",
            headers: { "Content-Type": "image/png" },
            body: nuevo,
          })
        : await fetch("/admin/hero/ajustar", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              escala: Number(escala.value) / 100,
              x,
              y,
            }),
          });
      await guardar(respuesta);
    } catch (_) {
      aviso("No se pudo conectar. Intenta de nuevo.");
    } finally {
      aplicar.disabled = false;
    }
  });

  quitar.addEventListener("click", async () => {
    if (!window.confirm("¿Quitar la imagen? El espacio quedará vacío y los arcos no vuelven.")) {
      return;
    }
    quitar.disabled = true;
    aviso("Quitando…");
    try {
      const respuesta = await fetch("/admin/hero/quitar", { method: "POST" });
      if (respuesta.ok) {
        window.location.href = "/admin?ok=hero-quitada&tab=diseno";
        return;
      }
      aviso("No se pudo quitar la imagen.");
    } catch (_) {
      aviso("No se pudo conectar. Intenta de nuevo.");
    } finally {
      quitar.disabled = false;
    }
  });


})();
