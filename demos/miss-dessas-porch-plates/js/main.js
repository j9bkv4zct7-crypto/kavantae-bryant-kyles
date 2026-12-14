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
    toggle.addEventListener('click', function () {
      setOpen(toggle.getAttribute('aria-expanded') !== 'true');
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) setOpen(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        setOpen(false);
        toggle.focus();
      }
    });
  }

  // Mark today's stop in the schedule
  var today = String(new Date().getDay());
  var rows = document.querySelectorAll('.schedule tbody tr');
  Array.prototype.forEach.call(rows, function (row) {
    if (row.getAttribute('data-day') === today && !row.classList.contains('is-closed')) {
      row.classList.add('is-today');
      var th = row.querySelector('th');
      if (th) {
        var badge = document.createElement('span');
        badge.className = 'today-badge';
        badge.textContent = 'Today';
        th.appendChild(badge);
      }
    }
  });

  // Highlight the current section in the nav
  var links = Array.prototype.slice.call(document.querySelectorAll('.main-nav a'));
  if ('IntersectionObserver' in window) {
    var map = {};
    links.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var a = map[en.target.id];
        if (!a) return;
        if (en.isIntersecting) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(map).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) io.observe(el);
    });
  }

  // Demo catering form: never sends anything
  var form = document.getElementById('catering-form');
  if (form) {
    var status = form.querySelector('.form-status');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = form.querySelector('#f-name');
      var email = form.querySelector('#f-email');
      if (!name.value.trim() || !email.value.trim() || !email.checkValidity()) {
        status.style.color = '#8A2A12';
        status.textContent = 'Please add your name and a valid email.';
        (!name.value.trim() ? name : email).focus();
        return;
      }
      status.style.color = '';
      status.textContent = 'Thanks! This is a demo form, so nothing was sent.';
      form.reset();
    });
  }
})();
