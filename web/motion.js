"use strict";
/* Morph select: progressively enhances <select data-morph>. The native select
   stays in the DOM as the source of truth (value, change event, forms), so
   existing code that reads or listens to it keeps working untouched. */
(function () {
  function enhance(sel) {
    if (sel.dataset.msDone) return;
    sel.dataset.msDone = "1";
    var root = document.createElement("div");
    root.className = "ms";
    sel.parentNode.insertBefore(root, sel);
    root.appendChild(sel);
    sel.tabIndex = -1;
    sel.setAttribute("aria-hidden", "true");

    var trig = document.createElement("button");
    trig.type = "button";
    trig.className = "ms-trigger";
    trig.setAttribute("role", "combobox");
    trig.setAttribute("aria-haspopup", "listbox");
    trig.setAttribute("aria-expanded", "false");
    if (sel.id) {
      var lab = document.querySelector('label[for="' + sel.id + '"]');
      if (lab) { if (!lab.id) lab.id = sel.id + "-lbl"; trig.setAttribute("aria-labelledby", lab.id); }
    }
    if (sel.title) trig.title = sel.title;
    var list = document.createElement("ul");
    list.className = "ms-list";
    list.setAttribute("role", "listbox");
    list.id = (sel.id || "ms" + Math.random().toString(36).slice(2)) + "-list";
    trig.setAttribute("aria-controls", list.id);
    var glide = document.createElement("div");
    glide.className = "ms-glide";
    glide.setAttribute("aria-hidden", "true");
    list.appendChild(glide);
    var opts = Array.prototype.map.call(sel.options, function (o, i) {
      var li = document.createElement("li");
      li.className = "ms-opt"; li.setAttribute("role", "option");
      li.id = list.id + "-" + i; li.textContent = o.textContent;
      li.dataset.i = i; list.appendChild(li); return li;
    });
    root.appendChild(trig); root.appendChild(list);

    var active = sel.selectedIndex, buf = "", bufT = 0;
    function label() { trig.textContent = sel.options[sel.selectedIndex].textContent; }
    function mark() {
      opts.forEach(function (li, i) { li.setAttribute("aria-selected", i === sel.selectedIndex ? "true" : "false"); });
    }
    function setActive(i) {
      active = Math.max(0, Math.min(opts.length - 1, i));
      var el = opts[active];
      glide.style.blockSize = el.offsetHeight + "px";
      glide.style.transform = "translate3d(0," + el.offsetTop + "px,0)";
      trig.setAttribute("aria-activedescendant", el.id);
      el.scrollIntoView({ block: "nearest" });
    }
    function open() {
      root.dataset.open = "1"; trig.setAttribute("aria-expanded", "true");
      glide.style.transition = "none"; setActive(sel.selectedIndex);
      void glide.offsetWidth; glide.style.transition = "";
    }
    function close() {
      delete root.dataset.open; trig.setAttribute("aria-expanded", "false");
      trig.removeAttribute("aria-activedescendant");
    }
    function choose(i) {
      if (i !== sel.selectedIndex) {
        sel.selectedIndex = i;
        sel.dispatchEvent(new Event("change", { bubbles: true }));
      }
      label(); mark(); close(); trig.focus();
    }
    trig.addEventListener("click", function () { root.dataset.open ? close() : open(); });
    trig.addEventListener("keydown", function (e) {
      var isOpen = !!root.dataset.open, k = e.key;
      if (k === "ArrowDown" || k === "ArrowUp") {
        e.preventDefault();
        if (!isOpen) open(); else setActive(active + (k === "ArrowDown" ? 1 : -1));
      } else if (k === "Home" || k === "End") {
        if (isOpen) { e.preventDefault(); setActive(k === "Home" ? 0 : opts.length - 1); }
      } else if (k === "Enter" || k === " ") {
        if (isOpen) { e.preventDefault(); choose(active); }
        else if (k === " " || k === "Enter") { e.preventDefault(); open(); }
      } else if (k === "Escape") {
        if (isOpen) { e.preventDefault(); close(); }
      } else if (k === "Tab") {
        if (isOpen) close();
      } else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        var now = Date.now(); buf = now - bufT > 700 ? k : buf + k; bufT = now;
        var q = buf.toLowerCase();
        for (var n = 0; n < opts.length; n++) {
          var j = (active + (buf.length === 1 ? 1 : 0) + n) % opts.length;
          if (opts[j].textContent.toLowerCase().indexOf(q) === 0) {
            if (!isOpen) open();
            setActive(j); break;
          }
        }
      }
    });
    list.addEventListener("mousemove", function (e) {
      var li = e.target.closest(".ms-opt"); if (li) setActive(+li.dataset.i);
    });
    list.addEventListener("click", function (e) {
      var li = e.target.closest(".ms-opt"); if (li) choose(+li.dataset.i);
    });
    document.addEventListener("pointerdown", function (e) {
      if (root.dataset.open && !root.contains(e.target)) close();
    });
    sel.addEventListener("change", function () { label(); mark(); });
    label(); mark();
  }
  function init() {
    Array.prototype.forEach.call(document.querySelectorAll("select[data-morph]"), enhance);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  if (typeof module !== "undefined") module.exports = { enhance: enhance };
})();
