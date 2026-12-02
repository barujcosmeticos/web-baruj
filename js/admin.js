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
    return aBlob(lienzo, "image/png");
  };

  /* ---------- categorías ---------- */

  const MENSAJES_CATEGORIA = {
    categoria: "Escribe un nombre de al menos 2 letras.",
    existe: "Ya existe una categoría con ese nombre.",
    foto: "La foto no es válida. Usa JPG, PNG o WebP.",
    sesion: "Tu sesión venció. Vuelve a entrar.",
  };

  document.querySelectorAll("form[data-categoria-form]").forEach((form) => {
    const entradaFoto = form.querySelector("input[data-foto]");
    const nombreFoto = form.querySelector("[data-foto-nombre]");
    const estadoCategoria = form.querySelector("[data-categoria-estado]");

    if (entradaFoto) {
      entradaFoto.addEventListener("change", () => {
        const archivo = entradaFoto.files && entradaFoto.files[0];
        if (nombreFoto) {
          nombreFoto.textContent = archivo ? archivo.name : "Ningún archivo";
        }
      });
    }

    form.addEventListener("submit", async (evento) => {
      evento.preventDefault();
      const modo = form.dataset.modo === "editar" ? "editar" : "crear";
      const campoNombre = form.querySelector('input[name="nombre"]');
      const campoDetalle = form.querySelector('input[name="detalle"]');
      const nombre = String((campoNombre && campoNombre.value) || "").trim();
      const detalle = String((campoDetalle && campoDetalle.value) || "").trim();
      const boton = form.querySelector('button[type="submit"]');
      const mensaje = (texto) => {
        if (estadoCategoria) estadoCategoria.textContent = texto || "";
      };

      if (nombre.length < 2) {
        mensaje(MENSAJES_CATEGORIA.categoria);
        return;
      }

      if (boton) boton.disabled = true;
      mensaje("Guardando…");
      try {
        let cuerpo = null;
        let tipo = "";
        const archivo = entradaFoto && entradaFoto.files && entradaFoto.files[0];
        if (archivo) {
          if (!/^image\/(png|jpeg|webp)$/.test(archivo.type)) {
            mensaje(MENSAJES_CATEGORIA.foto);
            if (boton) boton.disabled = false;
            return;
          }
          mensaje("Optimizando foto…");
          const blob = await optimizarCategoria(archivo);
          if (!blob) {
            mensaje(MENSAJES_CATEGORIA.foto);
            if (boton) boton.disabled = false;
            return;
          }
          cuerpo = blob;
          tipo = blob.type || "image/webp";
          mensaje("Guardando…");
        }

        const params = new URLSearchParams({ nombre, detalle });
        if (modo === "editar") params.set("id", form.dataset.id || "");
        const destino =
          modo === "editar"
            ? `/admin/categorias/editar?${params}`
            : `/admin/categorias?${params}`;
        const respuesta = await fetch(destino, {
          method: "POST",
          headers: tipo ? { "Content-Type": tipo } : {},
          body: cuerpo || undefined,
        });
        const datos = await respuesta.json().catch(() => ({}));
        if (respuesta.status === 401) {
          window.location.href = "/entrar";
          return;
        }
        if (respuesta.ok && datos.ok) {
          const aviso = modo === "editar" ? "categoria-editada" : "categoria";
          window.location.href = `/admin?ok=${aviso}&tab=productos`;
          return;
        }
        mensaje(
          MENSAJES_CATEGORIA[datos.error] ||
            "No se pudo guardar la categoría."
        );
      } catch (_) {
        mensaje("No se pudo conectar. Intenta de nuevo.");
      } finally {
        if (boton) boton.disabled = false;
      }
    });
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
    const esPng =
      file.type === "image/png" || /\.png$/i.test(String(file.name || ""));
    if (!esPng || file.size > MAXIMO) {
      aviso("El archivo debe ser un PNG de máximo 10 MB.");
      archivo.value = "";
      if (archivoNombre) archivoNombre.textContent = "Ningún archivo";
      return;
    }
    if (archivoNombre) archivoNombre.textContent = `${file.name} · optimizando…`;
    try {
      const blob = await optimizarHero(file);
      if (!blob) {
        aviso("No se pudo procesar el PNG. Prueba con otro archivo.");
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
      aviso("No se pudo leer el PNG. Prueba con otro archivo.");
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
      imagen: "El archivo debe ser un PNG de máximo 10 MB.",
      hero: "No hay una imagen guardada para ajustar.",
      permiso: "No tienes permiso para cambiar esta imagen.",
    };
    aviso(mensajes[datos.error] || "No se pudo guardar la imagen.");
  };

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
