// Rediseño a partir de cohorte.es (24 de diciembre de 2026; notes/page_redesign/cohorte_trabajos.md y propuestas/LEEME.md).
// Se carga después de app.js y usa sus funciones y su estado (los scripts clásicos comparten sus nombres). No calcula
// ninguna cifra: cada número es un texto escrito por R (estado.cifras, series, rangos, portada.json, de portada_datos.R);
// aquí solo se eligen y se colocan. Las frases con equivalencias redondas («4 de cada 10»…) las comprueba portada_datos.R.
"use strict";

// --- Shared helpers ------------------------------------------------------------------------------------------
const cifra = (col) => estado.cifras.get(col);
const textoDe = (col) => { const x = cifra(col); return x && x.texto != null ? x.texto : "…"; };
const colDe = (col) => (estado.col && estado.col.columnas[col]) || {};
const conMarcaAviso = (col) => avisosDeCifra(col).length ? ' <span class="marca-aviso">⚠ con avisos</span>' : "";
const avisosHtml = (col) => avisosFila(avisosDeCifra(col));
const enlaceTema = (f, t, c, clase, dentro) => {
  const ruta = rutaTema(f, t, c);
  return '<a class="' + clase + '" href="' + esc("espana/" + ruta) + '" data-ruta="' + esc(ruta) + '">' + dentro + "</a>";
};
const fechaLarga = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

// --- L2: search on the landing ---------------------------------------------------------------------------------
if ($("buscar-portada")) {
  iniciarBuscador("buscar-portada", "resultados-portada", "buscar-estado-portada");
  // Sample places: with the Sevilla test data, places of that province; with all Spain, the big cities
  const prueba = DATOS === "datos_prueba/";
  const atajos = prueba
    ? [["España", "#/nacional/00"], ["Sevilla", "#/municipio/41091"], ["Dos Hermanas", "#/municipio/41038"], ["Carmona", "#/municipio/41024"],
      ["Provincia de Sevilla", "#/provincia/41"]]
    : [["España", "#/nacional/00"], ["Madrid", "#/municipio/28079"], ["Barcelona", "#/municipio/08019"], ["València", "#/municipio/46250"],
      ["Sevilla", "#/municipio/41091"], ["Málaga", "#/municipio/29067"], ["Zaragoza", "#/municipio/50297"], ["Bilbao", "#/municipio/48020"]];
  $("pb-atajos").innerHTML = '<span class="pb-prueba">Prueba con</span> ' + atajos.map(([n, r]) => '<a href="' + r + '" data-ruta="' + r + '">' + esc(n) + "</a>").join(" ") +
    '<br><span class="pb-o">O con una calle:</span> <button type="button" class="boton-enlace" id="pb-calle">Feria 10, Sevilla</button>';
  $("pb-calle").addEventListener("click", () => {
    const e = $("buscar-portada");
    e.value = "Feria 10, Sevilla";
    e.focus();
    e.dispatchEvent(new Event("input"));
  });
  // On the landing the header search would be a second box: hidden there (CSS) while the landing has its own
}

// --- L1: the brand goes back to the landing ----------------------------------------------------------------------
// Solo en la portada (la raíz): en las copias de cada lugar no hay portada y la marca lleva a la raíz como un enlace normal
if ($("portada")) {
  const marca = document.querySelector(".cabecera .marca");
  if (marca) { marca.setAttribute("href", "#"); marca.addEventListener("click", (ev) => { ev.preventDefault(); history.pushState(null, "", location.pathname + location.search); dispatchEvent(new HashChangeEvent("hashchange")); scrollTo(0, 0); }); }
}

// --- L3: dotted map ----------------------------------------------------------------------------------------------
async function pintarMapaPuntos() {
  const fig = $("portada-mapa");
  const [svg, ley] = await Promise.all([fetch(DATOS + "mapa_puntos.svg").then((r) => { if (!r.ok) throw new Error("mapa_puntos.svg"); return r.text(); }), cargar("mapa_puntos.json")]);
  fig.innerHTML = svg + '<figcaption><p class="mp-dato" aria-live="polite"><span class="mp-ayuda">Pasa por una provincia para ver su alquiler; púlsala para abrirla.</span></p>' +
    '<p class="mp-titulo">' + esc(ley.titulo) + ", por provincia</p>" +
    '<div class="mp-escala" aria-hidden="true"><div class="mp-barra">' + ley.clases.map((c) => '<span style="background:' + c.color + '"></span>').join("") + "</div>" +
    '<div class="mp-cortes">' + [ley.clases[0].rotulo.split(" a ")[0]].concat(ley.clases.map((c) => c.rotulo.split(" a ")[1])).map((x) => "<span>" + esc(x) + "</span>").join("") + "</div></div>" +
    '<ul class="oculto">' + ley.clases.map((c) => "<li>De " + esc(c.rotulo) + " €/m²: " + c.n + " provincias</li>").join("") + "</ul>" +
    '<p class="mp-fuente">' + esc(ley.fuente) + ".</p></figcaption>";
  fig.hidden = false;
  const lienzo = fig.querySelector("svg"), dato = fig.querySelector(".mp-dato");
  const ayuda = dato.innerHTML;
  let activa = null;
  const marcar = (g) => {
    if (g === activa) return;
    if (activa) activa.classList.remove("activa");
    activa = g;
    lienzo.classList.toggle("con-activa", !!g);
    if (g) { g.classList.add("activa"); dato.innerHTML = "<b>" + esc(g.dataset.nombre) + "</b> " + esc(g.dataset.cifra); }
    else dato.innerHTML = ayuda;
  };
  lienzo.addEventListener("pointermove", (ev) => marcar(ev.target.closest("g[data-codigo]")));
  lienzo.addEventListener("pointerleave", () => marcar(null));
  lienzo.addEventListener("click", (ev) => {
    const g = ev.target.closest("g[data-codigo]");
    if (!g) return;
    // On touch, the first tap shows the province and the second opens it
    if (ev.pointerType === "touch" || matchMedia("(pointer: coarse)").matches) { if (!g.classList.contains("activa") || dato.dataset.ultimo !== g.dataset.codigo) { marcar(g); dato.dataset.ultimo = g.dataset.codigo; return; } }
    location.hash = "#/provincia/" + g.dataset.codigo;
  });
}

// --- L4: theme cards with a mini chart ----------------------------------------------------------------------------
const W_MINI = 260, H_MINI = 74;
// Sparkline: area and line; the first and last point marked; years at the ends
function miniLinea(pts, color, etIzq, etDcha, marcas) {
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y1 = Math.max(...ys) * 1.08;
  const izq = 4, der = 4, arr = 8, abj = 18;
  const sx = (x) => izq + (x - x0) / ((x1 - x0) || 1) * (W_MINI - izq - der);
  const sy = (y) => arr + (1 - y / y1) * (H_MINI - arr - abj);
  const linea = pts.map((p) => sx(p.x).toFixed(1) + "," + sy(p.y).toFixed(1)).join(" ");
  const area = sx(x0) + "," + sy(0) + " " + linea + " " + sx(x1) + "," + sy(0);
  let g = '<polygon points="' + area + '" fill="' + color + '" opacity="0.12"/>' +
    '<polyline points="' + linea + '" fill="none" stroke="' + color + '" stroke-width="2" stroke-linejoin="round"/>';
  (marcas || []).forEach((m) => { g += '<circle cx="' + sx(m.x) + '" cy="' + sy(m.y) + '" r="3.5" fill="' + color + '" stroke="#fff" stroke-width="1.5"/>'; });
  g += '<text x="' + izq + '" y="' + (H_MINI - 3) + '" class="mini-eje">' + esc(etIzq) + "</text>" +
    '<text x="' + (W_MINI - der) + '" y="' + (H_MINI - 3) + '" text-anchor="end" class="mini-eje">' + esc(etDcha) + "</text>";
  return '<svg viewBox="0 0 ' + W_MINI + " " + H_MINI + '" aria-hidden="true" focusable="false">' + g + "</svg>";
}
// Strip of dots: one per area, the lowest and the highest named
function miniTira(v, t, nombres, color) {
  const izq = 6, der = 6, y = 26;
  const lo = Math.min(...v), hi = Math.max(...v);
  const sx = (x) => izq + (x - lo) / ((hi - lo) || 1) * (W_MINI - izq - der);
  let g = '<line x1="' + izq + '" x2="' + (W_MINI - der) + '" y1="' + y + '" y2="' + y + '" stroke="#d9d6cf"/>';
  v.forEach((x) => { g += '<circle cx="' + sx(x).toFixed(1) + '" cy="' + y + '" r="5" fill="' + color + '" opacity="0.35"/>'; });
  const jMin = v.indexOf(lo), jMax = v.indexOf(hi);
  g += '<circle cx="' + sx(lo) + '" cy="' + y + '" r="5.5" fill="' + color + '" stroke="#fff" stroke-width="1.5"/>' +
    '<circle cx="' + sx(hi) + '" cy="' + y + '" r="5.5" fill="' + color + '" stroke="#fff" stroke-width="1.5"/>';
  g += '<text x="' + izq + '" y="' + (y + 22) + '" class="mini-eje">' + esc(t[jMin]) + "</text>" +
    '<text x="' + izq + '" y="' + (y + 36) + '" class="mini-nombre">' + esc(nombres[jMin]) + "</text>" +
    '<text x="' + (W_MINI - der) + '" y="' + (y + 22) + '" text-anchor="end" class="mini-eje">' + esc(t[jMax]) + "</text>" +
    '<text x="' + (W_MINI - der) + '" y="' + (y + 36) + '" text-anchor="end" class="mini-nombre">' + esc(nombres[jMax]) + "</text>";
  return '<svg viewBox="0 0 ' + W_MINI + " " + H_MINI + '" aria-hidden="true" focusable="false">' + g + "</svg>";
}
// Two bars: 100 rented homes against the figure of the theme
function miniBarras(filas) {
  const izq = 0, der = 52, alto = 13, hueco = 22;
  const hi = Math.max(...filas.map((f) => f.valor));
  let g = "";
  filas.forEach((f, i) => {
    const y = 6 + i * (alto + hueco);
    const w = Math.max(2, f.valor / hi * (W_MINI - izq - der));
    g += '<text x="0" y="' + (y - 1) + '" class="mini-nombre">' + esc(f.etiqueta) + "</text>" +
      '<rect x="' + izq + '" y="' + (y + 3) + '" width="' + w.toFixed(1) + '" height="' + alto + '" rx="2" fill="' + f.color + '"/>' +
      '<text x="' + (izq + w + 6) + '" y="' + (y + 14) + '" class="mini-valor">' + esc(f.texto) + "</text>";
  });
  return '<svg viewBox="0 0 ' + W_MINI + " " + H_MINI + '" aria-hidden="true" focusable="false">' + g + "</svg>";
}

// What each card shows beside its figure: the mini chart and one line of context, from texts written by R
function extraTarjeta(f, t, c) {
  const color = colorTema(t.variables[0].columna), s = f.series || {};
  switch (t.id) {
    case "alquiler": {
      const r = f.rangos && f.rangos.cifras[c.v.columna];
      if (!r) return null;
      const gr = f.rangos.grupos[r.grupo];
      const nombres = r.i.map((k) => [].concat(gr.nombres)[k]);
      return { svg: miniTira(r.v, r.t, nombres, color), contexto: "Cada punto, una provincia: " + r.v.length + " con dato. La subida más baja y la más alta." };
    }
    case "compra": {
      const p = s.venta && s.venta.puntos;
      if (!p || !p.length) return null;
      const pts = p.map((q) => ({ x: q.anio, y: q.m2 }));
      const marcas = pts.filter((q) => q.x === 2015 || q.x === 2024);
      return { svg: miniLinea(pts, color, String(p[0].anio), String(p[p.length - 1].anio), marcas),
        contexto: "Por m²: " + textoDe("precio_venta_m2_2015") + " en 2015 y " + textoDe("precio_venta_m2_2024") + " en 2024." };
    }
    case "turisticas": {
      const p = s.turisticas && s.turisticas.puntos;
      if (!p || !p.length || !s.turisticas.con_por100) return null;
      const pts = p.map((q) => ({ x: q.anio + (MESES[q.mes].num - 1) / 12, y: q.por100 }));
      const a = p[0], b = p[p.length - 1];
      return { svg: miniLinea(pts, color, a.mes + " " + a.anio, b.mes + " " + b.anio, [pts[0], pts[pts.length - 1]]),
        contexto: a.texto_por100 + " en " + a.mes + " de " + a.anio + "; " + b.texto_por100 + " en " + b.mes + " de " + b.anio + ". Cada medición, la foto de un día." };
    }
    case "construccion": {
      const k = s.construccion;
      if (!k || !k.anios) return null;
      const pts = k.anios.map((a, i) => ({ x: a, y: k.valores[i] }));
      const jMax = k.valores.indexOf(Math.max(...k.valores));
      return { svg: miniLinea(pts, color, String(k.anios[0]), String(k.anios[k.anios.length - 1]), [pts[jMax], pts[pts.length - 1]]),
        contexto: "Viviendas terminadas cada año: " + k.textos[jMax] + " en " + k.anios[jMax] + ", " + k.textos[k.textos.length - 1] + " en " + k.anios[k.anios.length - 1] + "." };
    }
    case "vacias":
    case "poco_uso": {
      const x = c.x;
      if (x.valor == null) return null;
      const nombre = t.id === "vacias" ? "vacías" : "no principales";
      return { svg: miniBarras([{ etiqueta: "Alquiladas", valor: 100, texto: "100", color: "#c9c7c0" }, { etiqueta: nombre[0].toUpperCase() + nombre.slice(1), valor: x.valor, texto: x.texto, color }]),
        contexto: t.id === "vacias" ? textoDe("vacias") + " vacías según el consumo de luz: el " + textoDe("vacias_pct_viviendas") + " de todas las viviendas."
          : textoDe("no_principales") + " viviendas no son la residencia habitual de nadie: el " + textoDe("no_principales_pct_viviendas") + " del total." };
    }
  }
  return null;
}

function htmlTarjetas(f) {
  const filas = estado.temas.temas.filter((t) => t.id !== "resumen").map((t) => ({ t, c: cifraDeTema(t) })).filter((x) => x.c);
  return '<div class="ps-cabeza"><h2 id="pt-titulo">La vivienda en España, en seis cifras</h2><p class="ps-fecha" id="pt-fecha"></p></div>' +
    '<ul class="tarjetas-temas">' + filas.map(({ t, c }) => {
      const e = extraTarjeta(f, t, c) || {};
      const col = c.v.columna;
      const dentro = '<span class="tt-tema">' + esc(t.titulo) + "</span>" +
        '<span class="tt-cifra' + (String(c.x.texto).length > 9 ? " larga" : "") + '">' + esc(c.x.texto) + "</span>" +
        '<span class="tt-que">' + esc(sinFecha(c.c.titulo, c.c.fecha) || c.v.nombre) + "</span>" +
        '<span class="tt-grafico">' + (e.svg || "") + "</span>" +
        '<span class="tt-contexto">' + esc(e.contexto || "") + "</span>" +
        '<span class="tt-fecha">' + esc(conPeriodo(c.c.fecha || "", [f.periodo_construccion])) + conMarcaAviso(col) + "</span>" +
        '<span class="tt-ir" aria-hidden="true">Ver ' + esc(t.titulo.toLowerCase()) + " →</span>";
      return '<li style="--color:' + colorTema(t.variables[0].columna) + '">' + enlaceTema(f, t, c, "tarjeta-tema", dentro) + "</li>";
    }).join("") + "</ul>";
}

// --- L5: one fact per theme, with its chart (texts approved by the user, 24 December 2026) -----------------------------------------------------------
// Vacías y alquiladas por tipo de municipio (graficos/vacias_grado_urbanizacion.json, de R): tres grupos, dos barras
// cada uno, en la misma escala. Las cifras son los textos de R; aquí solo se colocan.
let GRUPOS_URB = null, GRUPOS_POCO = null, PORTADA = null;
function svgTiposMunicipio(d) {
  const W = anchoGrafico(), izq = 0, der = 210, alto = 16, hueco = 6;
  const corto = { "Ciudades": "Ciudades", "Localidades y zonas periurbanas": "Zonas periurbanas" };
  const nombre = (g) => corto[g.nombre] || "Pueblos y zonas rurales";
  const color = (id) => d.series.find((x) => x.id === id).color;
  const max = Math.max(...d.grupos.flatMap((g) => g.barras.map((b) => b.valor)));
  const sx = (v) => v / max * (W - izq - der);
  let y = 0, g = "";
  d.grupos.forEach((gr) => {
    g += '<text x="0" y="' + (y + 14) + '" font-size="14" font-weight="600" fill="' + TINTA + '">' + esc(nombre(gr)) + "</text>" +
      '<text x="0" y="' + (y + 30) + '" font-size="12" fill="' + TINTA_SUAVE + '" style="font-family:inherit">' + esc(gr.texto_municipios + " municipios, " + gr.texto_viviendas + " viviendas") + "</text>";
    y += 40;
    gr.barras.forEach((b) => {
      const serie = d.series.find((x) => x.id === b.serie);
      const w = Math.max(2, sx(b.valor));
      const num = b.texto[0].replace(/ viviendas$/, ""), pct = b.texto[1].replace(/ de las viviendas$/, "");
      g += '<rect x="' + izq + '" y="' + y + '" width="' + w.toFixed(1) + '" height="' + alto + '" rx="2" fill="' + color(b.serie) + '"><title>' +
        esc(nombre(gr) + ", " + serie.unidad + ": " + b.texto[0] + " (" + pct + " de sus viviendas)") + "</title></rect>" +
        '<text x="' + (izq + w + 6) + '" y="' + (y + 12.5) + '" font-size="12.5" fill="' + TINTA + '"><tspan font-weight="600">' + esc(num) + "</tspan> " +
        esc(serie.unidad) + ' <tspan fill="' + TINTA_SUAVE + '">(' + esc(pct) + ")</tspan></text>";
      y += alto + hueco;
    });
    y += 14;
  });
  const detalle = d.grupos.map((gr) => nombre(gr) + ": " + gr.barras.map((b) => b.texto[0] + " " + d.series.find((x) => x.id === b.serie).unidad).join(", ")).join("; ") + ".";
  return abrirSvg(W, y, "Viviendas vacías y alquiladas, por tipo de municipio", detalle) + g + "</svg>";
}
function htmlTiposMunicipio(d) {
  const leyenda = '<div class="leyenda-meses">' + d.series.map((x) => '<span><svg width="14" height="14" aria-hidden="true"><rect width="14" height="14" rx="2" fill="' + x.color + '"/></svg> ' + esc(x.nombre) + "</span>").join("") + "</div>";
  const tabla = tablaHtml(["Tipo de municipio", "Municipios", "Viviendas"].concat(d.series.map((x) => x.nombre)),
    d.grupos.map((g) => [esc({ "Localidades y zonas periurbanas": "Zonas periurbanas", "Pueblos, zonas rurales y municipios de menos de 1.000 habitantes": "Pueblos y zonas rurales (con los municipios de menos de 1.000 habitantes)" }[g.nombre] || g.nombre), esc(g.texto_municipios), esc(g.texto_viviendas)].concat(g.barras.map((b) => esc(b.texto[0]) + "<br>" + esc(b.texto[1])))));
  const notas = ["Tipo de municipio: el grado de urbanización de Eurostat. Ciudades: municipios densos y grandes; zonas periurbanas: densidad intermedia; pueblos y zonas rurales: poca densidad, y todos los municipios de menos de 1.000 habitantes."]
    .concat((d.notas || []).map((n) => n.texto));
  return htmlGrafico("Viviendas vacías y alquiladas, por tipo de municipio", leyenda + svgTiposMunicipio(d), tabla, notas, d.fuente);
}

const sinSigno = (t) => String(t).replace(/^\+/, "");
// Texts in the style of cohorte.es: a headline with one fact, a paragraph with the change or the scale, and one
// with what it means for people. No method in the text (it stays in each theme); every number is a text written by R.
function hechosDe(f) {
  const s = f.series || {}, sal = f.salarios;
  const ra = f.rangos && f.rangos.cifras.alquiler_m2_variacion_pct_2015_2024;
  const frase = (f.frase_salario || {}).alquiler_m2_variacion_pct_2015_2024 || "";
  const mFrase = /En (\d+) de las (\d+) provincias/.exec(frase);
  const hip = s.hipoteca && s.hipoteca.puntos && s.hipoteca.puntos[0];
  const k = s.construccion, jMax = k ? k.valores.indexOf(Math.max(...k.valores)) : -1, jMin = k ? k.valores.indexOf(Math.min(...k.valores.slice(jMax))) : -1;
  const T = textoDe;
  // Cifras de portada.json (portada_datos.R)
  const PD = PORTADA || {};
  const por100 = (n) => (PD.vacias_por_100_alquiladas || {})[n] || "…";
  const deMuni = (cod, col) => (PD.lugares && PD.lugares[cod] && PD.lugares[cod][col]) || "…";
  const prot98 = PD.construidas_protegidas_al_anio_1998 || null;
  const pu = (n, i) => { const d = GRUPOS_POCO; const g = d && (n === "total" ? d.total : d.grupos.find((x) => x.nombre === n)); const b = g && g.barras.find((x) => x.serie === "poco_uso"); return b ? b.texto[i].replace(/ de las viviendas$/, "").replace(/ viviendas$/, "") : "…"; };
  const tem = s.temporada && s.temporada.filas && s.temporada.filas[0];
  const lz = s.lanzamientos && s.lanzamientos.puntos.filter((x) => !x.trimestres);
  const lzU = lz && lz[lz.length - 1];
  const grupo = (n, serie) => { const g = GRUPOS_URB && GRUPOS_URB.grupos.find((x) => x.nombre === n); const b = g && g.barras.find((x) => x.serie === serie); return b ? b.texto[0].replace(/ viviendas$/, "") : "…"; };
  const RURAL = "Pueblos, zonas rurales y municipios de menos de 1.000 habitantes";
  const pct = (n, serie) => { const g = GRUPOS_URB && GRUPOS_URB.grupos.find((x) => x.nombre === n); const b = g && g.barras.find((x) => x.serie === serie); return b ? b.texto[1].replace(/ de las viviendas$/, "") : "…"; };
  const barrasDe = (titulo, cols, etiquetas, fuente) => {
    const filas = cols.map((col, i) => { const x = cifra(col); return x && x.valor != null ? { etiqueta: etiquetas[i], valor: x.valor, texto: x.texto, color: colorTema(col), avisos: avisosDeCifra(col) } : null; }).filter(Boolean);
    return htmlGrafico(titulo, svgBarras(filas, titulo), null, [], fuente);
  };
  const subidaAlq = ra ? "entre un " + sinSigno(ra.t[0]) + " y un " + sinSigno(ra.t[ra.t.length - 1]) : "…";
  const sueldo = sal ? sinSigno(sal.salario.texto) : "…", ipc = sal ? sinSigno(sal.ipc.texto) : "…";
  const nProv = mFrase ? "En " + mFrase[1] + " de las " + mFrase[2] + " provincias" : "En la mayoría de las provincias";
  return [
    { id: "alquiler", corto: "Alquiler",
      titular: nProv + " el alquiler subió más que el sueldo",
          parrafos: [
            "De 2015 a 2024 subió " + subidaAlq + ", según la provincia; el sueldo neto medio, un " + sueldo + ".",
            "Y encontrar piso es más difícil: en las capitales, 4 de cada 10 anuncios de alquiler son ya de temporada."],
      cifras: [["alquiladas_pct_principales", "de los hogares viven de alquiler"], ["anuncios_temporada_pct_anuncios_2026_09", "de los anuncios de alquiler de las capitales, de temporada"], ["alquiler_mes_mediana_2024", "alquiler mediano al mes en 2024, de la provincia más barata a la más cara"]],
      grafico: () => ra ? htmlRango(f, "alquiler_m2_variacion_pct_2015_2024") : "" },
    { id: "compra", corto: "Compra",
      titular: "En 2024, comprar costaba un " + sinSigno(T("precio_venta_m2_variacion_pct_2015_2024")) + " más por metro cuadrado que en 2015",
          parrafos: [
            "En el mismo tiempo, el sueldo neto medio subió un " + sueldo + ". Comprar es cada vez más difícil con los sueldos, y casi la mitad de las compras de 2025 se hicieron ya sin hipoteca."],
      cifras: [["compraventas_sin_hipoteca_pct_2025", "de las compraventas de 2025, sin hipoteca"], ["precio_venta_medio_2024", "precio medio de una vivienda vendida en 2024"], ["precio_venta_m2_2024", "por metro cuadrado, de media, en 2024"]],
      grafico: () => s.venta ? htmlSerieVenta(s.venta, "m2") : "" },
    { id: "vacias", corto: "Vacías",
      titular: "Más de un millón de viviendas vacías en las ciudades según el consumo de electricidad: una por cada dos alquiladas",
          parrafos: [
            "Son " + grupo("Ciudades", "vacias") + ", el " + pct("Ciudades", "vacias") + " de las viviendas de las " + (GRUPOS_URB ? GRUPOS_URB.grupos[0].texto_municipios : "…") + " ciudades de España, en 2020: " + por100("Ciudades") + " por cada 100 alquiladas. Están justo donde más gente vive de alquiler."],
      cifras: [["vacias", "viviendas vacías, según el consumo de luz de 2020"], ["vacias_pct_viviendas", "de todas las viviendas"], ["vacias_por_anuncio", "vacías por cada anuncio de alquiler para vivir, en las capitales"]],
      grafico: () => GRUPOS_URB ? htmlTiposMunicipio(GRUPOS_URB) : "" },
    { id: "turisticas", corto: "Turísticas",
      titular: "Por cada 100 pisos alquilados para vivir, " + (PD.turisticas_por_100_alquiladas_2026_05_entero || "…") + " se anuncian para turistas",
          parrafos: [
            "En mayo de 2026 se anunciaban para turistas " + T("turisticas_2026_05") + " viviendas: " + T("turisticas_por_100_alquiladas_2026_05") + " por cada 100 alquiladas en toda España. En los sitios más turísticos son muchas más: en Málaga, " + deMuni("29067", "turisticas_por_100_alquiladas_2026_05") + " por cada 100."],
      cifras: [["turisticas_por_100_alquiladas_2026_05", "por cada 100 alquiladas, mayo de 2026"], ["turisticas_pct_viviendas_2026_05", "de todas las viviendas"], ["turisticas_2024_08", "en agosto de 2024"]],
      grafico: () => s.turisticas ? htmlSerieTuristicas(s.turisticas, "por100") : "" },
    { id: "poco_uso", corto: "Segunda residencia",
      titular: "Casi una de cada tres viviendas no es la casa habitual de nadie",
          parrafos: [
            "Son " + T("no_principales") + ": segundas residencias, vacías y casas que se usan unos días al año. En toda España hay " + T("no_principales_por_100_alquiladas") + " por cada 100 alquiladas para vivir; en las grandes ciudades, muchas menos: " + deMuni("28079", "no_principales_por_100_alquiladas") + " en Madrid y " + deMuni("08019", "no_principales_por_100_alquiladas") + " en Barcelona."],
      cifras: [["no_principales", "viviendas que no son la residencia habitual de nadie"], ["no_principales_pct_viviendas", "de todas las viviendas"], ["no_principales_por_100_alquiladas", "por cada 100 alquiladas"]],
      grafico: () => barrasDe("Viviendas de España según su uso, 1 de enero de 2021",
        ["propiedad", "alquiladas", "otro_regimen", "no_principales"], ["Hogares en propiedad", "Hogares de alquiler", "Hogares, otro régimen", "No son la casa habitual de nadie"],
        colDe("no_principales").fuente) },
    { id: "construccion", corto: "Construcción",
      titular: "Se construye menos de un tercio que a finales de los noventa",
          parrafos: [
            "De 2023 a 2025 se terminaron " + T("construidas_al_anio") + " viviendas al año; hacia 1998 eran " + T("construidas_al_anio_1998") + ". Y ahora solo el " + T("construidas_protegidas_pct_construidas") + " son protegidas, las de precio limitado: " + T("construidas_protegidas_al_anio") + " al año" + (prot98 ? ", seis veces menos que hacia 1998 (" + prot98 + ")" : "") + "."],
      cifras: [["construidas_al_anio", "viviendas terminadas al año, media de 2023–2025"], ["construidas_variacion_pct_desde_1998", "frente a 1997–1999"], ["construidas_protegidas_pct_construidas", "de las terminadas, protegidas"]],
      grafico: () => s.construccion ? htmlConstruccion(s.construccion) : "" },
  ];
}

function htmlHechos(f) {
  const hechos = hechosDe(f);
  const pestanas = hechos.map((h, i) => '<button type="button" role="tab" id="ph-tab-' + h.id + '" aria-controls="ph-panel-' + h.id + '" aria-selected="' + (i === 0) + '" tabindex="' + (i === 0 ? 0 : -1) + '" style="--color:' +
    colorTema(estado.temas.temas.find((t) => t.id === h.id).variables[0].columna) + '">' + esc(h.corto) + "</button>").join("");
  const paneles = hechos.map((h, i) => {
    const t = estado.temas.temas.find((x) => x.id === h.id), c = cifraDeTema(t);
    const cifras = h.cifras.filter(([col]) => cifra(col) && cifra(col).texto != null).map(([col, et]) =>
      '<div class="ph-cifra"><span class="ph-numero' + (textoDe(col).length > 9 ? " larga" : "") + '">' + esc(textoDe(col)) + '</span><span class="ph-et">' + esc(et) + conMarcaAviso(col) + "</span></div>").join("");
    return '<div class="ph-panel" role="tabpanel" id="ph-panel-' + h.id + '" aria-labelledby="ph-tab-' + h.id + '"' + (i ? " hidden" : "") + ' data-hecho="' + h.id + '">' +
      '<div class="ph-texto"><h3>' + esc(h.titular) + "</h3>" + h.parrafos.filter(Boolean).map((p) => "<p>" + esc(p) + "</p>").join("") +
      '<div class="ph-cifras">' + cifras + "</div>" +
      (c ? enlaceTema(f, t, c, "ph-boton", "Ver " + esc(t.titulo.toLowerCase()) + " en España →") : "") + "</div>" +
      '<div class="ph-grafico" data-grafico="' + h.id + '"></div></div>';
  }).join("");
  return '<div class="ps-cabeza"><h2 id="ph-titulo">Seis hechos sobre la vivienda en España</h2></div>' +
    '<div class="ph-pestanas" role="tablist" aria-label="Temas">' + pestanas + "</div>" + paneles;
}
function pintarGraficoHecho(f, panel) {
  const caja = panel.querySelector(".ph-grafico");
  if (caja.dataset.hecho) return;
  const h = hechosDe(f).find((x) => x.id === panel.dataset.hecho);
  ANCHO_FORZADO = Math.max(300, Math.min(720, Math.round(caja.clientWidth || 560)));
  try { caja.innerHTML = h.grafico(); } finally { ANCHO_FORZADO = null; }
  caja.dataset.hecho = "1";
}
function conectarHechos(f, zona) {
  const tabs = [...zona.querySelectorAll('[role="tab"]')];
  const elegir = (b, foco) => {
    tabs.forEach((x) => { const sel = x === b; x.setAttribute("aria-selected", String(sel)); x.tabIndex = sel ? 0 : -1; $(x.getAttribute("aria-controls")).hidden = !sel; });
    if (foco) b.focus();
    pintarGraficoHecho(f, $(b.getAttribute("aria-controls")));
  };
  tabs.forEach((b, i) => {
    b.addEventListener("click", () => elegir(b));
    b.addEventListener("keydown", (ev) => {
      const k = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[ev.key];
      if (k == null) return;
      ev.preventDefault();
      elegir(tabs[(k + tabs.length) % tabs.length], true);
    });
  });
  pintarGraficoHecho(f, zona.querySelector(".ph-panel"));
}

// --- After app.js paints the landing figures (pintarPortada, with the Spain file loaded) ---------------------------
window.despuesDePortada = function () {
  const f = estado.ficha;
  pintarMapaPuntos().catch(() => {});
  {
    const z = $("portada-tarjetas");
    z.innerHTML = htmlTarjetas(f);
    z.hidden = false;
    cargar("proyecto.json").then((d) => { if (/^\d{4}-\d{2}-\d{2}$/.test(d.fecha_datos || "")) $("pt-fecha").textContent = "Datos actualizados el " + fechaLarga(d.fecha_datos); }).catch(() => {});
  }
  pintarHechos(f);
};
async function pintarHechos(f) {
  {
    PORTADA = await cargar("portada.json").catch(() => null);
    [GRUPOS_URB, GRUPOS_POCO] = await Promise.all(["vacias", "poco_uso"].map((x) => cargar("graficos/" + x + "_grado_urbanizacion.json").catch(() => null)));
    const z = $("portada-hechos");
    z.innerHTML = htmlHechos(f);
    z.hidden = false;
    // The chart is drawn at the width of its column, once the landing is visible
    requestAnimationFrame(() => conectarHechos(f, z));
  }
}

// --- S3: «Menú» on mobile ----------------------------------------------------------------------------------------
{
  const cab = document.querySelector(".cabecera");
  const boton = document.createElement("button");
  boton.type = "button"; boton.className = "boton-menu"; boton.setAttribute("aria-expanded", "false"); boton.setAttribute("aria-controls", "menu-movil");
  boton.textContent = "Menú";
  const menu = document.createElement("nav");
  menu.id = "menu-movil"; menu.className = "menu-movil"; menu.setAttribute("aria-label", "Menú"); menu.hidden = true;
  menu.innerHTML = '<ul class="menu-principal"><li><a href="./" class="menu-inicio">Inicio</a></li><li><a href="#/nacional/00">Datos de España</a></li>' +
    '<li><a href="#/fuentes">Fuentes</a></li><li><a href="#/proyecto">Sobre el proyecto</a></li></ul>' +
    '<ul class="menu-secundario"><li><button type="button" class="menu-compartir">Compartir esta página</button></li>' +
    '<li><a href="#/fuentes/licencia">Licencia y condiciones de uso</a></li>' +
    '<li class="menu-comentario" hidden><a href="" target="_blank" rel="noopener">Enviar un comentario</a> <span class="pie-nota">(formulario de Google)</span></li></ul>';
  cab.appendChild(boton);
  cab.appendChild(menu);
  const abrir = (si) => { menu.hidden = !si; boton.setAttribute("aria-expanded", String(si)); boton.textContent = si ? "Cerrar" : "Menú"; };
  boton.addEventListener("click", () => abrir(menu.hidden));
  menu.addEventListener("click", (ev) => {
    if (ev.target.closest(".menu-compartir")) $("compartir").click();
    if (ev.target.closest("a, button")) abrir(false);
  });
  if ($("portada")) menu.querySelector(".menu-inicio").addEventListener("click", (ev) => { ev.preventDefault(); history.pushState(null, "", location.pathname + location.search); dispatchEvent(new HashChangeEvent("hashchange")); scrollTo(0, 0); });
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && !menu.hidden) { abrir(false); boton.focus(); } });
  cargar("proyecto.json").then((d) => { if (d.formulario && d.formulario.ver) { menu.querySelector(".menu-comentario a").href = d.formulario.ver; menu.querySelector(".menu-comentario").hidden = false; } }).catch(() => {});
}

// --- F2: read a chart by pointing or tapping ------------------------------------------------------------------------
// Every mark of our charts already has a <title> written from the texts of R («Sevilla, 2024: +44,0%»). On the first
// pass over a chart, those titles become data-tt (so the browser's slow tooltip does not double ours); the pointer
// then shows the nearest mark in a box, with a guide line on line charts. The table under each chart stays for the
// keyboard.
{
  const caja = document.createElement("div");
  caja.className = "lectura"; caja.hidden = true; caja.setAttribute("role", "status");
  document.body.appendChild(caja);
  let svgActual = null, marcaActual = null;
  const preparar = (svg) => {
    if (svg.dataset.lectura) return;
    svg.dataset.lectura = "1";
    svg.querySelectorAll("circle, rect, polygon, path").forEach((el) => {
      const t = el.querySelector(":scope > title");
      if (t) { el.dataset.tt = t.textContent; t.remove(); }
    });
  };
  const quitar = () => {
    caja.hidden = true;
    if (marcaActual) marcaActual.classList.remove("leida");
    if (svgActual) svgActual.querySelectorAll(".guia").forEach((l) => l.remove());
    svgActual = marcaActual = null;
  };
  const leer = (svg, ev) => {
    preparar(svg);
    const marcas = [...svg.querySelectorAll("[data-tt]")];
    if (!marcas.length) return;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(ctm.inverse());
    // Nearest mark: distance to its box, the horizontal one counts more (line charts read by the year)
    let mejor = null, dMin = Infinity;
    for (const m of marcas) {
      const b = m.getBBox();
      const dx = Math.max(b.x - p.x, 0, p.x - (b.x + b.width)), dy = Math.max(b.y - p.y, 0, p.y - (b.y + b.height));
      const d = dx * dx + 0.3 * dy * dy;
      if (d < dMin) { dMin = d; mejor = m; }
    }
    if (!mejor || dMin > 60 * 60) { quitar(); return; }
    if (mejor !== marcaActual) {
      if (marcaActual) marcaActual.classList.remove("leida");
      svg.querySelectorAll(".guia").forEach((l) => l.remove());
      marcaActual = mejor; svgActual = svg;
      mejor.classList.add("leida");
      const b = mejor.getBBox();
      // Guide line only for points (circles) of a chart with axes
      if (mejor.tagName === "circle" && svg.querySelector("line")) {
        const vb = svg.viewBox.baseVal;
        const x = b.x + b.width / 2;
        const guia = document.createElementNS("http://www.w3.org/2000/svg", "line");
        guia.setAttribute("class", "guia"); guia.setAttribute("x1", x); guia.setAttribute("x2", x); guia.setAttribute("y1", 8); guia.setAttribute("y2", vb.height - 26);
        svg.insertBefore(guia, svg.firstChild.nextSibling);
      }
      const t = mejor.dataset.tt, k = t.lastIndexOf(": ");
      caja.innerHTML = k > 0 ? '<span class="lectura-que">' + esc(t.slice(0, k)) + '</span><span class="lectura-cifra">' + esc(t.slice(k + 2)) + "</span>" : '<span class="lectura-cifra">' + esc(t) + "</span>";
    }
    caja.hidden = false;
    const r = mejor.getBoundingClientRect();
    const w = caja.offsetWidth, h = caja.offsetHeight;
    let x = r.left + r.width / 2 - w / 2, y = r.top - h - 10;
    if (y < 8) y = r.bottom + 10;
    x = Math.max(8, Math.min(innerWidth - w - 8, x));
    caja.style.left = x + scrollX + "px"; caja.style.top = y + scrollY + "px";
  };
  const svgDe = (ev) => ev.target.closest && ev.target.closest(".grafico svg[role=img], .graficos-lugar svg[role=img]");
  document.addEventListener("pointermove", (ev) => {
    if (ev.pointerType === "touch") return;
    const svg = svgDe(ev);
    if (svg) leer(svg, ev); else if (svgActual) quitar();
  }, { passive: true });
  document.addEventListener("pointerdown", (ev) => {
    if (ev.pointerType !== "touch") return;
    const svg = svgDe(ev);
    if (svg) leer(svg, ev); else quitar();
  }, { passive: true });
  addEventListener("scroll", () => { if (svgActual && matchMedia("(pointer: fine)").matches) quitar(); }, { passive: true });
}
