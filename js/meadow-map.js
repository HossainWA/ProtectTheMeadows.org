/* The two heat maps and the before-and-after photo on map.html.
   Numbers live in data/meadows.json. Country and state outlines load from a public library. */
(function () {
  // the before-and-after photo works on its own, even if the maps cannot load
  var compare = document.getElementById("compare"), range = document.getElementById("compare-range");
  if (compare && range) range.addEventListener("input", function () { compare.style.setProperty("--split", range.value + "%"); });

  var STEPS = [
    { upto: -30, color: "#8c2d04", label: "30% or more lost" },
    { upto: -15, color: "#d9480f", label: "15 to 30% lost" },
    { upto: -5, color: "#fd8d3c", label: "5 to 15% lost" },
    { upto: -1, color: "#fdd0a2", label: "1 to 5% lost" },
    { upto: 1, color: "#e3e6e8", label: "About the same" },
    { upto: 5, color: "#c7e9c0", label: "1 to 5% more" },
    { upto: 15, color: "#74c476", label: "5 to 15% more" },
    { upto: Infinity, color: "#2e7d1e", label: "Over 15% more" }
  ];
  var NONE = "url(#none)";
  function colorFor(p) { for (var i = 0; i < STEPS.length; i++) if (p < STEPS[i].upto) return STEPS[i].color; return STEPS[STEPS.length - 1].color; }
  function pct(a, b) { return a > 0 && b !== undefined ? (b - a) / a * 100 : null; }
  function sign(p) { var r = Math.abs(p) < 10 ? Math.round(p * 10) / 10 : Math.round(p); return (r > 0 ? "+" : "") + r + "%"; }
  function big(n) { return n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + " million" : Math.round(n).toLocaleString("en-US"); }

  // one map with its year slider, play button, place picker, numbers and top lists
  function makeMap(root, o) {
    var q = function (s) { return root.querySelector(s); };
    var base = o.base, year = o.years[o.years.length - 1], chosen = null, timer = null;
    var slider = q(".year"), select = q(".place"), play = q(".play");
    var W = 960, H = o.height;
    var box = d3.select(q(".map"));
    box.selectAll("*").remove();
    var svg = box.append("svg").attr("viewBox", "0 0 " + W + " " + H).attr("role", "img").attr("aria-label", o.label);
    var pat = svg.append("defs").append("pattern").attr("id", "none").attr("width", 6).attr("height", 6).attr("patternUnits", "userSpaceOnUse").attr("patternTransform", "rotate(45)");
    pat.append("rect").attr("width", 6).attr("height", 6).attr("fill", "#fff");
    pat.append("line").attr("y2", 6).attr("stroke", "#b9c2bc").attr("stroke-width", 2);
    var path = d3.geoPath(o.projection.fitSize([W, H], { type: "FeatureCollection", features: o.features }));
    var shapes = svg.append("g").selectAll("path").data(o.features).join("path").attr("d", path).attr("class", "shape");
    shapes.append("title");
    var labels = o.labels ? svg.append("g").selectAll("text").data(o.features.filter(function (f) { return path.area(f) > 900; })).join("text")
      .attr("class", "num").attr("x", function (f) { return path.centroid(f)[0]; }).attr("y", function (f) { return path.centroid(f)[1] + 4; }) : null;

    function value(key, y) { var v = o.values[key]; return v ? pct(v.v[base], v.v[y]) : null; }

    function paint() {
      shapes.attr("fill", function (f) { var p = value(o.key(f), year); return p === null ? NONE : colorFor(p); })
        .classed("chosen", function (f) { return o.key(f) === chosen; })
        .select("title").text(function (f) { var p = value(o.key(f), year); return o.name(f) + ": " + (p === null ? "no data" : sign(p) + " since " + base); });
      shapes.filter(function (f) { return o.key(f) === chosen; }).raise();
      if (labels) labels.text(function (f) { var p = value(o.key(f), year); return p === null ? "" : sign(Math.round(p)); })
        .classed("light", function (f) { var p = value(o.key(f), year); return p !== null && (p < -15 || p >= 15); });
      if (slider) { q(".yearnow").textContent = year; slider.value = o.years.indexOf(year); }
      var t = o.total(year, base), tp = pct(t[0], t[1]);
      q(".total").innerHTML = year === base ? "Starting point: <b>" + base + "</b>. Press play to see what changed."
        : "<b>" + (tp < 0 ? big((t[0] - t[1]) * o.unit) + " " + o.unitName + " less" : big((t[1] - t[0]) * o.unit) + " " + o.unitName + " more") + "</b> " + o.where + " in " + year + " than in " + base + " (" + sign(tp) + ")";
      detail(); ranks();
    }

    function detail() {
      var box = q(".detail");
      if (!chosen) return;
      var v = o.values[chosen], p = value(chosen, year);
      box.textContent = "";
      var h = document.createElement("b"); h.textContent = v ? v.name : select.options[select.selectedIndex].text; box.appendChild(h);
      var line = document.createElement("span");
      line.textContent = p === null ? (o.noData || "No comparable numbers for these years.")
        : sign(p) + " · " + big(v.v[base] * o.unit) + " " + o.unitName + " in " + base + ", " + big(v.v[year] * o.unit) + " in " + year;
      box.appendChild(line);
      if (p !== null && p <= -1) {
        var lost = document.createElement("em");
        lost.textContent = "That is " + big((v.v[base] - v.v[year]) * o.unit) + " " + o.unitName + " gone, about " + big(+((v.v[base] - v.v[year]) * o.unit / o.pitch).toPrecision(2)) + " soccer fields.";
        box.appendChild(lost);
      }
    }

    function ranks() {
      var list = Object.keys(o.values).map(function (k) { return { k: k, n: o.values[k].name, p: value(k, year), big: o.values[k].v[base] >= o.minimum }; })
        .filter(function (d) { return d.p !== null && d.big; }).sort(function (a, b) { return a.p - b.p; });
      var holder = q(".ranks"); holder.textContent = "";
      [["Lost the most", list.filter(function (d) { return d.p < -0.5; }).slice(0, 5)],
       ["Gained the most", list.filter(function (d) { return d.p > 0.5; }).slice(-5).reverse()]].forEach(function (g) {
        var col = document.createElement("div"), h = document.createElement("h3");
        h.textContent = g[0]; col.appendChild(h);
        if (!g[1].length) { var none = document.createElement("p"); none.textContent = "Nothing yet for this year."; col.appendChild(none); }
        g[1].forEach(function (d) {
          var b = document.createElement("button"); b.type = "button";
          var s = document.createElement("i"); s.style.background = colorFor(d.p); b.appendChild(s);
          b.appendChild(document.createTextNode(d.n + " "));
          var v = document.createElement("strong"); v.textContent = sign(d.p); b.appendChild(v);
          b.addEventListener("click", function () { pick(d.k); });
          col.appendChild(b);
        });
        holder.appendChild(col);
      });
    }

    function pick(k) { chosen = k || null; select.value = k || ""; if (!chosen) q(".detail").textContent = o.prompt; paint(); }
    function stop() { if (timer) clearInterval(timer); timer = null; if (play) play.textContent = o.playText(base); }
    function setBase(b) {
      stop(); base = b; year = o.years[o.years.length - 1];
      var usable = o.years.filter(function (y) { return y >= base; });
      if (slider) slider.min = o.years.indexOf(usable[0]);
      root.querySelectorAll("[data-base]").forEach(function (btn) { btn.setAttribute("aria-pressed", String(+btn.dataset.base === base)); });
      if (play) play.textContent = o.playText(base);
      paint();
    }

    if (slider) slider.max = o.years.length - 1;
    if (slider) slider.addEventListener("input", function () { stop(); year = o.years[+slider.value]; paint(); });
    if (play) play.addEventListener("click", function () {
      if (timer) { stop(); return; }
      year = base; paint(); play.textContent = "Pause";
      var i = o.years.indexOf(base);
      timer = setInterval(function () {
        i++; year = o.years[i]; paint();
        if (i >= o.years.length - 1) stop();
      }, o.speed);
    });
    root.querySelectorAll("[data-base]").forEach(function (btn) { btn.addEventListener("click", function () { setBase(+btn.dataset.base); }); });
    select.appendChild(new Option("Choose...", ""));
    Object.keys(o.values).map(function (k) { return [o.values[k].name, k]; }).sort(function (a, b) { return a[0].localeCompare(b[0]); })
      .forEach(function (p) { select.appendChild(new Option(p[0], p[1])); });
    select.addEventListener("change", function () { pick(select.value); });
    shapes.on("click", function (e, f) { if (o.values[o.key(f)]) pick(o.key(f)); });
    var legend = q(".legend");
    STEPS.forEach(function (s) { var e = document.createElement("span"), i = document.createElement("i"); i.style.background = s.color; e.appendChild(i); e.appendChild(document.createTextNode(s.label)); legend.appendChild(e); });
    var nd = document.createElement("span"), ni = document.createElement("i"); ni.className = "nodata"; nd.appendChild(ni); nd.appendChild(document.createTextNode("No data")); legend.appendChild(nd);
    setBase(base);
  }

  function fail(id) { var p = document.querySelector("#" + id + " .loading"); if (p) p.textContent = "The map could not load. Check your internet connection and refresh."; }

  // Washington over 40 years: one bar for each survey
  var bars = document.getElementById("wa-bars"), waPlay = document.getElementById("wa-play"), waTimer = null;
  if (bars) fetch("data/meadows.json").then(function (r) { return r.json(); }).then(function (d) {
    var v = d.us.Washington, max = Math.max.apply(null, Object.keys(v).map(function (y) { return v[y]; }));
    Object.keys(v).forEach(function (y) {
      var li = document.createElement("li"), year = document.createElement("span"), track = document.createElement("i"), num = document.createElement("b");
      year.textContent = y;
      track.style.setProperty("--w", (v[y] / max * 100) + "%");
      num.textContent = (v[y] / 1000).toFixed(2) + " million acres";
      li.appendChild(year); li.appendChild(track); li.appendChild(num); bars.appendChild(li);
    });
    waPlay.addEventListener("click", function () {
      if (waTimer) return;
      var items = bars.children, i = 0;
      Array.prototype.forEach.call(items, function (li) { li.classList.add("waiting"); });
      waTimer = setInterval(function () {
        items[i++].classList.remove("waiting");
        if (i >= items.length) { clearInterval(waTimer); waTimer = null; }
      }, 500);
    });
  }).catch(function () {});

  if (!window.d3 || !window.topojson) { fail("wa-map"); fail("us-map"); fail("world-map"); return; }

  Promise.all([fetch("data/washington.json").then(function (r) { return r.json(); }), d3.json("https://cdn.jsdelivr.net/npm/us-atlas@3.0.1/counties-10m.json")]).then(function (a) {
    var d = a[0], values = {};
    Object.keys(d.counties).forEach(function (c) { values[c] = { name: c + " County", v: d.counties[c] }; });
    var features = topojson.feature(a[1], a[1].objects.counties).features.filter(function (f) { return String(f.id).slice(0, 2) === "53"; });
    // USDA leaves a number out when showing it would reveal a single farm
    Object.keys(values).forEach(function (c) { ["2017", "2022"].forEach(function (y) { if (values[c].v[y] === null) delete values[c].v[y]; }); });
    makeMap(document.getElementById("wa-map"), {
      values: values, features: features, projection: d3.geoConicConformal().parallels([45.8, 48.5]).rotate([120.5, 0]), height: 620, labels: true,
      key: function (f) { return f.properties.name; }, name: function (f) { return f.properties.name + " County"; },
      years: [2017, 2022], base: 2017,
      total: function (y, b) { return [d.state[b], d.state[y]]; },
      unit: 1, unitName: "acres", where: "of farm pastureland in Washington", pitch: 1.76, minimum: 5000,
      noData: "USDA keeps this county's number private.",
      prompt: "Tap a county to see its numbers.", label: "Map of Washington counties colored by how much farm pastureland changed",
      playText: function () { return ""; }
    });
  }).catch(function () { fail("wa-map"); });
  var data = fetch("data/meadows.json").then(function (r) { return r.json(); });

  Promise.all([data, d3.json("https://cdn.jsdelivr.net/npm/us-atlas@3.0.1/states-10m.json")]).then(function (a) {
    var d = a[0], values = {};
    Object.keys(d.us).forEach(function (s) { values[s] = { name: s, v: d.us[s] }; });
    var features = topojson.feature(a[1], a[1].objects.states).features.filter(function (f) { return +f.id < 60 && f.properties.name !== "District of Columbia"; });
    makeMap(document.getElementById("us-map"), {
      values: values, features: features, projection: d3.geoAlbersUsa(), height: 600, labels: true, speed: 800,
      key: function (f) { return f.properties.name; }, name: function (f) { return f.properties.name; },
      years: [1982, 1987, 1992, 1997, 2002, 2007, 2012, 2017, 2022], base: 1982,
      total: function (y, b) { return [d.usTotal[b], d.usTotal[y]]; },
      unit: 1000, unitName: "acres", where: "across the country", pitch: 1.76, minimum: 100,
      prompt: "Tap a state to see its numbers.", label: "Map of the United States colored by how much pasture and rangeland changed",
      playText: function () { return "Play 1982 to 2022"; }
    });
  }).catch(function () { fail("us-map"); });

  Promise.all([data, d3.json("https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json")]).then(function (a) {
    var d = a[0], values = d.world, years = [];
    for (var y = 1994; y <= 2024; y++) years.push(y);
    var features = topojson.feature(a[1], a[1].objects.countries).features.filter(function (f) { return f.properties.name !== "Antarctica"; });
    makeMap(document.getElementById("world-map"), {
      values: values, features: features, projection: d3.geoNaturalEarth1(), height: 500, labels: false, speed: 260,
      key: function (f) { return f.id; }, name: function (f) { return f.properties.name; },
      years: years, base: 2004,
      // add up only the countries that report both years, so new or missing countries do not distort it
      total: function (y, b) {
        var from = 0, to = 0;
        Object.keys(values).forEach(function (k) { var v = values[k].v; if (v[b] !== undefined && v[y] !== undefined) { from += v[b]; to += v[y]; } });
        return [from, to];
      },
      unit: 2471.05, unitName: "acres", where: "in the reporting countries", pitch: 1.76, minimum: 100,   // FAO counts in 1,000 hectares; 1 hectare = 2.47105 acres
      prompt: "Tap a country to see its numbers.", label: "World map colored by how much meadow and pasture land changed",
      playText: function (b) { return "Play " + b + " to 2024"; }
    });
  }).catch(function () { fail("world-map"); });
})();
