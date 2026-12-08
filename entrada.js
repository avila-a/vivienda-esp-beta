// Página de entrada (portada): se ve solo con la dirección principal, sin nada detrás de «#». Los enlaces a un lugar,
// el buscador y «Vivienda en España» de la cabecera («#/») van directamente a las fichas. Se carga sin «defer», justo
// después de la portada, para que no se vea la ficha un momento antes de taparla.
(function () {
  const portada = document.getElementById("portada");
  function ver() {
    const enPortada = location.hash.replace(/^#/, "") === "";
    portada.hidden = !enPortada;
    document.documentElement.classList.toggle("con-portada", enPortada);
  }
  window.addEventListener("hashchange", ver);
  // «Empezar» y los temas son enlaces reales, para que Google llegue a los lugares (indexacion.md) y para que funcionen sin
  // JavaScript; un clic normal sigue sin recargar. Por delegación: app.js vuelve a escribir los temas con su cifra
  portada.addEventListener("click", (ev) => {
    const a = ev.target.closest && ev.target.closest("a[data-ruta]");
    if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
    ev.preventDefault();
    ev.stopPropagation();   // app.js, si ya está cargado, haría lo mismo
    const destino = a.dataset.ruta;
    // Si la dirección ya es la de destino, no habrá «hashchange»: se quita la portada aquí
    if (location.hash === destino) {
      portada.hidden = true;
      document.documentElement.classList.remove("con-portada");
    } else location.hash = destino;
  });
  ver();
})();
