/* ==========================================================================
   Baruj Cosmetics — catálogo
   Filtros, búsqueda, ficha de producto y enlaces de contacto.
   ========================================================================== */

(() => {
  "use strict";

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];

  const escapar = (texto) =>
    String(texto ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[c]));

  const normalizar = (texto) =>
    String(texto ?? "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");

  const formatoPrecio = new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  });

  const categoriaPorId = Object.fromEntries(
    CATEGORIAS.map((c) => [c.id, c])
  );

  const estado = { categoria: "todos", q: "", orden: "recomendado" };
  const guardadoMovimiento = (() => {
    try {
      return localStorage.getItem("baruj-movimiento");
    } catch (_) {
      return null;
    }
  })();
  // Las animaciones van siempre activas, sin importar el sistema ni el
  // dispositivo. El botón del pie sigue permitiendo apagarlas a mano.
  let animaciones = guardadoMovimiento !== "no";

  const icono = (nombre) =>
    `<svg class="icono" aria-hidden="true" focusable="false">` +
    `<use href="#i-${escapar(nombre)}"></use></svg>`;

  /* ---------- enlaces externos ---------- */

  const enlaceWhatsApp = (texto) => {
    const numero = String(TIENDA.whatsapp || "").replace(/\D/g, "");
    if (!numero) return "";
    return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
  };

  const prepararEnlaces = () => {
    $$("[data-social]").forEach((enlace) => {
      const url = String(TIENDA[enlace.dataset.social] || "").trim();
      if (url) {
        enlace.href = url;
      } else {
        enlace.style.display = "none";
      }
    });

    const general = enlaceWhatsApp("Hola, quiero comprar en Baruj Cosmetics.");
    $$("[data-whatsapp]").forEach((enlace) => {
      if (general) {
        enlace.href = general;
      } else {
        enlace.removeAttribute("target");
        enlace.removeAttribute("rel");
      }
    });
  };

  /* ---------- categorías y filtros ---------- */

  const pintarCategorias = () => {
    const contenedor = $("#lista-categorias");
    if (!contenedor) return;
    contenedor.innerHTML = CATEGORIAS.map(
      (c) => `
      <a class="categoria" href="/productos?categoria=${encodeURIComponent(c.id)}">
        <span class="categoria__media" data-cat="${escapar(c.id)}">
          ${
            c.foto
              ? `<img class="categoria__foto" src="${escapar(c.foto)}" alt=""
                      loading="lazy" decoding="async">`
              : icono(c.icono)
          }
          <span class="categoria__flecha" aria-hidden="true">${icono("flecha")}</span>
        </span>
        <h3>${escapar(c.nombre)}</h3>
        <p>${escapar(c.detalle)}</p>
      </a>`
    ).join("");
  };

  const iniciarCarruselCategorias = () => {
    const pista = $("#lista-categorias");
    if (!pista) return;
    let pausa = false;
    let direccion = 1;
    let ultimo = 0;
    let posicion = pista.scrollLeft;
    let ultimaAuto = 0;
    let pausarHasta = 0;
    pista.addEventListener("scroll", () => {
      if (performance.now() - ultimaAuto > 120) {
        posicion = pista.scrollLeft;
      }
    });
    const paso = (ahora) => {
      if (!ultimo) ultimo = ahora;
      const delta = Math.min(50, ahora - ultimo) / 16.7;
      ultimo = ahora;
      const maximo = pista.scrollWidth - pista.clientWidth;
      const quieto =
        pausa ||
        performance.now() < pausarHasta ||
        document.documentElement.classList.contains("motion-off");
      if (!quieto && maximo > 4) {
        if (posicion >= maximo - 0.5) direccion = -1;
        else if (posicion <= 0.5) direccion = 1;
        posicion = Math.max(
          0,
          Math.min(maximo, posicion + direccion * 0.45 * delta)
        );
        ultimaAuto = performance.now();
        pista.scrollLeft = posicion;
      } else {
        posicion = pista.scrollLeft;
      }
      requestAnimationFrame(paso);
    };

    // flechas para moverlo con el mouse en el PC
    document
      .querySelectorAll("[data-cat-prev], [data-cat-next]")
      .forEach((boton) => {
        boton.addEventListener("click", () => {
          const salto = Math.max(
            240,
            Math.min(pista.clientWidth * 0.8, 640)
          );
          const sentido = boton.hasAttribute("data-cat-next") ? 1 : -1;
          pausarHasta = performance.now() + 4000;
          pista.scrollBy({ left: sentido * salto, behavior: "smooth" });
        });
      });

    // arrastrar con el mouse
    let arrastre = null;
    let movido = false;
    pista.addEventListener("dragstart", (evento) => evento.preventDefault());
    pista.addEventListener("pointerdown", (evento) => {
      if (evento.pointerType !== "mouse") return;
      arrastre = { x: evento.clientX, izquierda: pista.scrollLeft };
      movido = false;
      pausarHasta = performance.now() + 4000;
      pista.classList.add("arrastrando");
      try {
        pista.setPointerCapture(evento.pointerId);
      } catch (_) {}
    });
    pista.addEventListener("pointermove", (evento) => {
      if (!arrastre) return;
      const dx = evento.clientX - arrastre.x;
      if (Math.abs(dx) > 3) movido = true;
      const maximo = pista.scrollWidth - pista.clientWidth;
      posicion = Math.max(
        0,
        Math.min(maximo, arrastre.izquierda - dx)
      );
      pista.scrollLeft = posicion;
    });
    const soltarArrastre = () => {
      arrastre = null;
      pista.classList.remove("arrastrando");
    };
    pista.addEventListener("pointerup", soltarArrastre);
    pista.addEventListener("pointercancel", soltarArrastre);
    pista.addEventListener(
      "click",
      (evento) => {
        if (!movido) return;
        evento.preventDefault();
        evento.stopPropagation();
        movido = false;
      },
      true
    );
    ["pointerenter", "focusin", "touchstart"].forEach((evento) =>
      pista.addEventListener(evento, () => {
        pausa = true;
      })
    );
    ["pointerleave", "focusout", "touchend"].forEach((evento) =>
      pista.addEventListener(evento, () => {
        pausa = false;
      })
    );
    requestAnimationFrame(paso);
  };

  const iniciarOpiniones = () => {
    const pista = document.getElementById("opiniones-pista");
    if (!pista) return;
    const originales = [...pista.children];
    if (!originales.length) return;
    for (let copia = 0; copia < 2; copia += 1) {
      originales.forEach((figura) =>
        pista.appendChild(figura.cloneNode(true))
      );
    }
    const anchoSet = () => {
      const items = pista.children;
      if (items.length > originales.length) {
        return items[originales.length].offsetLeft - items[0].offsetLeft;
      }
      return pista.scrollWidth;
    };
    let pausa = false;
    let posicion = pista.scrollLeft;
    let ultimaAuto = 0;
    let ultimo = 0;
    pista.addEventListener("scroll", () => {
      if (performance.now() - ultimaAuto > 120) {
        posicion = pista.scrollLeft;
      }
    });
    const paso = (ahora) => {
      if (!ultimo) ultimo = ahora;
      const delta = Math.min(50, ahora - ultimo) / 16.7;
      ultimo = ahora;
      const quieto =
        pausa || document.documentElement.classList.contains("motion-off");
      if (!quieto) {
        posicion += 0.45 * delta;
        const tope = anchoSet();
        if (posicion >= tope) posicion -= tope;
        ultimaAuto = performance.now();
        pista.scrollLeft = posicion;
      } else {
        posicion = pista.scrollLeft;
      }
      requestAnimationFrame(paso);
    };
    ["pointerenter", "focusin", "touchstart"].forEach((evento) =>
      pista.addEventListener(evento, () => {
        pausa = true;
      })
    );
    ["pointerleave", "focusout", "touchend"].forEach((evento) =>
      pista.addEventListener(evento, () => {
        pausa = false;
      })
    );

    let arrastre = null;
    pista.addEventListener("pointerdown", (evento) => {
      if (evento.pointerType !== "mouse") return;
      arrastre = { x: evento.clientX, izquierda: pista.scrollLeft };
      pausa = true;
      try {
        pista.setPointerCapture(evento.pointerId);
      } catch (_) {}
    });
    pista.addEventListener("pointermove", (evento) => {
      if (!arrastre) return;
      const ancho = anchoSet();
      let valor = arrastre.izquierda - (evento.clientX - arrastre.x);
      valor = ((valor % ancho) + ancho) % ancho;
      posicion = valor;
      pista.scrollLeft = valor;
    });
    const soltar = () => {
      arrastre = null;
      pausa = false;
    };
    pista.addEventListener("pointerup", soltar);
    pista.addEventListener("pointercancel", soltar);

    requestAnimationFrame(paso);
  };

  const pintarChips = () => {
    const contenedor = $("#chips");
    if (!contenedor) return;
    const opciones = [
      { id: "todos", nombre: "Todos" },
      ...CATEGORIAS.map((c) => ({ id: c.id, nombre: c.nombre })),
    ];
    contenedor.innerHTML = opciones
      .map(
        (o) => `
      <button class="chip" type="button" data-filtro="${escapar(o.id)}"
        aria-pressed="${estado.categoria === o.id}">${escapar(o.nombre)}</button>`
      )
      .join("");

    const flotante = $("#categorias-flotantes");
    if (flotante) {
      flotante.innerHTML =
        '<span class="categoria-flotante__titulo">Categorías</span>' +
        opciones
          .map(
            (o) => `
        <button class="categoria-flotante" type="button"
          data-filtro="${escapar(o.id)}"
          aria-pressed="${estado.categoria === o.id}">${escapar(
            o.nombre
          )}</button>`
          )
          .join("");
    }
  };

  const marcarChips = () => {
    $$("#chips .chip, #categorias-flotantes .categoria-flotante").forEach(
      (chip) => {
        chip.setAttribute(
          "aria-pressed",
          String(chip.dataset.filtro === estado.categoria)
        );
      }
    );
  };

  const iniciarCategoriasFlotantes = () => {
    const chips = $("#chips");
    const flotante = $("#categorias-flotantes");
    if (!chips || !flotante || !("IntersectionObserver" in window)) return;
    const observador = new IntersectionObserver(
      ([entrada]) => {
        // aparece solo cuando la fila de categorías ya quedó arriba,
        // fuera de la vista.
        flotante.hidden = !(
          !entrada.isIntersecting && entrada.boundingClientRect.top < 0
        );
      },
      { threshold: 0 }
    );
    observador.observe(chips);
  };

  /* ---------- catálogo ---------- */

  const filtrar = () => {
    const q = normalizar(estado.q);
    let lista = PRODUCTOS.filter((p) => {
      if (estado.categoria !== "todos" && p.categoria !== estado.categoria) {
        return false;
      }
      if (!q) return true;
      const categoria = categoriaPorId[p.categoria]?.nombre || "";
      return (
        normalizar(p.nombre).includes(q) ||
        normalizar(p.referencia).includes(q) ||
        normalizar(categoria).includes(q) ||
        normalizar(p.descripcion).includes(q)
      );
    });

    if (estado.orden === "nombre") {
      lista = [...lista].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
    } else if (estado.orden === "categoria") {
      lista = [...lista].sort((a, b) => {
        const ia = CATEGORIAS.findIndex((c) => c.id === a.categoria);
        const ib = CATEGORIAS.findIndex((c) => c.id === b.categoria);
        return ia - ib || a.nombre.localeCompare(b.nombre, "es");
      });
    }
    return lista;
  };

  const pintarProductos = () => {
    const contenedor = $("#lista-productos");
    if (!contenedor) return;
    const destacados = Number(contenedor.dataset.destacados || 0);
    const marcados = PRODUCTOS.filter((p) => p.destacado);
    const lista = destacados
      ? marcados.length
        ? marcados.slice(0, 10)
        : PRODUCTOS.slice(0, destacados)
      : filtrar();
    const vacio = $("#vacio");
    const cuenta = $("#cuenta");

    if (cuenta) {
      cuenta.textContent =
        lista.length === 1 ? "1 producto" : `${lista.length} productos`;
    }
    if (vacio) vacio.hidden = lista.length > 0;
    contenedor.hidden = lista.length === 0;

    contenedor.innerHTML = lista
      .map((p) => {
        const categoria = categoriaPorId[p.categoria]?.nombre || "";
        const precio =
          p.precio == null ? "Precio por WhatsApp" : formatoPrecio.format(p.precio);
        return `
        <div class="producto-marco">
          <article class="producto">
            <a class="producto__enlace" href="#p-${p.id}"
               aria-label="Ver ${escapar(p.nombre)}">
              <span class="producto__media" data-cat="${escapar(p.categoria)}">
                ${p.imagen
                  ? `<img src="${escapar(p.imagen)}" alt="" loading="lazy">`
                  : icono(p.icono)}
                ${p.etiqueta
                  ? `<span class="producto__etiqueta">${escapar(p.etiqueta)}</span>`
                  : ""}
              </span>
              <span class="producto__texto">
                <span class="producto__categoria">${escapar(categoria)}</span>
                <span class="producto__nombre">${escapar(p.nombre)}</span>
                ${p.referencia
                  ? `<span class="producto__referencia">Ref. ${escapar(p.referencia)}</span>`
                  : ""}
                <span class="producto__precio">${escapar(precio)}</span>
                <span class="producto__ver">Ver detalles ${icono("flecha")}</span>
              </span>
            </a>
            ${p.referencia
              ? `<button class="producto__agregar" type="button"
                         data-agregar="${escapar(p.referencia)}">Agregar</button>`
              : ""}
          </article>
        </div>`;
      })
      .join("");
  };

  const fichaAgregar = document.getElementById("ficha-agregar");
  const fichaCompra = document.getElementById("ficha-compra");
  const fichaCantidadNum = document.getElementById("ficha-cantidad");
  const fichaCantidadMas = document.querySelector(
    '[data-ficha-cantidad="mas"]'
  );
  const fichaCantidadMenos = document.querySelector(
    '[data-ficha-cantidad="menos"]'
  );
  let fichaCantidadValor = 1;
  let fichaCantidadMax = 1;
  const pintarFichaCantidad = () => {
    if (fichaCantidadNum) {
      fichaCantidadNum.textContent = String(fichaCantidadValor);
    }
    if (fichaCantidadMas) {
      fichaCantidadMas.disabled = fichaCantidadValor >= fichaCantidadMax;
    }
    if (fichaCantidadMenos) {
      fichaCantidadMenos.disabled = fichaCantidadValor <= 1;
    }
  };
  document.querySelectorAll("[data-ficha-cantidad]").forEach((boton) => {
    boton.addEventListener("click", () => {
      if (boton.dataset.fichaCantidad === "mas") {
        fichaCantidadValor = Math.min(
          fichaCantidadMax, fichaCantidadValor + 1
        );
      } else {
        fichaCantidadValor = Math.max(1, fichaCantidadValor - 1);
      }
      pintarFichaCantidad();
    });
  });

  /* ---------- carrito ---------- */

  const CLAVE_CARRITO = "baruj-carrito";
  const configWeb = (() => {
    const nodo = document.getElementById("web-config");
    try {
      const valor = nodo ? JSON.parse(nodo.textContent) : {};
      return { monto_minimo: Number(valor.monto_minimo || 0) };
    } catch (_) {
      return { monto_minimo: 0 };
    }
  })();

  const leerCarrito = () => {
    try {
      const lista = JSON.parse(localStorage.getItem(CLAVE_CARRITO) || "[]");
      return Array.isArray(lista) ? lista : [];
    } catch (_) {
      return [];
    }
  };

  const productoPorRef = (referencia) =>
    PRODUCTOS.find((p) => String(p.referencia || "") === String(referencia));

  const maximoProducto = (producto) => {
    const valor = Number(producto && producto.existencia);
    return Number.isFinite(valor) ? Math.max(0, Math.floor(valor)) : 99;
  };

  const guardarCarrito = (carrito) => {
    try {
      localStorage.setItem(CLAVE_CARRITO, JSON.stringify(carrito));
    } catch (_) {}
    actualizarContador();
  };

  const actualizarContador = () => {
    const total = leerCarrito().reduce(
      (suma, item) => suma + Number(item.cantidad || 0), 0
    );
    const cuenta = document.getElementById("carrito-cuenta");
    if (!cuenta) return;
    cuenta.textContent = String(total);
    cuenta.hidden = total === 0;
  };

  const agregarAlCarrito = (referencia, cantidad = 1) => {
    const producto = productoPorRef(referencia);
    if (!producto) return false;
    const maximo = maximoProducto(producto);
    if (maximo <= 0) return false;
    const carrito = leerCarrito();
    const existente = carrito.find(
      (i) => String(i.referencia) === String(referencia)
    );
    if (existente) {
      existente.cantidad = Math.min(
        maximo, Number(existente.cantidad || 0) + cantidad
      );
    } else {
      carrito.push({ referencia: String(referencia), cantidad: Math.min(maximo, cantidad) });
    }
    guardarCarrito(carrito);
    return true;
  };

  const pintarCarrito = () => {
    const lista = document.getElementById("carrito-lineas");
    if (!lista) return;
    const carrito = [];
    for (const item of leerCarrito()) {
      const producto = productoPorRef(item.referencia);
      if (!producto) continue;
      const maximo = maximoProducto(producto);
      const cantidad = Math.max(
        1, Math.min(maximo, Math.floor(Number(item.cantidad || 1)))
      );
      if (maximo <= 0) continue;
      carrito.push({ referencia: String(item.referencia), cantidad, producto });
    }
    guardarCarrito(carrito.map((i) => ({
      referencia: i.referencia, cantidad: i.cantidad,
    })));

    const vacio = document.getElementById("carrito-vacio");
    const contenido = document.getElementById("carrito-contenido");
    const totalNodo = document.getElementById("carrito-total");
    const minimoNodo = document.getElementById("carrito-minimo");
    const enviar = document.getElementById("carrito-enviar");
    const total = carrito.reduce(
      (suma, i) =>
        suma + i.cantidad * (i.producto.precio == null ? 0 : Number(i.producto.precio)),
      0
    );
    const minimo = configWeb.monto_minimo;
    if (vacio) vacio.hidden = carrito.length > 0;
    if (contenido) contenido.hidden = carrito.length === 0;
    if (totalNodo) totalNodo.textContent = formatoPrecio.format(total);
    if (minimoNodo) {
      if (!carrito.length) minimoNodo.textContent = "";
      else if (minimo > 0 && total < minimo) {
        minimoNodo.textContent =
          `Mínimo de compra: ${formatoPrecio.format(minimo)}. ` +
          `Te faltan ${formatoPrecio.format(minimo - total)}.`;
      } else if (minimo > 0) {
        minimoNodo.textContent = `Mínimo de compra: ${formatoPrecio.format(minimo)}.`;
      } else {
        minimoNodo.textContent = "";
      }
    }
    if (enviar) enviar.disabled = !carrito.length || total < minimo;

    lista.innerHTML = carrito
      .map((i) => {
        const p = i.producto;
        const maximo = maximoProducto(p);
        return `<article class="carrito-linea" data-ref="${escapar(i.referencia)}">
          <span class="carrito-linea__media" data-cat="${escapar(p.categoria)}">
            ${p.imagen ? `<img src="${escapar(p.imagen)}" alt="" loading="lazy">` : icono(p.icono)}
          </span>
          <span class="carrito-linea__datos">
            <strong>${escapar(p.nombre)}</strong>
            <small>${p.precio == null ? "Precio por WhatsApp" : formatoPrecio.format(p.precio)}</small>
          </span>
          <span class="carrito-linea__cantidad">
            <button type="button" data-carrito="menos" aria-label="Quitar uno">−</button>
            <span>${i.cantidad}</span>
            <button type="button" data-carrito="mas" aria-label="Agregar uno"
                    ${i.cantidad >= maximo ? "disabled" : ""}>+</button>
          </span>
          <strong class="carrito-linea__subtotal">${
            p.precio == null ? "—" : formatoPrecio.format(p.precio * i.cantidad)
          }</strong>
          <button type="button" class="carrito-linea__quitar" data-carrito="quitar">Quitar</button>
        </article>`;
      })
      .join("");
  };

  document.addEventListener("click", (evento) => {
    const boton = evento.target.closest("[data-agregar]");
    if (boton) {
      evento.preventDefault();
      agregarAlCarrito(boton.dataset.agregar);
      return;
    }
    const accion = evento.target.closest("[data-carrito]");
    if (!accion) return;
    const fila = accion.closest("[data-ref]");
    if (!fila) return;
    const referencia = fila.dataset.ref;
    const tipo = accion.dataset.carrito;
    const carrito = leerCarrito();
    const item = carrito.find((i) => String(i.referencia) === referencia);
    if (!item) return;
    const producto = productoPorRef(referencia);
    if (!producto) return;
    if (tipo === "quitar") {
      guardarCarrito(carrito.filter((i) => String(i.referencia) !== referencia));
    } else if (tipo === "menos") {
      item.cantidad = Math.max(1, Number(item.cantidad || 1) - 1);
      guardarCarrito(carrito);
    } else if (tipo === "mas") {
      item.cantidad = Math.min(
        maximoProducto(producto), Number(item.cantidad || 1) + 1
      );
      guardarCarrito(carrito);
    }
    pintarCarrito();
  });

  const vaciar = document.getElementById("carrito-vaciar");
  if (vaciar) {
    vaciar.addEventListener("click", () => {
      if (!window.confirm("¿Vaciar todo el carrito?")) return;
      guardarCarrito([]);
      pintarCarrito();
    });
  }

  const formCarrito = document.getElementById("carrito-form");
  if (formCarrito) {
    formCarrito.addEventListener("submit", async (evento) => {
      evento.preventDefault();
      const estado = document.getElementById("carrito-estado");
      const enviar = document.getElementById("carrito-enviar");
      const mensaje = (texto) => {
        if (estado) estado.textContent = texto || "";
      };
      const nombre = String(formCarrito.nombre.value || "").trim();
      const ciudad = String(formCarrito.ciudad.value || "").trim();
      const direccion = String(formCarrito.direccion.value || "").trim();
      const telefono = String(formCarrito.telefono.value || "").trim();
      if (!nombre || !ciudad || !direccion || telefono.replace(/\D/g, "").length < 7) {
        mensaje("Completa nombre, ciudad, dirección y teléfono.");
        return;
      }
      const items = leerCarrito().map((i) => ({
        referencia: i.referencia, cantidad: i.cantidad,
      }));
      if (!items.length) {
        mensaje("El carrito está vacío.");
        return;
      }
      if (enviar) enviar.disabled = true;
      mensaje("Enviando pedido…");
      try {
        const respuesta = await fetch("/carrito/pedido", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            cliente: { nombre, ciudad, direccion, telefono },
            items,
            uuid: (window.crypto && window.crypto.randomUUID)
              ? window.crypto.randomUUID()
              : `web-${Date.now()}`,
          }),
        });
        const datos = await respuesta.json().catch(() => ({}));
        if (respuesta.ok && datos.ok) {
          guardarCarrito([]);
          const exito = document.getElementById("carrito-exito");
          const contenido = document.getElementById("carrito-contenido");
          const numero = document.getElementById("carrito-numero");
          if (numero) numero.textContent = datos.numero || "";
          if (contenido) contenido.hidden = true;
          if (exito) exito.hidden = false;
          return;
        }
        const errores = {
          datos: "Completa nombre, ciudad, dirección y teléfono.",
          vacio: "El carrito está vacío.",
          producto: "Un producto ya no está disponible.",
          existencia: "Un producto ya no tiene la cantidad disponible. Revisa el carrito.",
          minimo: "El total no alcanza el mínimo de compra.",
          panel_no: "La tienda no está conectada al panel. Intenta más tarde.",
          token: "La tienda no pudo autorizar el pedido. Intenta más tarde.",
          conexion: "No se pudo conectar con el panel. Intenta de nuevo.",
          panel: "No se pudo registrar el pedido. Intenta de nuevo.",
        };
        mensaje(errores[datos.error] || "No se pudo enviar el pedido.");
      } catch (_) {
        mensaje("No se pudo conectar. Intenta de nuevo.");
      } finally {
        if (enviar) enviar.disabled = false;
      }
    });
  }

  if (fichaAgregar) {
    fichaAgregar.addEventListener("click", () => {
      agregarAlCarrito(
        fichaAgregar.dataset.ref || "",
        fichaCantidadValor
      );
      if (ficha) ficha.close();
    });
  }

  actualizarContador();
  pintarCarrito();

  /* ---------- ficha del producto ---------- */

  const ficha = $("#ficha");
  const fichaMedia = $("#ficha-media");
  const fichaCategoria = $("#ficha-categoria");
  const fichaNombre = $("#ficha-nombre");
  const fichaReferencia = $("#ficha-referencia");
  const fichaDescripcion = $("#ficha-descripcion");
  const fichaPrecio = $("#ficha-precio");
  const fichaCta = $("#ficha-whatsapp");
  const fichaCtaTexto = $("#ficha-whatsapp-texto");

  const abrirFicha = (id) => {
    if (!ficha) return;
    const producto = PRODUCTOS.find((p) => p.id === id);
    if (!producto) return;
    const categoria = categoriaPorId[producto.categoria]?.nombre || "";

    fichaMedia.dataset.cat = producto.categoria;
    fichaMedia.innerHTML = producto.imagen
      ? `<span class="ficha__fondo" aria-hidden="true"></span>
         <img src="${escapar(producto.imagen)}" alt="">`
      : icono(producto.icono);
    if (producto.imagen) {
      const fondo = fichaMedia.querySelector(".ficha__fondo");
      if (fondo) fondo.style.backgroundImage = `url("${producto.imagen}")`;
    }
    fichaCategoria.textContent = categoria;
    fichaNombre.textContent = producto.nombre;
    if (fichaReferencia) {
      fichaReferencia.textContent = producto.referencia
        ? `Ref. ${producto.referencia}`
        : "";
      fichaReferencia.hidden = !producto.referencia;
    }
    fichaDescripcion.textContent = producto.descripcion;
    fichaPrecio.textContent =
      producto.precio == null
        ? "Precio y disponibilidad por WhatsApp"
        : formatoPrecio.format(producto.precio);
    if (fichaAgregar) {
      const maximo = maximoProducto(producto);
      const puede = Boolean(producto.referencia) && maximo > 0;
      fichaAgregar.dataset.ref = producto.referencia || "";
      fichaAgregar.hidden = !puede;
      fichaAgregar.disabled = !puede;
      if (fichaCompra) fichaCompra.hidden = !puede;
      fichaCantidadValor = 1;
      fichaCantidadMax = Math.max(1, maximo);
      pintarFichaCantidad();
    }

    const mensaje =
      `Hola, me interesa ${producto.nombre} (${categoria}). ` +
      "¿Me das precio y disponibilidad?";
    const url = enlaceWhatsApp(mensaje);
    if (url) {
      fichaCta.href = url;
      fichaCta.target = "_blank";
      fichaCta.rel = "noopener";
      fichaCtaTexto.textContent = "Consultar por WhatsApp";
      fichaCta.onclick = null;
    } else {
      fichaCta.href = "/contacto";
      fichaCta.removeAttribute("target");
      fichaCta.removeAttribute("rel");
      fichaCtaTexto.textContent = "Escríbenos";
      fichaCta.onclick = () => ficha.close();
    }

    if (!ficha.open) ficha.showModal();
    document.body.classList.add("sin-scroll");
  };

  const fichaDesdeHash = () => {
    const coincidencia = location.hash.match(/^#p-(\d+)$/);
    if (coincidencia) abrirFicha(Number(coincidencia[1]));
  };

  /* ---------- eventos ---------- */

  const inicializarEventos = () => {
    const chips = $("#chips");
    if (chips) {
      chips.addEventListener("click", (evento) => {
        const chip = evento.target.closest(".chip");
        if (!chip) return;
        estado.categoria = chip.dataset.filtro;
        marcarChips();
        pintarProductos();
      });
    }

    const flotante = $("#categorias-flotantes");
    if (flotante) {
      flotante.addEventListener("click", (evento) => {
        const boton = evento.target.closest(".categoria-flotante");
        if (!boton) return;
        estado.categoria = boton.dataset.filtro;
        marcarChips();
        pintarProductos();
      });
    }

    const buscar = $("#buscar");
    if (buscar) {
      let temporizador;
      buscar.addEventListener("input", (evento) => {
        clearTimeout(temporizador);
        const valor = evento.target.value;
        temporizador = setTimeout(() => {
          estado.q = valor;
          pintarProductos();
        }, 140);
      });
    }

    const orden = $("#orden");
    if (orden) {
      orden.addEventListener("change", (evento) => {
        estado.orden = evento.target.value;
        pintarProductos();
      });
    }

    const limpiar = $("#limpiar");
    if (limpiar) {
      limpiar.addEventListener("click", () => {
        estado.categoria = "todos";
        estado.q = "";
        if (buscar) buscar.value = "";
        if (orden) orden.value = "recomendado";
        estado.orden = "recomendado";
        marcarChips();
        pintarProductos();
      });
    }

    window.addEventListener("hashchange", () => {
      if (/^#p-\d+$/.test(location.hash)) {
        fichaDesdeHash();
      } else if (ficha && ficha.open) {
        ficha.close();
      }
    });

    if (ficha) {
      ficha.addEventListener("close", () => {
        document.body.classList.remove("sin-scroll");
        if (location.hash.startsWith("#p-")) {
          history.replaceState(null, "", location.pathname + location.search);
        }
      });
      ficha.addEventListener("click", (evento) => {
        if (evento.target === ficha) ficha.close();
      });
    }

    document.addEventListener("click", (evento) => {
      if (evento.target.closest("[data-cerrar]") && ficha) ficha.close();
    });

    const cabecera = $("#cabecera");
    const botonMenu = $(".menu-boton");
    if (cabecera && botonMenu) {
      const cerrarMenu = () => {
        cabecera.classList.remove("cabecera--abierta");
        botonMenu.setAttribute("aria-expanded", "false");
        botonMenu.setAttribute("aria-label", "Abrir menú");
      };
      botonMenu.addEventListener("click", () => {
        const abierto = cabecera.classList.toggle("cabecera--abierta");
        botonMenu.setAttribute("aria-expanded", String(abierto));
        botonMenu.setAttribute(
          "aria-label",
          abierto ? "Cerrar menú" : "Abrir menú"
        );
      });
      $$("#menu a").forEach((enlace) =>
        enlace.addEventListener("click", cerrarMenu)
      );
      document.addEventListener("keydown", (evento) => {
        if (evento.key === "Escape") cerrarMenu();
      });
      window.addEventListener("resize", () => {
        if (window.innerWidth >= 900) cerrarMenu();
      });

      const alDesplazar = () =>
        cabecera.classList.toggle("pegada", window.scrollY > 6);
      alDesplazar();
      window.addEventListener("scroll", alDesplazar, { passive: true });
    }

    const botonMotion = $("#motion");
    if (botonMotion) {
      botonMotion.addEventListener("click", () => {
        aplicarAnimaciones(!animaciones, true);
        if (animaciones) prepararRevelados();
      });
    }
  };

  /* ---------- movimiento ---------- */

  const aplicarAnimaciones = (activo, guardar) => {
    animaciones = activo;
    const raiz = document.documentElement;
    raiz.classList.toggle("motion-on", activo);
    raiz.classList.toggle("motion-off", !activo);
    raiz.classList.toggle("con-motion", activo);
    if (guardar) {
      try {
        localStorage.setItem("baruj-movimiento", activo ? "si" : "no");
      } catch (_) {}
    }
    const boton = $("#motion");
    if (boton) {
      boton.setAttribute("aria-pressed", String(activo));
      boton.textContent = activo ? "Animaciones: sí" : "Animaciones: no";
    }
    if (!activo) {
      $$(".collage").forEach((el) => {
        el.style.transform = "";
      });
      $$(".producto").forEach((el) => {
        el.style.setProperty("--px", "0deg");
        el.style.setProperty("--py", "0deg");
      });
    }
  };

  const iniciarProgreso = () => {
    const barra = $("#progreso");
    if (!barra) return;
    let pendiente = false;
    const pintar = () => {
      const altura = document.documentElement.scrollHeight - window.innerHeight;
      const avance =
        altura > 0 ? Math.min(1, Math.max(0, window.scrollY / altura)) : 0;
      barra.style.transform = `scaleX(${avance})`;
      pendiente = false;
    };
    const pedir = () => {
      if (!pendiente) {
        pendiente = true;
        requestAnimationFrame(pintar);
      }
    };
    pintar();
    window.addEventListener("scroll", pedir, { passive: true });
    window.addEventListener("resize", pedir);
  };

  const iniciarCollage = () => {
    const collage = $(".collage");
    const hero = $(".hero");
    if (!collage || !hero) return;
    // Con un efecto de temporada activo, en móvil se apaga el hover/parallax
    // del collage: provoca recálculos de estilo en cada frame y tilda la página.
    const omitir = () =>
      document.body.classList.contains("con-efecto") && window.innerWidth < 900;
    let rx = 0;
    let ry = 0;
    let par = 0;
    let pendiente = false;
    const pintar = () => {
      collage.style.transform =
        `perspective(1000px) translate3d(0, ${par.toFixed(1)}px, 0)` +
        ` rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
      pendiente = false;
    };
    const pedir = () => {
      if (!pendiente) {
        pendiente = true;
        requestAnimationFrame(pintar);
      }
    };
    hero.addEventListener(
      "pointermove",
      (evento) => {
        if (!animaciones || omitir()) return;
        const r = hero.getBoundingClientRect();
        const x = (evento.clientX - r.left) / r.width - 0.5;
        const y = (evento.clientY - r.top) / r.height - 0.5;
        ry = x * 6;
        rx = -y * 4;
        pedir();
      },
      { passive: true }
    );
    hero.addEventListener("pointerleave", () => {
      if (!animaciones || omitir()) return;
      rx = 0;
      ry = 0;
      pedir();
    });
    const alScroll = () => {
      if (!animaciones || omitir()) return;
      const r = collage.getBoundingClientRect();
      par = Math.max(
        -18,
        Math.min(18, (r.top - window.innerHeight / 2) * -0.035)
      );
      pedir();
    };
    alScroll();
    window.addEventListener("scroll", alScroll, { passive: true });
  };

  const iniciarTilt = () => {
    document.addEventListener(
      "pointermove",
      (evento) => {
        if (!animaciones) return;
        const carta = evento.target.closest(".producto");
        if (!carta) return;
        const r = carta.getBoundingClientRect();
        const x = (evento.clientX - r.left) / r.width - 0.5;
        const y = (evento.clientY - r.top) / r.height - 0.5;
        carta.style.setProperty("--py", `${(x * 5).toFixed(2)}deg`);
        carta.style.setProperty("--px", `${(-y * 4).toFixed(2)}deg`);
      },
      { passive: true }
    );
    document.addEventListener(
      "pointerout",
      (evento) => {
        if (!animaciones) return;
        const carta = evento.target.closest(".producto");
        if (!carta) return;
        if (!carta.contains(evento.relatedTarget)) {
          carta.style.setProperty("--py", "0deg");
          carta.style.setProperty("--px", "0deg");
        }
      },
      { passive: true }
    );
  };

  let reveladosListos = false;
  const prepararRevelados = () => {
    if (reveladosListos || !animaciones || !("IntersectionObserver" in window)) {
      return;
    }
    reveladosListos = true;
    const observador = new IntersectionObserver(
      (entradas) => {
        for (const entrada of entradas) {
          if (entrada.isIntersecting) {
            entrada.target.classList.add("visible");
            observador.unobserve(entrada.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" }
    );
    const marcar = (el, i = 0) => {
      if (el.dataset.revelar !== undefined) return;
      el.dataset.revelar = "";
      el.style.setProperty("--retraso", `${Math.min(i, 4) * 70}ms`);
      observador.observe(el);
    };
    $$(".seccion__cabecera").forEach((el) => marcar(el));
    $$(".categoria").forEach((el, i) => marcar(el, i));
    $$(".producto-marco").forEach((el, i) => marcar(el, i));
    $$(".pilar").forEach((el, i) => marcar(el, i));
    $$(".opinion").forEach((el, i) => marcar(el, i));
    $$(".contacto__tarjeta").forEach((el, i) => marcar(el, i));
    $$(".marca-bloque__texto, .contacto__texto").forEach((el) => marcar(el));
  };

  /* ---------- arranque ---------- */

  const categoriaInicial = new URLSearchParams(location.search).get("categoria");
  if (
    categoriaInicial &&
    CATEGORIAS.some((c) => c.id === categoriaInicial)
  ) {
    estado.categoria = categoriaInicial;
  }

  prepararEnlaces();
  const prepararCinta = () => {
    const grupos = [...document.querySelectorAll(".cinta__grupo")];
    if (!grupos.length) return;
    const originales = [...grupos[0].children];
    if (!originales.length) return;
    const llenar = (grupo) => {
      let vueltas = 0;
      while (
        grupo.getBoundingClientRect().width < window.innerWidth * 1.05 &&
        vueltas < 30
      ) {
        originales.forEach((item) =>
          grupo.appendChild(item.cloneNode(true))
        );
        vueltas += 1;
      }
    };
    grupos.forEach(llenar);
    let temporizador = null;
    window.addEventListener("resize", () => {
      clearTimeout(temporizador);
      temporizador = setTimeout(() => grupos.forEach(llenar), 200);
    });
  };

  pintarCategorias();
  iniciarCarruselCategorias();
  prepararCinta();
  iniciarOpiniones();
  pintarChips();
  pintarProductos();
  inicializarEventos();
  iniciarCategoriasFlotantes();
  fichaDesdeHash();
  aplicarAnimaciones(animaciones, false);
  iniciarProgreso();
  iniciarCollage();
  iniciarTilt();
  prepararRevelados();

  const anio = $("#anio");
  if (anio) anio.textContent = String(new Date().getFullYear());
})();
