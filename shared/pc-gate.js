/*
 * PC-only gate. Load this synchronously in <head> of every page.
 * Blocks phones and tablets (touch-only devices) and asks small
 * desktop windows to be enlarged. Games require keyboard + mouse.
 */
(function () {
  var MIN_W = 1024, MIN_H = 600;
  var nav = window.navigator;
  var ua = nav.userAgent || "";

  var mobileUA = /Android|iPhone|iPad|iPod|Mobile|Silk|Kindle|BlackBerry|BB10|Opera Mini|IEMobile|webOS/i.test(ua);
  var iPadOS = nav.platform === "MacIntel" && nav.maxTouchPoints > 1;
  var hintMobile = nav.userAgentData && nav.userAgentData.mobile === true;
  var mq = function (q) { return window.matchMedia && window.matchMedia(q).matches; };
  var hasMouse = mq("(any-pointer: fine)") && mq("(any-hover: hover)");

  var isPC = !mobileUA && !iPadOS && !hintMobile && hasMouse;
  var root = document.documentElement;
  root.classList.add(isPC ? "is-pc" : "not-pc");
  window.PC_ARCADE_IS_PC = isPC;

  function overlay(id, title, body) {
    var el = document.getElementById(id);
    if (el) return el;
    el = document.createElement("div");
    el.id = id;
    el.className = "pc-gate";
    el.innerHTML =
      '<div class="pc-gate__box"><div class="pc-gate__icon" aria-hidden="true">' +
      '<svg viewBox="0 0 64 64" width="64" height="64" fill="none" stroke="currentColor" stroke-width="3">' +
      '<rect x="6" y="10" width="52" height="34" rx="3"/><path d="M24 54h16M32 44v10"/></svg></div>' +
      "<h1>" + title + "</h1><p>" + body + "</p></div>";
    document.body.appendChild(el);
    return el;
  }

  function onReady() {
    if (!isPC) {
      var vp = document.querySelector('meta[name="viewport"]');
      if (vp) vp.setAttribute("content", "width=device-width, initial-scale=1");
      overlay("pc-gate-block", "PC only",
        "These games are built for a desktop or laptop with a keyboard and mouse. " +
        "Phones and tablets aren’t supported — open this site on your computer.");
      return;
    }
    var small = overlay("pc-gate-small", "Make the window bigger",
      "This site needs a browser window of at least " + MIN_W + "×" + MIN_H +
      " pixels. Maximise the window or zoom out (Ctrl and −).");
    var check = function () {
      var tooSmall = window.innerWidth < MIN_W || window.innerHeight < MIN_H;
      small.style.display = tooSmall ? "flex" : "none";
      root.classList.toggle("too-small", tooSmall);
    };
    window.addEventListener("resize", check);
    check();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", onReady);
  else onReady();
})();
