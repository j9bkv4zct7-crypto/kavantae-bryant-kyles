(function () {
  'use strict';

  // Mobile menu
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('site-nav');
  if (toggle && nav) {
    var setOpen = function (open) {
      nav.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    toggle.addEventListener('click', function () { setOpen(toggle.getAttribute('aria-expanded') !== 'true'); });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) setOpen(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') { setOpen(false); toggle.focus(); }
    });
  }

  // Current section in the nav
  var links = Array.prototype.slice.call(document.querySelectorAll('.main-nav a'));
  if ('IntersectionObserver' in window) {
    var map = {};
    links.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var a = map[en.target.id];
        if (!a) return;
        if (en.isIntersecting) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(map).forEach(function (id) { var el = document.getElementById(id); if (el) io.observe(el); });
  }

  // Gallery lightbox with previous / next
  var dialog = document.getElementById('lightbox');
  var items = Array.prototype.slice.call(document.querySelectorAll('[data-lightbox]'));
  if (dialog && typeof dialog.showModal === 'function' && items.length) {
    var img = dialog.querySelector('img');
    var title = dialog.querySelector('.lb-title');
    var meta = dialog.querySelector('.lb-meta');
    var current = 0;
    var show = function (i) {
      current = (i + items.length) % items.length;
      var a = items[current];
      var thumb = a.querySelector('img');
      img.src = a.getAttribute('href');
      img.alt = thumb ? thumb.alt : '';
      title.textContent = a.getAttribute('data-title') || '';
      meta.textContent = a.getAttribute('data-meta') || '';
    };
    items.forEach(function (a, i) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        show(i);
        dialog.showModal();
        document.documentElement.classList.add('no-scroll');
      });
    });
    dialog.querySelector('.lb-close').addEventListener('click', function () { dialog.close(); });
    dialog.querySelector('.lb-prev').addEventListener('click', function () { show(current - 1); });
    dialog.querySelector('.lb-next').addEventListener('click', function () { show(current + 1); });
    dialog.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); show(current - 1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); show(current + 1); }
    });
    dialog.addEventListener('click', function (e) { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener('close', function () {
      document.documentElement.classList.remove('no-scroll');
      items[current].focus();
    });
  }

  // Preselect the package when a tier button is used
  var tierSelect = document.getElementById('i-tier');
  Array.prototype.forEach.call(document.querySelectorAll('[data-tier]'), function (btn) {
    btn.addEventListener('click', function () {
      if (!tierSelect) return;
      var want = btn.getAttribute('data-tier');
      Array.prototype.forEach.call(tierSelect.options, function (o) { if (o.text === want) tierSelect.value = o.value || o.text; });
    });
  });

  // Demo inquiry form: never sends anything
  var form = document.getElementById('inquiry-form');
  if (form) {
    var status = form.querySelector('.form-status');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = form.querySelector('#i-name');
      var email = form.querySelector('#i-email');
      if (!name.value.trim() || !email.value.trim() || !email.checkValidity()) {
        status.style.color = '#8A2A12';
        status.textContent = 'Please add your name and a valid email.';
        (!name.value.trim() ? name : email).focus();
        return;
      }
      status.style.color = '';
      status.textContent = 'Thank you! This is a demo form, so nothing was sent.';
      form.reset();
    });
  }
})();
