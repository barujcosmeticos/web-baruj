/* Prepara las páginas del PDF dentro de Chromium (generación en el servidor). */
(() => {
  const leerJson = (id) => {
    const nodo = document.getElementById(id);
    if (!nodo) return null;
    try {
      return JSON.parse(nodo.textContent || "null");
    } catch (_) {
      return null;
    }
  };

  const iniciar = async () => {
    try {
      const datos = leerJson("pdf-datos");
      if (!datos) throw new Error("Faltan los datos del PDF.");
      if (typeof window.__prepararPaginasPdf !== "function") {
        throw new Error("El generador de páginas no está disponible.");
      }
      await window.__prepararPaginasPdf(datos);
      window.__pdfListo = true;
    } catch (error) {
      console.error(error);
      window.__pdfError = String((error && error.message) || error);
    }
  };

  iniciar();
})();
